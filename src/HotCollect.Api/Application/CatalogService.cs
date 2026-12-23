using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class CatalogService(Database database,LocalImages localImages)
{
    public async Task<object> Search(CatalogQuery q, string user, CancellationToken ct)
    {
        if (q.Page < 1 || q.Page > 100000 || q.PageSize is < 1 or > 200 || q.Q?.Length > 160 || q.Model?.Length > 160) throw new AppError(400, "Geçersiz arama veya sayfalama.");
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
            ? "regexp_replace(lower(v.catalog->>'title'),'[^a-z0-9]','','g') LIKE @ocrModel||'%'"
            : "regexp_replace(lower(v.catalog->>'title'),'[^a-z0-9]','','g')=@ocrModel");
        Filter("q", Database.Like(q.Q), "(v.catalog->>'title' ILIKE '%'||@q||'%' OR v.catalog->>'sku' ILIKE '%'||@q||'%' OR v.catalog->>'oem' ILIKE '%'||@q||'%')");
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
        var order = prefix ? "length(v.catalog->>'title'), v.catalog->>'release_year' DESC NULLS LAST" : q.Sort switch { "random" => "md5(v.variant_id::text||@seed)", "year" => "v.catalog->>'release_year' DESC NULLS LAST", "brand" => "v.catalog->>'oem' NULLS LAST, v.catalog->>'title'", "name" => "v.catalog->>'title' NULLS LAST", _ => throw new AppError(400, "Geçersiz sıralama.") };
        await using var db = await database.Open(ct);
        var count = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.catalog_effective v WHERE " + where, ct, args.ToArray());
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
        if (text is null || text.Length is < 4 or > 60 || key is null || !System.Text.RegularExpressions.Regex.IsMatch(key, "^[a-z]{4,30}$") || !text.Contains(key))
            throw new AppError(400, "Geçersiz OCR satırı.");
        await using var db = await database.Open(ct);
        const string owned = "EXISTS(SELECT 1 FROM hotcollect.collection_items c WHERE c.user_id=@u AND c.variant_id=v.variant_id)";
        var rows = await Database.Query(db, $"SELECT v.variant_id, v.catalog - 'images' AS catalog, {owned} AS owned, (SELECT p.id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id, regexp_replace(lower(v.catalog->>'title'),'[^a-z0-9]','','g') AS norm, v.catalog->>'release_year' AS ry FROM hotcollect.catalog_effective v WHERE regexp_replace(lower(v.catalog->>'title'),'[^a-z0-9]','','g') LIKE '%'||@k||'%' LIMIT 3000", ct, ("u", user), ("k", key));
        var items = rows
            .Select(r => (row: r, distance: Distance(text, (string)r["norm"]!), title: (string)r["norm"]!))
            .Where(x => x.distance <= 2 * Math.Max(2, (int)Math.Ceiling(x.title.Length * 0.35)))
            .OrderBy(x => x.distance)
            .ThenByDescending(x => int.TryParse(x.row["ry"] as string, out var y) ? y : 0)
            .Take(5)
            .Select(x => { x.row.Remove("norm"); x.row.Remove("ry"); return x.row; })
            .ToList();
        return new { items, total = items.Count, page = 1, pageSize = 5, source = "HotMigrator · diecastDb (gayriresmî kaynak)", imageRightsVerified = false };
    }
    // OCR mixes up similar shapes ('67 → '87, C10 → CO); those swaps cost half.
    static readonly HashSet<(char, char)> Confusable = new[] { "0o", "1l", "1i", "li", "68", "5s", "8b", "6b", "2z", "ce", "0d", "un", "rn" }
        .SelectMany(p => new[] { (p[0], p[1]), (p[1], p[0]) }).ToHashSet();
    // Edit distance in half steps: insert/delete/substitute 2, confusable substitute 1.
    static int Distance(string a, string b)
    {
        var prev = new int[b.Length + 1]; var cur = new int[b.Length + 1];
        for (var j = 0; j <= b.Length; j++) prev[j] = 2 * j;
        for (var i = 1; i <= a.Length; i++)
        {
            cur[0] = 2 * i;
            for (var j = 1; j <= b.Length; j++)
                cur[j] = Math.Min(Math.Min(cur[j - 1] + 2, prev[j] + 2), prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : Confusable.Contains((a[i - 1], b[j - 1])) ? 1 : 2));
            (prev, cur) = (cur, prev);
        }
        return prev[b.Length];
    }
    public static string? NormalizeCardedModel(string value)
    {
        if (value.Length > 160 || System.Text.RegularExpressions.Regex.IsMatch(value,
            @"hot\s*wheels|mattel|copyright|©|all rights|made in|manufactur|warning|assortment|mainline|treasure\s*hunt|\bseries\b|\bhw\b|\d+\s*/\s*\d+|\bages?\b|\bscale\b|\bcollection\b", System.Text.RegularExpressions.RegexOptions.IgnoreCase)) return null;
        var normalized = System.Text.RegularExpressions.Regex.Replace(value.ToLowerInvariant(), "[^a-z0-9]", "");
        return normalized.Length is >= 3 and <= 100 && normalized.Count(c => c is >= 'a' and <= 'z') >= 2 ? normalized : null;
    }
    public async Task<Dictionary<string, object?>> Detail(Guid id, string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT variant_id,catalog - 'images' AS catalog,source_repository,source_path,source_id,source_commit,source_url, EXISTS(SELECT 1 FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=@id) AS owned,EXISTS(SELECT 1 FROM hotcollect.catalog_change_requests WHERE user_id=@u AND variant_id=@id AND status='Pending') AS change_pending,(SELECT count(*) FROM hotcollect.instances i JOIN hotcollect.collection_items ci ON ci.id=i.item_id WHERE ci.user_id=@u AND ci.variant_id=@id) AS owned_copies,(SELECT id FROM hotcollect.photos WHERE variant_id=@id AND status='Approved' AND consent) AS photo_id,EXISTS(SELECT 1 FROM hotcollect.photos WHERE variant_id=@id AND status IN ('Pending','Processing')) AS contribution_reserved FROM hotcollect.catalog_effective WHERE variant_id=@id", ct, ("id", id), ("u", user));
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
            if (string.Equals(input.Trim(), text.Trim(), StringComparison.OrdinalIgnoreCase)) { score += config.GetValue<double?>("Matcher:Weights:" + field) ?? weight; reasons.Add(label + " aynı"); }
        }
        Compare(f.ProductCode, "sku", "Ürün kodu", 35); Compare(f.ModelName, "title", "Model", 30); Compare(f.Brand, "oem", "Marka", 5);
        Compare(f.ReleaseYear?.ToString(), "release_year", "Yıl", 10); Compare(f.Series, "series_name", "Seri", 5); Compare(f.Color, "body_color", "Renk", 5); Compare(f.WheelType, "wheel_types", "Jant", 10);
        // Tampos is absent in the source contract; never manufacture a match for it.
        return (score, reasons.ToArray());
    }
    public async Task<Match[]> Match(Features features, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(features.ModelName) && string.IsNullOrWhiteSpace(features.ProductCode)) return [];
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT variant_id,catalog - 'images' AS catalog,(SELECT id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id FROM hotcollect.catalog_effective v WHERE (@sku<>'' AND catalog->>'sku' ILIKE @sku) OR (@model<>'' AND catalog->>'title' ILIKE '%'||@model||'%') ORDER BY variant_id LIMIT 500", ct, ("sku", Database.Like(features.ProductCode)), ("model", Database.Like(features.ModelName)));
        return rows.Select(r => { var c = (JsonElement)r["catalog"]!; var s = Score(features, c, config); return new Match((Guid)r["variant_id"]!, c, s.Score, s.Reasons,r["photo_id"] as Guid?); })
            .Where(m => m.Score >= config.GetValue("Matcher:MinimumScore", 25d)).OrderByDescending(m => m.Score).ThenBy(m => m.VariantId).Take(5).ToArray();
    }
}
