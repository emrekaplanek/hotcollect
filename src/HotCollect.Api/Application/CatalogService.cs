using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class CatalogService(Database database,LocalImages localImages)
{
    // Same folding as NormalizeCardedModel: cards print "COUPE" where the catalog has "Coupé".
    internal const string NormalizedTitle = "regexp_replace(lower(translate(v.catalog->>'title','ÀÁÂÃÄÅÇÈÉÊËÌÍÎÏÑÒÓÔÕÖÙÚÛÜÝàáâãäåçèéêëìíîïñòóôõöùúûüýÿ','AAAAAACEEEEIIIINOOOOOUUUUYaaaaaaceeeeiiiinooooouuuuyy')),'[^a-z0-9]','','g')";
    // "PAGANI ZONDA CINQUE" on the card, "2009 PAGANI ZONDA CINQUE" in the catalog. The parameter is [a-z0-9] only.
    const string YearInFront = "(@ocrModel ~ '^[a-z]' AND " + NormalizedTitle + " ~ ('^(19|20)?[0-9]{2}'||@ocrModel||'$'))";
    public async Task<object> Search(CatalogQuery q, string user, CancellationToken ct)
    {
        if (q.Page < 1 || q.Page > 100000 || q.PageSize is < 1 or > 200 || q.Q?.Length > 160 || q.Model?.Length > 160) throw new AppError(400, "Geçersiz arama veya sayfalama.");
        if (q.OcrLoose is not null) return await Loose(q.OcrLoose, user, ct);
        if (q.OcrFuzzy is not null || q.OcrAnchor is not null) return await Fuzzy(q.OcrFuzzy, q.OcrAnchor, user, ct);
        var ocr = q.OcrSku is not null || q.OcrModel is not null;
        if (q.OcrSku is not null && !System.Text.RegularExpressions.Regex.IsMatch(q.OcrSku, "^[A-Za-z]{3}[0-9]{2}$"))
            throw new AppError(400, "Geçersiz OCR ürün kodu.");
        string? normalizedModel = null;
        if (q.OcrSku is null && q.OcrModel is not null)
        {
            normalizedModel = NormalizeCardedModel(q.OcrModel);
            if (normalizedModel is null) throw new AppError(400, "Geçersiz OCR model adı.");
            // A prefix needs enough text to stay narrow ("67chevy" → "'67 Chevy C10").
            if (q.OcrPrefix && normalizedModel.Length < 6) throw new AppError(400, "OCR model adı ön ek araması için çok kısa.");
        }
        if (ocr) q = q with { Page = 1, PageSize = 5 };
        var args = new List<(string, object?)> { ("u", user) }; var clauses = new List<string> { "true" };
        void Filter(string key, string? value, string expression) { if (value is not null && value != "") { args.Add((key, value)); clauses.Add(expression); } }
        // OCR uses exact normalized identifiers, never broad ILIKE or SKU-based merging.
        // ocrPrefix=true is the opt-in second step when OCR cut off the end of a name;
        // candidates still need the user's confirmation.
        var prefix = q.OcrPrefix && normalizedModel is not null;
        Filter("ocrSku", q.OcrSku?.ToUpperInvariant(), "upper(v.catalog->>'sku')=@ocrSku");
        Filter("ocrModel", normalizedModel, prefix
            ? $"({NormalizedTitle} LIKE @ocrModel||'%' OR {YearInFront})"
            : NormalizedTitle + "=@ocrModel");
        if (!string.IsNullOrWhiteSpace(q.Q)) {
            var color=CatalogTerms.Color(q.Q);
            args.Add(("qColors", color is null?Array.Empty<string>():color=="Gray"?new[]{"%Gray%","%Grey%"}:new[]{"%"+color+"%"}));
            Filter("q", Database.Like(CatalogTerms.SearchAlias(q.Q)??q.Q), "(v.catalog->>'title' ILIKE '%'||@q||'%' OR (@qName<>'' AND " + NormalizedTitle + " LIKE '%'||@qName||'%') OR v.catalog->>'sku' ILIKE '%'||@q||'%' OR v.catalog->>'oem' ILIKE '%'||@q||'%' OR v.catalog->>'body_color' ILIKE ANY(@qColors) OR v.catalog->>'segment' ILIKE '%'||@q||'%' OR EXISTS(SELECT 1 FROM hotcollect.localized_content lc WHERE ((lc.kind='color' AND lc.key=v.catalog->>'body_color') OR (lc.kind='vehicle-type' AND lc.key=v.catalog->>'segment')) AND lc.title ILIKE '%'||@q||'%'))");
        }
        Filter("model", Database.Like(q.Model), "v.catalog->>'title' ILIKE '%'||@model||'%'");
        // Facet filters accept several values joined with "|" (any of them matches).
        void AnyOf(string key, string? value, string field)
        {
            var values = (value ?? "").Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Distinct().ToArray();
            if (values.Length == 0) return;
            if (values.Length > 50) throw new AppError(400, "Bir filtrede en fazla 50 seçenek seçilebilir.");
            args.Add((key, values)); clauses.Add($"v.catalog->>'{field}' = ANY(@{key})");
        }
        if ((q.Year ?? "").Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).Any(y => !int.TryParse(y, out _))) throw new AppError(400, "Geçersiz çıkış yılı.");
        AnyOf("brand", q.Brand, "oem"); AnyOf("year", q.Year, "release_year"); AnyOf("series", q.Series, "series_name");
        AnyOf("color", q.Color, "body_color"); AnyOf("type", q.Type, "segment"); AnyOf("rarity", q.Rarity, "rarity");
        args.Add(("qName", NormalizeCardedModel(q.Q ?? "") ?? ""));
        const string owned = "EXISTS(SELECT 1 FROM hotcollect.collection_items c WHERE c.user_id=@u AND c.variant_id=v.variant_id)";
        if (q.Owned is "yes" or "no") clauses.Add((q.Owned == "no" ? "NOT " : "") + owned);
        if (q.Wishlist) clauses.Add("EXISTS(SELECT 1 FROM hotcollect.list_items li JOIN hotcollect.lists l ON l.id=li.list_id WHERE li.variant_id=v.variant_id AND l.user_id=@u AND l.kind='wishlist')");
        if(q.WithImage&&!ocr&&string.IsNullOrWhiteSpace(q.Q))
        {args.Add(("imageIds",localImages.AvailableIds));clauses.Add("(v.variant_id=ANY(@imageIds) OR EXISTS(SELECT 1 FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent))");}
        var where = string.Join(" AND ", clauses);
        // "random" shuffles the whole catalog; the seed keeps one shuffle stable across pages.
        if (q.Sort == "random")
        {
            if (string.IsNullOrWhiteSpace(q.Seed) || q.Seed.Length > 40) throw new AppError(400, "Rastgele sıralama için geçerli bir seed gerekli.");
            args.Add(("seed", q.Seed));
        }
        // One name can have dozens of variants and only five are shown: newest first,
        // because a card in hand is most often a recent release.
        var order = prefix ? $"{NormalizedTitle}=@ocrModel DESC, {YearInFront} DESC, CASE WHEN {NormalizedTitle}=@ocrModel OR {YearInFront} THEN 0 ELSE length(v.catalog->>'title') END, v.catalog->>'release_year' DESC NULLS LAST"
            : ocr ? "v.catalog->>'release_year' DESC NULLS LAST" : q.Sort switch { "random" => "md5(v.variant_id::text||@seed)", "year" => "v.catalog->>'release_year' DESC NULLS LAST", "brand" => "v.catalog->>'oem' NULLS LAST, v.catalog->>'title'", "name" => "v.catalog->>'title' NULLS LAST", _ => throw new AppError(400, "Geçersiz sıralama.") };
        await using var db = await database.Open(ct);
        var count = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.catalog_effective v WHERE " + where, ct, args.ToArray());
        // "Scuderia Ferrari HP" also exists as "Scuderia Ferrari HP - Lewis Hamilton":
        // when the exact name leaves room, fill the list with longer names.
        if (normalizedModel is { Length: >= 6 } && !prefix && Convert.ToInt64(count[0]["total"]) is > 0 and < 5)
            return await Search(q with { OcrPrefix = true }, user, ct);
        args.Add(("limit", q.PageSize)); args.Add(("offset", (q.Page - 1) * q.PageSize));
        var items = await Database.Query(db, $"SELECT v.variant_id, v.catalog - 'images' AS catalog, {owned} AS owned, (SELECT p.id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id FROM hotcollect.catalog_effective v WHERE {where} ORDER BY {order},v.variant_id LIMIT @limit OFFSET @offset", ct, args.ToArray());
        return new { items, total = count[0]["total"], page = q.Page, pageSize = q.PageSize, source = "HotMigrator · diecastDb (gayriresmî kaynak)", imageRightsVerified = false };
    }
    // Last OCR step for blurry/low-resolution cards: the line was read only partly
    // ("87 CHEVY CO" for "'67 Chevy C10"). A confidently read word (anchor) narrows
    // the titles; edit distance on normalized text ranks them. At most 5 candidates,
    // which the user must still confirm. No photo or full OCR text is sent.
    async Task<object> Fuzzy(string? line, string? anchor, string user, CancellationToken ct)
    {
        var text = line is null ? null : NormalizeCardedModel(line);
        var key = anchor?.ToLowerInvariant();
        if (text is null || text.Length is < 4 or > 60 || key is null || !System.Text.RegularExpressions.Regex.IsMatch(key, "^[a-z]{3,30}$") || key.Length == 3 && text.Length < 6 || !text.Contains(key))
            throw new AppError(400, "Geçersiz OCR satırı.");
        // A lone word says little: "FIAT" must not become "Fiat 500".
        var single = !line!.Trim().Any(char.IsWhiteSpace);
        await using var db = await database.Open(ct);
        const string owned = "EXISTS(SELECT 1 FROM hotcollect.collection_items c WHERE c.user_id=@u AND c.variant_id=v.variant_id)";
        var rows = await Database.Query(db, $"SELECT v.variant_id, v.catalog - 'images' AS catalog, {owned} AS owned, (SELECT p.id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id, {NormalizedTitle} AS norm, v.catalog->>'release_year' AS ry FROM hotcollect.catalog_effective v WHERE {NormalizedTitle} LIKE '%'||@k||'%' LIMIT 3000", ct, ("u", user), ("k", key));
        var items = rows
            .Select(r => (row: r, distance: Distance(text, (string)r["norm"]!), title: (string)r["norm"]!))
            .Where(x => x.distance <= 2 * (single ? (int)(x.title.Length * 0.3) : Math.Max(2, (int)Math.Ceiling(x.title.Length * 0.35))))
            .OrderBy(x => x.distance)
            .ThenByDescending(x => int.TryParse(x.row["ry"] as string, out var y) ? y : 0)
            .Take(5)
            .Select(x => { x.row.Remove("norm"); x.row.Remove("ry"); return x.row; })
            .ToList();
        return new { items, total = items.Count, page = 1, pageSize = 5, source = "HotMigrator · diecastDb (gayriresmî kaynak)", imageRightsVerified = false };
    }
    // After every other OCR lookup came back empty: all unclear lines ("SCOGPA DI FUES0") at once,
    // compared with whole catalog names. Without a confident word the names must be nearly equal.
    async Task<object> Loose(string value, string user, CancellationToken ct)
    {
        var parts = value.Split('|', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (parts.Length is < 1 or > 24 || parts.Any(p => p.Length > 60)) throw new AppError(400, "Geçersiz OCR satırları.");
        var lines = parts.Select(NormalizeCardedModel).OfType<string>().Where(l => l.Length >= 5).Distinct().ToArray();
        await using var db = await database.Open(ct);
        // Reading the few thousand different texts is cheap; folding them in SQL for every variant is not.
        async Task<ILookup<string, string>> Texts(string field) => (lines.Length == 0 ? [] : await Database.Query(db, $"SELECT DISTINCT v.catalog->>'{field}' AS text FROM hotcollect.catalog_effective v WHERE v.catalog->>'{field}' IS NOT NULL", ct)).ToLookup(r => Fold((string)r["text"]!), r => (string)r["text"]!);
        var titles = await Texts("title");
        // Cards print the series too: "STREET BEASTS" is not a misread "Street Beast".
        var series = await Texts("series_name");
        lines = lines.Where(l => titles.Contains(l) || !series.Contains(l) && !series.Contains("hw" + l)).ToArray();
        var near = titles.Where(g => g.Key.Length is >= 5 and <= 80)
            .Select(g => (names: g, distance: lines.Select(l => LooseDistance(l, g.Key)).Min()))
            .Where(x => x.distance is not null)
            .OrderBy(x => x.distance / (double)x.names.Key.Length).ThenBy(x => x.names.Key, StringComparer.Ordinal).Take(5).ToArray();
        // Names that are about equally close ("'14" and "'64 Corvette Stingray") take turns in the list,
        // otherwise the variants of the first one would leave no room for the others.
        var best = near.SelectMany((x, rank) => x.names.Select(name => (name, rank, turns: x.distance <= near[0].distance + 1 ? 0 : rank))).ToArray();
        const string owned = "EXISTS(SELECT 1 FROM hotcollect.collection_items c WHERE c.user_id=@u AND c.variant_id=v.variant_id)";
        var items = best.Length == 0 ? [] : await Database.Query(db, $"SELECT v.variant_id, v.catalog - 'images' AS catalog, {owned} AS owned, (SELECT p.id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id FROM hotcollect.catalog_effective v JOIN unnest(@names,@ranks,@turns) AS best(name,rank,turns) ON best.name=v.catalog->>'title' ORDER BY best.turns, row_number() OVER (PARTITION BY best.rank ORDER BY v.catalog->>'release_year' DESC NULLS LAST, v.variant_id), best.rank LIMIT 5", ct,
            ("u", user), ("names", best.Select(x => x.name).ToArray()), ("ranks", best.Select(x => x.rank).ToArray()), ("turns", best.Select(x => x.turns).ToArray()));
        return new { items, total = items.Count, page = 1, pageSize = 5, source = "HotMigrator · diecastDb (gayriresmî kaynak)", imageRightsVerified = false };
    }
    // Null when the names differ too much.
    public static int? LooseDistance(string line, string title)
    {
        var whole = NameDistance(line, title);
        // "FORD F-150 RAPTOR": nothing was read of the "'17" in front. A little further away than the same name without a year.
        var year = char.IsAsciiLetter(line[0]) ? title.TakeWhile(char.IsAsciiDigit).Count() : 0;
        if (year != 2 && (year != 4 || title[..2] is not ("19" or "20")) || title.Length - year < 8) return whole;
        var bare = NameDistance(line, title[year..]) + 1;
        return whole is null || bare < whole ? bare : whole;
    }
    // Longer names may differ by about one letter in five. Short ones only by look-alike characters, by a double
    // letter read once ("DEORA I") or, next to a number that was read right, by one letter ("BTW 2002").
    static int? NameDistance(string line, string title)
    {
        if (title.Length < 8)
        {
            if (line.Length + 1 == title.Length)
                return Enumerable.Range(1, line.Length).Any(i => title[i] == title[i - 1] && char.IsAsciiLetter(title[i]) && title.Remove(i, 1) == line) ? 1 : null;
            if (line.Length != title.Length) return null;
            var wrong = line.Zip(title).Where(p => p.First != p.Second).ToArray();
            if (wrong.All(Confusable.Contains)) return wrong.Length <= title.Length - 4 ? wrong.Length : null;
            return title.Length == 7 && title.Count(char.IsAsciiDigit) > 1 && wrong.Length == 1 && char.IsAsciiLetter(wrong[0].First) && char.IsAsciiLetter(wrong[0].Second) ? 2 : null;
        }
        var limit = 2 * title.Length * 0.22;
        if (2 * Math.Abs(line.Length - title.Length) > limit) return null;
        var distance = Distance(line, title, (int)limit);
        return distance <= limit ? distance : null;
    }
    // OCR mixes up similar shapes ('67 → '87, C10 → CO); those swaps cost half.
    static readonly HashSet<(char, char)> Confusable = new[] { "0o", "1l", "1i", "li", "68", "5s", "8b", "6b", "2z", "ce", "0d", "un", "rn", "mn", "od", "6g", "4a", "08", "hm" }
        .SelectMany(p => new[] { (p[0], p[1]), (p[1], p[0]) }).ToHashSet();
    // Edit distance in half steps: insert/delete/substitute 2, confusable substitute 1.
    // Stops as soon as the names are further apart than the limit, because one scan compares thousands of names.
    static int Distance(string a, string b, int limit = int.MaxValue)
    {
        var prev = new int[b.Length + 1]; var cur = new int[b.Length + 1];
        for (var j = 0; j <= b.Length; j++) prev[j] = 2 * j;
        for (var i = 1; i <= a.Length; i++)
        {
            var closest = cur[0] = 2 * i;
            for (var j = 1; j <= b.Length; j++)
            {
                cur[j] = Math.Min(Math.Min(cur[j - 1] + 2, prev[j] + 2), prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : Confusable.Contains((a[i - 1], b[j - 1])) ? 1 : 2));
                closest = Math.Min(closest, cur[j]);
            }
            if (closest > limit) return closest;
            (prev, cur) = (cur, prev);
        }
        return prev[b.Length];
    }
    // Decomposition splits "é" into "e" and an accent, and the filter drops the accent.
    static string Fold(string value) => System.Text.RegularExpressions.Regex.Replace(value.Normalize(System.Text.NormalizationForm.FormD).ToLowerInvariant(), "[^a-z0-9]", "");
    public static string? NormalizeCardedModel(string value)
    {
        if (value.Length > 160 || System.Text.RegularExpressions.Regex.IsMatch(value,
            @"hot\s*wheels|mattel|copyright|©|all rights|made in|manufactur|warning|assortment|mainline|treasure\s*hunt|\d+\s*/\s*\d+|\bages?\b|\bscale\b|\bcollection\b|^\W*(?:\S+\s+){0,3}series\W*$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) return null;
        var normalized = Fold(value);
        return normalized.Length is >= 3 and <= 100 && normalized.Count(c => c is >= 'a' and <= 'z') >= 2 ? normalized : null;
    }
    public async Task<Dictionary<string, object?>> Detail(Guid id, string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT variant_id,catalog - 'images' AS catalog,source_repository,source_path,source_id,source_commit,source_url, EXISTS(SELECT 1 FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=@id) AS owned,EXISTS(SELECT 1 FROM hotcollect.catalog_change_requests WHERE user_id=@u AND variant_id=@id AND status='Pending') AS change_pending,(SELECT count(*) FROM hotcollect.instances i JOIN hotcollect.collection_items ci ON ci.id=i.item_id WHERE ci.user_id=@u AND ci.variant_id=@id) AS owned_copies,(SELECT id FROM hotcollect.photos WHERE variant_id=@id AND status='Approved' AND consent) AS photo_id,ARRAY(SELECT id FROM hotcollect.photos WHERE variant_id=@id AND status='Gallery' AND consent ORDER BY created_at,id) AS gallery,EXISTS(SELECT 1 FROM hotcollect.photos WHERE variant_id=@id AND status IN ('Pending','Processing')) AS contribution_reserved FROM hotcollect.catalog_effective WHERE variant_id=@id", ct, ("id", id), ("u", user));
        return rows.SingleOrDefault() ?? throw new AppError(404, "Çeşit bulunamadı.");
    }
    public async Task<object> Facets(CancellationToken ct)
    {
        await using var db = await database.Open(ct); var result = new Dictionary<string, object>();
        foreach (var key in new[] { "oem", "release_year", "series_name", "body_color", "segment", "rarity" })
            result[key] = await Database.Query(db, $"SELECT DISTINCT catalog->>'{key}' AS value FROM hotcollect.catalog_effective WHERE catalog->>'{key}' IS NOT NULL AND catalog->>'{key}'<>'' ORDER BY "+(key=="release_year"?"value DESC":"value")+" LIMIT 1000", ct);
        return result;
    }
}

public sealed class CatalogMatcher(Database database, IConfiguration config)
{
    public static (double Score, string[] Reasons) Score(Features f, JsonElement c, IConfiguration config)
    {
        var score = 0d; var reasons = new List<string>();
        void Compare(string? input, string field, string label, double weight)
        {
            if (string.IsNullOrWhiteSpace(input) || input.Equals("unknown", StringComparison.OrdinalIgnoreCase)) return;
            if (!c.TryGetProperty(field, out var value) || value.ValueKind is not (JsonValueKind.String or JsonValueKind.Number)) return;
            var text = value.ToString();
            if (field == "title" ? SameModel(input,text) : string.Equals(input.Trim(), text.Trim(), StringComparison.OrdinalIgnoreCase)) { score += config.GetValue<double?>("Matcher:Weights:" + field) ?? weight; reasons.Add(label + " aynı"); }
        }
        Compare(f.ProductCode, "sku", "Ürün kodu", 35); Compare(f.ModelName, "title", "Model", 30); Compare(f.Brand, "oem", "Marka", 5);
        Compare(f.ReleaseYear?.ToString(), "release_year", "Yıl", 10); Compare(f.Series, "series_name", "Seri", 5); Compare(f.Color, "body_color", "Renk", 5); Compare(f.WheelType, "wheel_types", "Jant", 10);
        // Tampos is absent in the source contract; never manufacture a match for it.
        return (score, reasons.ToArray());
    }
    static bool SameModel(string a,string b)
    {
        var x=CatalogService.NormalizeCardedModel(a);var y=CatalogService.NormalizeCardedModel(b);
        if(x is null || y is null)return false;
        bool YearPrefix(string title,string model)=>char.IsLetter(model[0]) && System.Text.RegularExpressions.Regex.IsMatch(title,"^(19|20)?[0-9]{2}"+model+"$");
        return x==y || YearPrefix(x,y) || YearPrefix(y,x);
    }
    public async Task<Match[]> Match(Features features, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(features.ModelName) && string.IsNullOrWhiteSpace(features.ProductCode)) return [];
        await using var db = await database.Open(ct);
        var normalizedModel = CatalogService.NormalizeCardedModel(features.ModelName ?? "") ?? "";
        var modelMatch=$"({CatalogService.NormalizedTitle}=@norm OR (@norm ~ '^[a-z]' AND {CatalogService.NormalizedTitle} ~ ('^(19|20)?[0-9]{{2}}'||@norm||'$')))";
        var rows = await Database.Query(db, $"SELECT variant_id,catalog - 'images' AS catalog,(SELECT id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id FROM hotcollect.catalog_effective v WHERE (@sku<>'' AND catalog->>'sku' ILIKE @sku) OR (@norm<>'' AND {modelMatch}) OR (@model<>'' AND catalog->>'title' ILIKE '%'||@model||'%') ORDER BY (CASE WHEN @norm<>'' AND {modelMatch} THEN 0 ELSE 1 END),variant_id LIMIT 500", ct, ("sku", Database.Like(features.ProductCode)), ("norm", normalizedModel), ("model", Database.Like(features.ModelName)));
        return rows.Select(r => { var c = (JsonElement)r["catalog"]!; var s = Score(features, c, config); return new Match((Guid)r["variant_id"]!, c, s.Score, s.Reasons,r["photo_id"] as Guid?); })
            .Where(m => m.Score >= config.GetValue("Matcher:MinimumScore", 25d)).OrderByDescending(m => m.Score).ThenBy(m => m.VariantId).Take(5).ToArray();
    }
}
