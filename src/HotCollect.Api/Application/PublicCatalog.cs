using System.Globalization;
using System.Text;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

/// <summary>One catalogue row with the fields that anyone may read. No image address of the source is ever in it.</summary>
public sealed class PublicVariant
{
    public required Guid Id; public required string Code, Title; public int? Year;
    public string Series = "", Brand = "", Color = "", Sku = "", Segment = "", Rarity = "", Wheels = "", Base = "", Interior = "", Country = "", SeriesIndex = "", Number = "", Casting = "", Scale = "";
    public string Car = "", Slug = "";
    /// <summary>Rows that differ only in a detail such as the wheels share the page of the first one.</summary>
    public PublicVariant Main = null!;
    public string Path => $"/cars/{Car}/{Slug}";
    public bool Distinct => Main == this && Color != "" && Year is not null && (Sku != "" || Series != "");
}
public sealed record PublicGroup(string Slug, string Name, PublicVariant[] Items)
{
    public int Cars { get; } = Items.Select(x => x.Car).Distinct().Count();
    public (int From, int To)? Years { get; } = Items.Any(x => x.Year is not null) ? (Items.Min(x => x.Year ?? int.MaxValue), Items.Max(x => x.Year ?? 0)) : null;
}

/// <summary>An immutable picture of the catalogue. Pages are built from it without asking the database.</summary>
public sealed class CatalogSnapshot
{
    public const int MinSeries = 10, MinYear = 10, MinBrand = 5;
    public PublicVariant[] All { get; }
    public IReadOnlyDictionary<string, PublicVariant> ByCode { get; }
    public IReadOnlyDictionary<Guid, PublicVariant> ById { get; }
    public IReadOnlyDictionary<string, PublicGroup> Cars { get; }
    public IReadOnlyDictionary<string, PublicGroup> Brands { get; }
    public IReadOnlyDictionary<string, PublicGroup> Series { get; }
    public IReadOnlyDictionary<string, PublicGroup> Years { get; }
    /// <summary>Key: <c>treasure-hunt</c> or <c>super-treasure-hunt</c>, and the same with <c>/year</c>.</summary>
    public IReadOnlyDictionary<string, PublicGroup> Rare { get; }
    /// <summary>Earlier address names that now belong to another page: <c>car:old</c> to <c>new</c>.</summary>
    public IReadOnlyDictionary<string, string> Moved { get; }
    public static readonly (string Slug, string Rarity)[] Rarities = [("treasure-hunt", "Treasure Hunt"), ("super-treasure-hunt", "Super Treasure Hunt")];

    public CatalogSnapshot(IEnumerable<(PublicVariant Item, string? OldTitle, string? OldBrand, string? OldSeries)> rows, SeoAlias[] aliases)
    {
        var alias = aliases.GroupBy(a => a.Kind + ":" + a.From).ToDictionary(g => g.Key, g => g.Last().To); var moved = new Dictionary<string, string>(alias);
        string Name(string kind, string slug) => alias.GetValueOrDefault(kind + ":" + slug, slug);
        var source = rows.Where(r => Slugs.Of(r.Item.Title) != "").ToArray(); var all = source.Select(r => r.Item).OrderByDescending(v => v.Year ?? 0).ThenBy(v => v.Title, StringComparer.OrdinalIgnoreCase).ThenBy(v => v.Id).ToArray();
        var seen = new Dictionary<string, PublicVariant>();
        foreach (var v in all)
        {
            v.Car = Name("car", Slugs.Of(v.Title));
            v.Code = v.Id.ToString("N")[..10]; if (!seen.TryAdd(v.Code, v)) { v.Code = v.Id.ToString("N"); seen[v.Code] = v; }
            v.Slug = string.Join('-', new[] { v.Year?.ToString(CultureInfo.InvariantCulture) ?? "", Slugs.Of(v.Series), Slugs.Of(v.Color), v.Code }.Where(x => x != ""));
        }
        foreach (var same in all.GroupBy(v => (v.Car, v.Year, v.Series, v.Color))) { var main = same.OrderByDescending(v => v.Sku != "").ThenBy(v => v.Id).First(); foreach (var v in same) v.Main = main; }
        All = all; ByCode = seen; ById = all.ToDictionary(v => v.Id);
        Dictionary<string, PublicGroup> Group(string kind, Func<PublicVariant, string> value) => all.Where(v => Slugs.Of(value(v)) != "").GroupBy(v => Name(kind, Slugs.Of(value(v))))
            .ToDictionary(g => g.Key, g => new PublicGroup(g.Key, Spelling(g.Select(value), kind == "car" ? null : g.Key), g.ToArray()));
        Cars = Group("car", v => v.Title); Brands = Group("brand", v => v.Brand); Series = Group("series", v => v.Series);
        Years = all.Where(v => v.Year is not null).GroupBy(v => v.Year!.Value.ToString(CultureInfo.InvariantCulture)).ToDictionary(g => g.Key, g => new PublicGroup(g.Key, g.Key, g.ToArray()));
        var rare = new Dictionary<string, PublicGroup>();
        foreach (var (slug, rarity) in Rarities)
        {
            var items = all.Where(v => v.Rarity.Equals(rarity, StringComparison.OrdinalIgnoreCase)).ToArray(); if (items.Length == 0) continue;
            rare[slug] = new(slug, rarity, items);
            foreach (var year in items.Where(v => v.Year is not null).GroupBy(v => v.Year!.Value)) rare[$"{slug}/{year.Key}"] = new(year.Key.ToString(CultureInfo.InvariantCulture), rarity, year.ToArray());
        }
        Rare = rare;
        // An approved correction can rename a car. The address made from the imported name then leads to the new one.
        foreach (var (item, title, brand, series) in source)
            foreach (var (kind, old, now, groups) in new[] { ("car", title, item.Title, Cars), ("brand", brand, item.Brand, Brands), ("series", series, item.Series, Series) })
                if (old is not null && Slugs.Of(old) is { Length: > 0 } from && !groups.ContainsKey(from) && Slugs.Of(now) is { Length: > 0 } to) moved.TryAdd($"{kind}:{from}", Name(kind, to));
        Moved = moved;
    }
    // The most used spelling; between equals the one that is not all capitals.
    static string Spelling(IEnumerable<string> names, string? _) => names.GroupBy(x => x.Trim()).OrderByDescending(g => g.Count()).ThenBy(g => g.Key == g.Key.ToUpperInvariant()).ThenBy(g => g.Key, StringComparer.Ordinal).First().Key;

    /// <summary>Different address names made of the same words, for example "SKYLINE GT-R NISSAN" and "Nissan Skyline GT-R". Only suggested; an administrator decides.</summary>
    public IEnumerable<object> Suggestions(int limit) => new[] { ("car", Cars), ("brand", Brands), ("series", Series) }.SelectMany(x => x.Item2.Values
        .GroupBy(g => string.Concat(g.Slug.Split('-').Order(StringComparer.Ordinal))).Where(g => g.Count() > 1)
        .Select(g => g.OrderByDescending(y => y.Items.Length).ToArray()).SelectMany(g => g.Skip(1).Select(y => (object)new { kind = x.Item1, from = y.Slug, fromName = y.Name, to = g[0].Slug, toName = g[0].Name }))).Take(limit);
}

public static class Slugs
{
    public static string Of(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return "";
        var s = new StringBuilder(); var gap = false;
        foreach (var c in text.Normalize(NormalizationForm.FormD))
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark || c is '\'' or '’' or '‘' or '`') continue;
            var part = c switch { 'ı' => "i", 'ß' => "ss", 'æ' or 'Æ' => "ae", 'ø' or 'Ø' => "o", '&' => " ", _ => char.IsAsciiLetterOrDigit(c) ? char.ToLowerInvariant(c).ToString() : " " };
            if (part == " ") { gap = s.Length > 0; continue; }
            if (gap) s.Append('-'); gap = false; s.Append(part);
            if (s.Length >= 80) break;
        }
        return s.ToString();
    }
}

/// <summary>Keeps the current snapshot. It asks once a minute whether the catalogue has changed and reads it again only then.</summary>
public sealed class PublicCatalog(Database database, SettingsService settings)
{
    static readonly TimeSpan Fresh = TimeSpan.FromMinutes(1);
    readonly SemaphoreSlim gate = new(1, 1);
    CatalogSnapshot? current; string? version; DateTime checkedAt;

    public async Task<CatalogSnapshot> Get(CancellationToken ct)
    {
        if (current is { } fresh && checkedAt > DateTime.UtcNow - Fresh) return fresh;
        // Others keep reading the previous picture while one request looks for changes.
        if (!await gate.WaitAsync(current is null ? Timeout.Infinite : 0, ct)) return current!;
        try
        {
            if (current is { } again && checkedAt > DateTime.UtcNow - Fresh) return again;
            var aliases = (await settings.Seo(ct)).Aliases;
            await using var db = await database.Open(ct);
            var now = (string)(await Database.Query(db, "SELECT (SELECT count(*)||':'||coalesce(max(imported_at)::text,'') FROM public.catalog_variants)||':'||(SELECT count(*)||':'||coalesce(max(updated_at)::text,'') FROM hotcollect.catalog_corrections) AS v", ct))[0]["v"]! + string.Join(';', aliases.Select(a => $"{a.Kind}:{a.From}:{a.To}"));
            if (current is null || now != version)
            {
                string F(string name) => $"btrim(v.catalog->>'{name}') AS {name}";
                var rows = await Database.Query(db, $"SELECT v.variant_id,{string.Join(',', new[] { "title", "release_year", "series_name", "oem", "body_color", "sku", "segment", "rarity", "wheel_types", "base_color", "base_material", "interior_colors", "country_of_origin", "series_index", "mainline_index", "casting_number", "scale" }.Select(F))},CASE WHEN c.variant_id IS NOT NULL THEN o.catalog->>'title' END AS old_title,CASE WHEN c.variant_id IS NOT NULL THEN o.catalog->>'oem' END AS old_brand,CASE WHEN c.variant_id IS NOT NULL THEN o.catalog->>'series_name' END AS old_series FROM hotcollect.catalog_effective v LEFT JOIN hotcollect.catalog_corrections c USING(variant_id) LEFT JOIN public.catalog_variants o ON o.variant_id=c.variant_id", ct);
                current = new(rows.Select(r =>
                {
                    string S(string key) => r[key] as string ?? "";
                    return (new PublicVariant
                    {
                        Id = (Guid)r["variant_id"]!, Code = "", Title = S("title"), Year = int.TryParse(S("release_year"), out var y) && y is > 1900 and < 2200 ? y : null, Series = S("series_name"), Brand = S("oem"), Color = S("body_color"), Sku = S("sku"), Segment = S("segment"), Rarity = S("rarity"),
                        Wheels = S("wheel_types"), Base = string.Join(", ", new[] { S("base_color"), S("base_material") }.Where(x => x != "")), Interior = S("interior_colors"), Country = S("country_of_origin"), SeriesIndex = S("series_index"), Number = S("mainline_index"), Casting = S("casting_number"), Scale = S("scale"),
                    }, r["old_title"] as string, r["old_brand"] as string, r["old_series"] as string);
                }), aliases);
                version = now;
            }
            checkedAt = DateTime.UtcNow;
            return current;
        }
        finally { gate.Release(); }
    }
    /// <summary>The next request looks again, for example after an administrator joined two names.</summary>
    public void Recheck() => checkedAt = default;
}
