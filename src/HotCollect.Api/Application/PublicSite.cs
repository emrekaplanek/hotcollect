using System.Globalization;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Text.Unicode;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

/// <summary>Everything one public page consists of. Titles, canonical address, language links and structured data all come from here.</summary>
public sealed class PublicPage
{
    public required string Kind, Lang, Path, Heading, Body; public string Title = "", Description = "";
    public Dictionary<string, string> Values = [];
    /// <summary>Built from the catalogue. Offered to search engines only once the right to publish the data is settled.</summary>
    public bool Vehicle;
    /// <summary>Too little of its own to be listed; people can still open it.</summary>
    public bool Thin;
    public bool Private;
    /// <summary>The page this one is a near copy of.</summary>
    public string? Canonical;
    /// <summary>The same page in the other language, by language. One entry when it is not translated.</summary>
    public Dictionary<string, string> Languages = [];
    public List<(string Name, string Path)> Crumbs = [];
    public List<JsonObject> Data = []; public string? Image; public DateTime? Updated;
}
public sealed record PublicResult(PublicPage? Page = null, string? Redirect = null);

public sealed partial class PublicSite(Database database, SettingsService settings, PublicCatalog catalog, PublicDocuments documents)
{
    const int PerPage = 100, TableRows = 1000, Links = 12;
    static readonly HtmlEncoder Html = HtmlEncoder.Create(UnicodeRanges.All);
    public static string E(string? s) => Html.Encode(s ?? "");
    static string L(string lang, string tr, string en) => lang == "en" ? en : tr;
    static string N(int n, string lang) => n.ToString("N0", CultureInfo.GetCultureInfo(lang == "en" ? "en-US" : "tr-TR"));
    static string Range((int From, int To)? years) => years is not { } y ? "" : y.From == y.To ? y.From.ToString(CultureInfo.InvariantCulture) : $"{y.From}-{y.To}";
    static string A(string href, string text, string css = "") => $"<a{(css == "" ? "" : $" class=\"{css}\"")} href=\"{E(href)}\">{E(text)}</a>";
    static string List(IEnumerable<string> items, string css = "links") => $"<ul class=\"{css}\">{string.Concat(items.Select(i => $"<li>{i}</li>"))}</ul>";
    static string Section(string title, string body, string more = "") => body == "" ? "" : $"<section><h2>{E(title)}</h2>{body}{more}</section>";

    public async Task<PublicResult> Resolve(string lang, string rest, IQueryCollection query, CancellationToken ct)
    {
        var seo = await settings.Seo(ct); if (!seo.Pages) return new();
        var c = await catalog.Get(ct); var docs = await documents.Published(ct); var parts = rest.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length > 0 && rest != string.Join('/', parts)) return new(Redirect: $"/{lang}/{string.Join('/', parts)}");
        var number = 1; if (query["page"] is [{ } raw] && (!int.TryParse(raw, NumberStyles.None, CultureInfo.InvariantCulture, out number) || number < 1 || parts is not ["cars"])) return new();
        string Moved(string kind, string slug, string folder) => c.Moved.TryGetValue(kind + ":" + slug, out var to) ? $"/{lang}/{folder}/{to}" : "";
        PublicPage? page = null; var redirect = "";
        switch (parts)
        {
            case []: page = Home(lang, c, docs); break;
            case ["cars"]: page = Cars(lang, c, number); break;
            case ["cars", var car]: if (c.Cars.TryGetValue(car, out var group)) page = await Car(lang, c, group, docs, seo, ct); else redirect = Moved("car", car, "cars"); break;
            // The short code at the end decides; the words before it may be old.
            case ["cars", _, var slug]: if (c.ByCode.TryGetValue(slug[(slug.LastIndexOf('-') + 1)..], out var v)) { if ("/" + rest != v.Path) redirect = $"/{lang}{v.Path}"; else page = await Variant(lang, c, v, seo, ct); } break;
            case ["brands"]: page = Index(lang, "brands", c.Brands.Values.Where(g => g.Cars >= CatalogSnapshot.MinBrand), L(lang, "Markalar", "Brands")); break;
            case ["brands", var brand]: if (c.Brands.TryGetValue(brand, out var b)) page = Brand(lang, c, b); else redirect = Moved("brand", brand, "brands"); break;
            case ["series"]: page = Index(lang, "series", c.Series.Values.Where(g => g.Items.Length >= CatalogSnapshot.MinSeries), L(lang, "Seriler", "Series")); break;
            case ["series", var series]: if (c.Series.TryGetValue(series, out var s)) page = Series(lang, c, s); else redirect = Moved("series", series, "series"); break;
            case ["years"]: page = Years(lang, c); break;
            case ["years", var year]: if (c.Years.TryGetValue(year, out var y)) page = Year(lang, c, y); break;
            case ["treasure-hunt" or "super-treasure-hunt"]: if (c.Rare.TryGetValue(parts[0], out var all)) page = Rare(lang, c, all, docs); break;
            case ["treasure-hunt" or "super-treasure-hunt", var ry]: if (c.Rare.TryGetValue(parts[0] + "/" + ry, out var some)) page = RareYear(lang, c, parts[0], some); break;
            case ["guides"]: page = Documents(lang, "guide", docs); break;
            case ["collections"]: page = Documents(lang, "collection", docs); break;
            case ["guides" or "collections", var name]: (page, redirect) = Document(lang, parts[0] == "guides" ? "guide" : "collection", name, docs, c); break;
            case ["features", "photo-recognition"]: page = Feature(lang, "photo", c); break;
            case ["features", "collection-tracker"]: page = Feature(lang, "tracker", c); break;
            case ["collectors", var user]: (page, redirect) = await Collector(lang, user, c, ct); break;
            case ["find"]: page = Find(lang, c, query["q"].ToString()); break;
        }
        if (page is null) return new(Redirect: redirect is null or "" ? null : redirect);
        Finish(page, seo, (await settings.Site(ct)).Brand); return new(page);
    }

    static void Finish(PublicPage p, SeoSettings seo, string brand)
    {
        if (p.Languages.Count == 0) foreach (var l in PublicTexts.Languages) p.Languages[l] = "/" + l + p.Path[3..];
        var own = seo.Overrides.FirstOrDefault(o => o.Path == p.Path.Split('?')[0]);
        if (PublicTexts.Templates.TryGetValue(p.Kind + "." + p.Lang, out var text))
        {
            var changed = seo.Templates.GetValueOrDefault(p.Kind + "." + p.Lang); p.Values["site"] = brand;
            p.Title = PublicTexts.Fill(changed is { Title.Length: > 0 } ? changed.Title : text.Title, p.Values, false);
            p.Description = PublicTexts.Fill(changed is { Description.Length: > 0 } ? changed.Description : text.Description, p.Values, true);
        }
        if (own is { Title.Length: > 0 }) p.Title = own.Title; if (own is { Description.Length: > 0 }) p.Description = own.Description; if (own?.Closed == true) p.Thin = true;
        // A long title loses the site's name first.
        if (!p.Title.Contains(brand, StringComparison.OrdinalIgnoreCase) && p.Title.Length + brand.Length <= 62) p.Title += " | " + brand;
    }

    PublicPage New(string kind, string lang, string path, string heading, string body, bool vehicle, params (string, string)[] crumbs) => new()
    { Kind = kind, Lang = lang, Path = "/" + lang + path, Heading = heading, Body = body, Vehicle = vehicle, Crumbs = [(L(lang, "Ana sayfa", "Home"), $"/{lang}/"), .. crumbs.Select(x => (x.Item1, $"/{lang}{x.Item2}")), (heading, "/" + lang + path)] };

    // ---- Parts that several pages share ----
    static string Table(string lang, IEnumerable<PublicVariant> items, bool car = true, bool year = true, bool series = true, bool check = false)
    {
        var s = new StringBuilder("<div class=\"table\"><table><thead><tr>"); void Head(string t) => s.Append("<th scope=\"col\">").Append(E(t)).Append("</th>");
        if (check) s.Append("<th scope=\"col\" class=\"check\"><span class=\"sr\">").Append(L(lang, "Bende var", "Owned")).Append("</span></th>");
        Head(car ? L(lang, "Araç", "Car") : L(lang, "Çeşit", "Version")); if (year) Head(L(lang, "Yıl", "Year")); if (series) Head(L(lang, "Seri", "Series")); Head(L(lang, "Renk", "Colour")); Head(L(lang, "Jant", "Wheels")); Head(L(lang, "Ürün kodu", "Product code")); Head(L(lang, "Nadirlik", "Rarity"));
        s.Append("</tr></thead><tbody>");
        foreach (var v in items.Take(TableRows))
        {
            s.Append("<tr>"); if (check) s.Append("<td class=\"check\"></td>");
            s.Append("<th scope=\"row\">").Append(A($"/{lang}{v.Path}", car ? v.Title : string.Join(' ', new[] { v.Year?.ToString(CultureInfo.InvariantCulture), v.Color }.Where(x => !string.IsNullOrEmpty(x))) is { Length: > 0 } t ? t : v.Title)).Append("</th>");
            void Cell(string x) => s.Append("<td>").Append(E(x)).Append("</td>");
            if (year) Cell(v.Year?.ToString(CultureInfo.InvariantCulture) ?? ""); if (series) Cell(v.Series + (v.SeriesIndex != "" ? " " + v.SeriesIndex : "")); Cell(v.Color); Cell(v.Wheels); Cell(v.Sku); Cell(v.Rarity); s.Append("</tr>");
        }
        return s.Append("</tbody></table></div>").ToString();
    }
    static string CarLinks(string lang, CatalogSnapshot c, IEnumerable<PublicVariant> items, string except = "", int limit = Links) => items.Where(v => v.Car != except).GroupBy(v => v.Car).Take(limit).Select(g => A($"/{lang}/cars/{g.Key}", c.Cars[g.Key].Name)).ToArray() is { Length: > 0 } a ? List(a) : "";
    static string YearLinks(string lang, IEnumerable<string> years, string folder) => List(years.OrderDescending().Select(y => A($"/{lang}/{folder}/{y}", y)), "chips");
    static string Print(string lang) => $"<p><button type=\"button\" data-print hidden>{L(lang, "Listeyi yazdır", "Print this list")}</button></p>";
    static string Intro(string text) => $"<p class=\"lead\">{E(text)}</p>";
    static JsonObject Items(string origin, IEnumerable<(string Name, string Path)> items) { var n = 0; return new() { ["@type"] = "ItemList", ["itemListElement"] = new JsonArray(items.Take(100).Select(i => (JsonNode)new JsonObject { ["@type"] = "ListItem", ["position"] = ++n, ["name"] = i.Name, ["url"] = origin + i.Path }).ToArray()) }; }
    static JsonObject Collection(PublicPage p, IEnumerable<(string, string)> items) => new() { ["@type"] = "CollectionPage", ["name"] = p.Heading, ["url"] = "{origin}" + p.Path, ["inLanguage"] = p.Lang, ["mainEntity"] = Items("{origin}", items) };

    // ---- Pages ----
    PublicPage Home(string lang, CatalogSnapshot c, PublicDocument[] docs)
    {
        var recent = c.Years.Values.Where(g => g.Items.Length >= CatalogSnapshot.MinYear).OrderByDescending(g => g.Slug).Take(8).Select(g => g.Slug);
        var body = Intro(L(lang, "Aracın fotoğrafını çek, katalogdaki karşılığını bul ve koleksiyonuna ekle. Hangi araçların eksik olduğunu yıl ve seri listelerinden takip et.", "Take a photo of a car, find it in the catalogue and add it to your collection. Use the year and series lists to see what is missing."))
            + $"<p class=\"actions\">{A("/", L(lang, "Koleksiyonuna başla", "Start your collection"), "button")}{A($"/{lang}/find", L(lang, "Araç veya kod ara", "Search a car or code"))}</p>"
            + Section(L(lang, "Yıllara göre listeler", "Lists by year"), YearLinks(lang, recent, "years"), $"<p>{A($"/{lang}/years", L(lang, "Bütün yıllar", "All years"))}</p>")
            + Section(L(lang, "Katalogda gez", "Browse the catalogue"), List(new[] { A($"/{lang}/cars", $"{L(lang, "Bütün araçlar", "All cars")} ({N(c.Cars.Count, lang)})"), A($"/{lang}/brands", L(lang, "Markalar", "Brands")), A($"/{lang}/series", L(lang, "Seriler", "Series")) }.Concat(CatalogSnapshot.Rarities.Where(r => c.Rare.ContainsKey(r.Slug)).Select(r => A($"/{lang}/{r.Slug}", $"{r.Rarity} {L(lang, "listesi", "list")}")))))
            + Section(L(lang, "Neler yapabilirsin?", "What can you do?"), List([A($"/{lang}/features/photo-recognition", L(lang, "Fotoğraftan araç bulma", "Find a car from a photo")), A($"/{lang}/features/collection-tracker", L(lang, "Koleksiyon takibi", "Track your collection"))]))
            + Section(L(lang, "Rehberler", "Guides"), docs.Any(d => d.Kind == "guide" && d.Content[lang].Complete) ? List(docs.Where(d => d.Kind == "guide" && d.Content[lang].Complete).Take(6).Select(d => A($"/{lang}/guides/{d.Content[lang].Slug}", d.Content[lang].Title))) : "", $"<p>{A($"/{lang}/guides", L(lang, "Bütün rehberler", "All guides"))}</p>")
            + (docs.Any(d => d.Kind == "collection" && d.Content[lang].Complete) ? $"<p>{A($"/{lang}/collections", L(lang, "Seçilmiş listeler", "Hand-picked lists"))}</p>" : "");
        var p = New("home", lang, "/", L(lang, "Hot Wheels koleksiyonunu tanı, kaydet, tamamla", "Identify, record and complete your Hot Wheels collection"), body, false); p.Crumbs.Clear();
        p.Data = [new() { ["@type"] = "WebSite", ["name"] = "{brand}", ["url"] = "{origin}/" + lang + "/", ["inLanguage"] = lang }, new() { ["@type"] = "Organization", ["name"] = "{brand}", ["url"] = "{origin}/", ["logo"] = "{origin}/favicon.svg" }];
        return p;
    }
    PublicPage? Cars(string lang, CatalogSnapshot c, int number)
    {
        var all = c.Cars.Values.OrderBy(g => g.Slug, StringComparer.Ordinal).ToArray(); var pages = Math.Max(1, (all.Length + PerPage - 1) / PerPage); if (number > pages) return null;
        var shown = all.Skip((number - 1) * PerPage).Take(PerPage).ToArray(); string Page(int n) => $"/{lang}/cars" + (n == 1 ? "" : "?page=" + n);
        var body = Intro(L(lang, $"Katalogda {N(all.Length, lang)} araç adı ve {N(c.All.Length, lang)} çeşit var.", $"The catalogue has {N(all.Length, lang)} car names and {N(c.All.Length, lang)} versions."))
            + List(shown.Select(g => $"{A($"/{lang}/cars/{g.Slug}", g.Name)} <small>{E(string.Join(" · ", new[] { N(g.Items.Length, lang) + " " + L(lang, "çeşit", g.Items.Length == 1 ? "version" : "versions"), Range(g.Years) }.Where(x => x != "")))}</small>"))
            + $"<nav class=\"pages\" aria-label=\"{L(lang, "Sayfalar", "Pages")}\">{string.Concat(Enumerable.Range(1, pages).Select(n => n == number ? $"<strong aria-current=\"page\">{n}</strong>" : A(Page(n), n.ToString(CultureInfo.InvariantCulture))))}</nav>";
        var p = New("cars", lang, "/cars", L(lang, "Bütün Hot Wheels araçları", "All Hot Wheels cars"), body, true); p.Values["count"] = N(all.Length, lang);
        if (number > 1) { p.Path = Page(number); p.Languages = PublicTexts.Languages.ToDictionary(l => l, l => $"/{l}/cars?page={number}"); p.Heading += L(lang, $", sayfa {number}", $", page {number}"); p.Crumbs[^1] = (p.Heading, p.Path); }
        p.Data = [Collection(p, shown.Select(g => (g.Name, $"/{lang}/cars/{g.Slug}")))]; return p;
    }
    async Task<PublicPage> Car(string lang, CatalogSnapshot c, PublicGroup g, PublicDocument[] docs, SeoSettings seo, CancellationToken ct)
    {
        var first = g.Items[0]; var brand = g.Items.Select(v => v.Brand).Where(x => x != "").GroupBy(x => Slugs.Of(x)).OrderByDescending(x => x.Count()).FirstOrDefault()?.First();
        var brandGroup = brand is null ? null : c.Brands.GetValueOrDefault(Slugs.Of(brand)) ?? (c.Moved.TryGetValue("brand:" + Slugs.Of(brand), out var moved) ? c.Brands.GetValueOrDefault(moved) : null);
        var facts = L(lang, $"{g.Name} için katalogda {N(g.Items.Length, lang)} çeşit var.", $"The catalogue has {N(g.Items.Length, lang)} {(g.Items.Length == 1 ? "version" : "versions")} of the {g.Name}.") + (g.Years is { } y ? y.From == y.To ? L(lang, $" Yıl: {y.From}.", $" Year: {y.From}.") : L(lang, $" İlki {y.From}, sonuncusu {y.To} yılından.", $" The first is from {y.From}, the latest from {y.To}.") : "");
        var rare = g.Items.Where(v => v.Rarity != "").GroupBy(v => v.Rarity).Select(r => $"{r.Key}: {N(r.Count(), lang)}").ToArray(); if (rare.Length > 0) facts += " " + string.Join(", ", rare) + ".";
        var photo = await Photo(g.Items, seo, ct);
        var body = Intro(facts) + Picture(photo, lang) + $"<p class=\"actions\">{A("/#vehicle/" + first.Id, L(lang, "Koleksiyonuma ekle", "Add to my collection"), "button")}{A("/#scan", L(lang, "Fotoğrafla tara", "Scan a photo"))}</p>"
            + Section(L(lang, "Bütün çeşitler", "All versions"), Table(lang, g.Items, car: false))
            + (brandGroup is null ? "" : Section(L(lang, $"Diğer {brandGroup.Name} araçları", $"Other {brandGroup.Name} cars"), CarLinks(lang, c, brandGroup.Items, g.Slug), $"<p>{A($"/{lang}/brands/{brandGroup.Slug}", L(lang, "Markanın bütün araçları", "All cars of this brand"))}</p>"))
            + Section(L(lang, "Yer aldığı seriler", "Series it appears in"), Chips(g.Items.Where(v => v.Series != "").Select(v => Slugs.Of(v.Series)).Distinct().Select(s => Known(c.Series, c, "series", s)).OfType<PublicGroup>().Take(Links).Select(s => A($"/{lang}/series/{s.Slug}", s.Name))))
            + Section(L(lang, "Yıl listeleri", "Year lists"), Chips(g.Items.Where(v => v.Year is not null).Select(v => v.Year!.Value).Distinct().Take(Links).Select(x => A($"/{lang}/years/{x}", x.ToString(CultureInfo.InvariantCulture)))))
            + (rare.Length > 0 && docs.FirstOrDefault(d => d.Kind == "guide" && d.Content[lang].Complete && d.Content[lang].Slug.Contains("treasure-hunt", StringComparison.Ordinal)) is { } guide ? $"<p>{A($"/{lang}/guides/{guide.Content[lang].Slug}", guide.Content[lang].Title)}</p>" : "");
        var p = New("car", lang, "/cars/" + g.Slug, "Hot Wheels " + g.Name, body, true, (L(lang, "Araçlar", "Cars"), "/cars")); p.Image = photo;
        p.Values = new() { ["name"] = g.Name, ["count"] = N(g.Items.Length, lang), ["years"] = Range(g.Years), ["brand"] = brandGroup?.Name ?? "" };
        p.Data = [Collection(p, g.Items.Where(v => v.Main == v).Select(v => (Label(v), $"/{lang}{v.Path}")))]; Pictured(p, photo); return p;
    }
    static PublicGroup? Known(IReadOnlyDictionary<string, PublicGroup> groups, CatalogSnapshot c, string kind, string slug) => groups.GetValueOrDefault(slug) ?? (c.Moved.TryGetValue(kind + ":" + slug, out var to) ? groups.GetValueOrDefault(to) : null);
    static string Chips(IEnumerable<string> links) => links.ToArray() is { Length: > 0 } a ? List(a, "chips") : "";
    static string Label(PublicVariant v) => string.Join(' ', new[] { v.Title, v.Year?.ToString(CultureInfo.InvariantCulture), v.Color }.Where(x => !string.IsNullOrEmpty(x)));
    async Task<PublicPage> Variant(string lang, CatalogSnapshot c, PublicVariant v, SeoSettings seo, CancellationToken ct)
    {
        var photo = await Photo([v], seo, ct);
        var facts = new[] { (L(lang, "Yıl", "Year"), v.Year?.ToString(CultureInfo.InvariantCulture) ?? ""), (L(lang, "Seri", "Series"), v.Series), (L(lang, "Seri sırası", "Series number"), v.SeriesIndex), (L(lang, "Yıl içindeki sıra", "Collector number"), v.Number), (L(lang, "Marka", "Brand"), v.Brand), (L(lang, "Renk", "Colour"), v.Color), (L(lang, "Jant", "Wheels"), v.Wheels), (L(lang, "Taban", "Base"), v.Base), (L(lang, "İç renk", "Interior"), v.Interior), (L(lang, "Ürün kodu", "Product code"), v.Sku), (L(lang, "Kalıp numarası", "Casting number"), v.Casting), (L(lang, "Segment", "Segment"), v.Segment), (L(lang, "Nadirlik", "Rarity"), v.Rarity), (L(lang, "Üretim yeri", "Made in"), v.Country), (L(lang, "Ölçek", "Scale"), v.Scale) };
        var group = c.Cars[v.Car]; var same = group.Items.Where(x => x.Main == v.Main && x != v).ToArray(); var others = group.Items.Where(x => x.Main != v.Main).ToArray(); var series = v.Series == "" ? null : Known(c.Series, c, "series", Slugs.Of(v.Series));
        var body = Picture(photo, lang) + $"<dl class=\"facts\">{string.Concat(facts.Where(f => f.Item2 != "").Select(f => $"<div><dt>{E(f.Item1)}</dt><dd>{E(f.Item2)}</dd></div>"))}</dl>"
            + $"<p class=\"actions\">{A("/#vehicle/" + v.Id, L(lang, "Koleksiyonuma ekle", "Add to my collection"), "button")}{A($"/{lang}/cars/{v.Car}", L(lang, "Bütün çeşitlerini gör", "See all versions"))}</p>"
            + Section(L(lang, "Yalnız ayrıntısı farklı olanlar", "Versions that differ only in a detail"), same.Length == 0 ? "" : Table(lang, same, car: false))
            + Section(L(lang, "Aynı aracın diğer çeşitleri", "Other versions of this car"), others.Length == 0 ? "" : Table(lang, others.Take(Links), car: false))
            + (series is null ? "" : Section(L(lang, "Aynı seriden", "From the same series"), CarLinks(lang, c, series.Items, v.Car), $"<p>{A($"/{lang}/series/{series.Slug}", series.Name)}</p>"))
            + (v.Year is { } year ? $"<p>{A($"/{lang}/years/{year}", L(lang, $"{year} listesinin tamamı", $"The full {year} list"))}</p>" : "")
            + (seo.Widgets ? Embed(lang, "car/" + v.Code) : "");
        var p = New("variant", lang, v.Path, "Hot Wheels " + Label(v), body, true, (L(lang, "Araçlar", "Cars"), "/cars"), (group.Name, "/cars/" + v.Car)); p.Image = photo;
        p.Values = new() { ["name"] = v.Title, ["year"] = v.Year?.ToString(CultureInfo.InvariantCulture) ?? "", ["series"] = v.Series, ["color"] = v.Color, ["sku"] = v.Sku, ["brand"] = v.Brand };
        if (v.Main != v) p.Canonical = $"/{lang}{v.Main.Path}"; else p.Thin = !v.Distinct; Pictured(p, photo); return p;
    }
    static string Embed(string lang, string what) => $"<details class=\"embed\"><summary>{L(lang, "Bu kartı sitene ekle", "Embed this card")}</summary><p>{L(lang, "Aşağıdaki kodu sayfana yapıştır.", "Paste this code into your page.")}</p><code>{E($"<iframe src=\"{{origin}}/embed/{what}?lang={lang}\" width=\"320\" height=\"210\" style=\"border:0\" loading=\"lazy\" title=\"HotCollect\"></iframe>")}</code></details>";
    PublicPage Index(string lang, string kind, IEnumerable<PublicGroup> groups, string heading)
    {
        var all = groups.OrderBy(g => g.Slug, StringComparer.Ordinal).ToArray();
        var p = New(kind == "series" ? "seriesindex" : kind, lang, "/" + kind, "Hot Wheels: " + heading, List(all.Select(g => $"{A($"/{lang}/{kind}/{g.Slug}", g.Name)} <small>{E(string.Join(" · ", new[] { N(g.Items.Length, lang) + " " + L(lang, "çeşit", "versions"), Range(g.Years) }.Where(x => x != "")))}</small>")), true);
        p.Values["count"] = N(all.Length, lang); p.Data = [Collection(p, all.Select(g => (g.Name, $"/{lang}/{kind}/{g.Slug}")))]; return p;
    }
    PublicPage Brand(string lang, CatalogSnapshot c, PublicGroup g)
    {
        var cars = g.Items.GroupBy(v => v.Car).OrderBy(x => x.Key, StringComparer.Ordinal).ToArray();
        var body = Intro(L(lang, $"Markası {g.Name} olarak kayıtlı {N(cars.Length, lang)} araç ve {N(g.Items.Length, lang)} çeşit. Kaynakta markası yazılmayan araçlar bu listede yer almaz.", $"{N(cars.Length, lang)} cars and {N(g.Items.Length, lang)} versions recorded as {g.Name}. Cars whose brand is missing in the source are not in this list."))
            + List(cars.Select(x => $"{A($"/{lang}/cars/{x.Key}", c.Cars[x.Key].Name)} <small>{E($"{N(x.Count(), lang)} {L(lang, "çeşit", "versions")}")}</small>"));
        var p = New("brand", lang, "/brands/" + g.Slug, "Hot Wheels " + g.Name, body, true, (L(lang, "Markalar", "Brands"), "/brands")); p.Thin = cars.Length < CatalogSnapshot.MinBrand;
        p.Values = new() { ["name"] = g.Name, ["cars"] = N(cars.Length, lang), ["count"] = N(g.Items.Length, lang), ["years"] = Range(g.Years) }; p.Data = [Collection(p, cars.Select(x => (c.Cars[x.Key].Name, $"/{lang}/cars/{x.Key}")))]; return p;
    }
    PublicPage Series(string lang, CatalogSnapshot c, PublicGroup g)
    {
        var body = Intro(L(lang, $"{g.Name} serisinde {N(g.Items.Length, lang)} çeşit var.", $"There are {N(g.Items.Length, lang)} versions in the {g.Name} series.")) + Print(lang) + Table(lang, g.Items, series: false, check: true) + Cut(lang, g)
            + Section(L(lang, "Yıl listeleri", "Year lists"), Chips(g.Items.Where(v => v.Year is not null).Select(v => v.Year!.Value).Distinct().Take(Links).Select(x => A($"/{lang}/years/{x}", x.ToString(CultureInfo.InvariantCulture)))));
        var p = New("series", lang, "/series/" + g.Slug, "Hot Wheels " + g.Name, body, true, (L(lang, "Seriler", "Series"), "/series")); p.Thin = g.Items.Length < CatalogSnapshot.MinSeries;
        p.Values = new() { ["name"] = g.Name, ["count"] = N(g.Items.Length, lang), ["years"] = Range(g.Years) }; p.Data = [Collection(p, g.Items.Where(v => v.Main == v).Select(v => (Label(v), $"/{lang}{v.Path}")))]; return p;
    }
    static string Cut(string lang, PublicGroup g) => g.Items.Length <= TableRows ? "" : $"<p>{L(lang, $"İlk {N(TableRows, lang)} çeşit gösteriliyor.", $"The first {N(TableRows, lang)} versions are shown.")}</p>";
    PublicPage Years(string lang, CatalogSnapshot c)
    {
        var all = c.Years.Values.Where(g => g.Items.Length >= CatalogSnapshot.MinYear).OrderByDescending(g => g.Slug).ToArray();
        var p = New("years", lang, "/years", L(lang, "Yıllara göre Hot Wheels listeleri", "Hot Wheels lists by year"), List(all.Select(g => $"{A($"/{lang}/years/{g.Slug}", g.Slug)} <small>{N(g.Items.Length, lang)} {L(lang, "çeşit", "versions")}</small>")), true);
        if (all.Length > 0) p.Values = new() { ["from"] = all[^1].Slug, ["to"] = all[0].Slug }; p.Data = [Collection(p, all.Select(g => (g.Slug, $"/{lang}/years/{g.Slug}")))]; return p;
    }
    PublicPage Year(string lang, CatalogSnapshot c, PublicGroup g)
    {
        var items = g.Items.OrderBy(v => v.Segment).ThenBy(v => v.Series, StringComparer.OrdinalIgnoreCase).ThenBy(v => int.TryParse(v.SeriesIndex.Split('/')[0], out var n) ? n : 999).ThenBy(v => v.Title, StringComparer.OrdinalIgnoreCase).ToArray(); var year = int.Parse(g.Slug, CultureInfo.InvariantCulture);
        var near = new[] { year + 1, year - 1 }.Select(y => y.ToString(CultureInfo.InvariantCulture)).Where(c.Years.ContainsKey).Select(y => A($"/{lang}/years/{y}", y))
            .Concat(CatalogSnapshot.Rarities.Where(r => c.Rare.ContainsKey($"{r.Slug}/{year}")).Select(r => A($"/{lang}/{r.Slug}/{year}", $"{year} {r.Rarity}")));
        var body = Intro(L(lang, $"{year} için katalogda {N(items.Length, lang)} çeşit var: {string.Join(", ", items.Where(v => v.Segment != "").GroupBy(v => v.Segment).Select(s => $"{s.Key} {N(s.Count(), lang)}"))}.", $"The catalogue has {N(items.Length, lang)} versions for {year}: {string.Join(", ", items.Where(v => v.Segment != "").GroupBy(v => v.Segment).Select(s => $"{s.Key} {N(s.Count(), lang)}"))}."))
            + Chips(near) + Print(lang) + Table(lang, items, year: false, check: true) + Cut(lang, g);
        var p = New("year", lang, "/years/" + g.Slug, L(lang, $"Hot Wheels {year} listesi", $"Hot Wheels {year} list"), body, true, (L(lang, "Yıllar", "Years"), "/years")); p.Thin = items.Length < CatalogSnapshot.MinYear;
        p.Values = new() { ["year"] = g.Slug, ["count"] = N(items.Length, lang) }; p.Data = [Collection(p, items.Where(v => v.Main == v).Select(v => (Label(v), $"/{lang}{v.Path}")))]; return p;
    }
    PublicPage Rare(string lang, CatalogSnapshot c, PublicGroup g, PublicDocument[] docs)
    {
        var years = g.Items.Where(v => v.Year is not null).GroupBy(v => v.Year!.Value.ToString(CultureInfo.InvariantCulture)).OrderByDescending(x => x.Key).ToArray();
        var body = Intro(L(lang, $"Katalogda {N(g.Items.Length, lang)} {g.Name} aracı var.", $"The catalogue has {N(g.Items.Length, lang)} {g.Name} cars.")) + YearLinks(lang, years.Select(y => y.Key), g.Slug)
            + List(docs.Where(d => d.Kind == "guide" && d.Content[lang].Complete && d.Content[lang].Slug.Contains("treasure-hunt", StringComparison.Ordinal)).Select(d => A($"/{lang}/guides/{d.Content[lang].Slug}", d.Content[lang].Title)))
            + Print(lang) + Table(lang, g.Items, check: true);
        var p = New("rare", lang, "/" + g.Slug, $"Hot Wheels {g.Name}", body, true); p.Values = new() { ["rarity"] = g.Name, ["count"] = N(g.Items.Length, lang) }; p.Data = [Collection(p, years.Select(y => ($"{g.Name} {y.Key}", $"/{lang}/{g.Slug}/{y.Key}")))]; return p;
    }
    PublicPage RareYear(string lang, CatalogSnapshot c, string folder, PublicGroup g)
    {
        var body = Intro(L(lang, $"{g.Slug} yılında {N(g.Items.Length, lang)} {g.Name} aracı var.", $"There are {N(g.Items.Length, lang)} {g.Name} cars from {g.Slug}.")) + Print(lang) + Table(lang, g.Items, year: false, check: true) + $"<p>{A($"/{lang}/years/{g.Slug}", L(lang, $"{g.Slug} listesinin tamamı", $"The full {g.Slug} list"))}</p>";
        var p = New("rareyear", lang, $"/{folder}/{g.Slug}", $"Hot Wheels {g.Slug} {g.Name}", body, true, (g.Name, "/" + folder)); p.Values = new() { ["rarity"] = g.Name, ["year"] = g.Slug, ["count"] = N(g.Items.Length, lang) }; p.Data = [Collection(p, g.Items.Select(v => (Label(v), $"/{lang}{v.Path}")))]; return p;
    }
    PublicPage Documents(string lang, string kind, PublicDocument[] docs)
    {
        var folder = kind + "s"; var items = docs.Where(d => d.Kind == kind && d.Content[lang].Complete).Select(d => d.Content[lang]).ToArray();
        var p = New(folder, lang, "/" + folder, kind == "guide" ? L(lang, "Koleksiyon rehberleri", "Collecting guides") : L(lang, "Seçilmiş listeler", "Hand-picked lists"),
            items.Length == 0 ? $"<p>{L(lang, "Burada henüz yayınlanmış bir yazı yok.", "Nothing has been published here yet.")}</p>" : List(items.Select(d => $"{A($"/{lang}/{folder}/{d.Slug}", d.Title)}<p>{E(d.Description)}</p>"), "cards"), kind == "collection"); p.Thin = items.Length == 0; return p;
    }
    static (PublicPage?, string) Document(string lang, string kind, string name, PublicDocument[] docs, CatalogSnapshot c)
    {
        var doc = docs.FirstOrDefault(d => d.Kind == kind && d.Content[lang].Complete && d.Content[lang].Slug == name); if (doc is null) return (null, "");
        var t = doc.Content[lang]; var folder = kind + "s"; var cars = doc.Cars.Select(x => Known(c.Cars, c, "car", x)).OfType<PublicGroup>().ToArray();
        var body = Markup(t.Body) + (cars.Length == 0 ? "" : List(cars.Select(g => $"{A($"/{lang}/cars/{g.Slug}", g.Name)} <small>{E($"{N(g.Items.Length, lang)} {L(lang, "çeşit", "versions")} {Range(g.Years)}".Trim())}</small>")));
        var p = new PublicPage { Kind = kind, Lang = lang, Path = $"/{lang}/{folder}/{t.Slug}", Heading = t.Title, Title = t.Title, Description = t.Description, Body = body, Vehicle = kind == "collection", Updated = doc.Updated,
            Crumbs = [(L(lang, "Ana sayfa", "Home"), $"/{lang}/"), (kind == "guide" ? L(lang, "Rehberler", "Guides") : L(lang, "Listeler", "Lists"), $"/{lang}/{folder}"), (t.Title, $"/{lang}/{folder}/{t.Slug}")],
            Languages = doc.Content.Where(x => x.Value.Complete).ToDictionary(x => x.Key, x => $"/{x.Key}/{folder}/{x.Value.Slug}") };
        p.Data = [kind == "guide" ? new() { ["@type"] = "Article", ["headline"] = t.Title, ["description"] = t.Description, ["inLanguage"] = lang, ["dateModified"] = doc.Updated.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), ["mainEntityOfPage"] = "{origin}" + p.Path, ["publisher"] = new JsonObject { ["@type"] = "Organization", ["name"] = "{brand}" } } : Collection(p, cars.Select(g => (g.Name, $"/{lang}/cars/{g.Slug}")))];
        return (p, "");
    }
    /// <summary>Headings, lists, bold and links to this site's own pages. Everything else stays plain text.</summary>
    public static string Markup(string text)
    {
        static string Inline(string s) => Link().Replace(Bold().Replace(E(s), "<strong>$1</strong>"), "<a href=\"$2\">$1</a>");
        var html = new StringBuilder(); var list = false;
        foreach (var block in text.Replace("\r", "").Split('\n').Select(x => x.Trim()))
        {
            if (list && !block.StartsWith("- ", StringComparison.Ordinal)) { html.Append("</ul>"); list = false; }
            if (block == "") continue;
            if (block.StartsWith("## ", StringComparison.Ordinal)) html.Append("<h2>").Append(Inline(block[3..])).Append("</h2>");
            else if (block.StartsWith("- ", StringComparison.Ordinal)) { if (!list) html.Append("<ul>"); list = true; html.Append("<li>").Append(Inline(block[2..])).Append("</li>"); }
            else html.Append("<p>").Append(Inline(block)).Append("</p>");
        }
        return html.Append(list ? "</ul>" : "").ToString();
    }
    [GeneratedRegex("\\*\\*([^*]+)\\*\\*")] private static partial Regex Bold();
    [GeneratedRegex("\\[([^\\]\\[]+)\\]\\((/(?:tr|en)/[a-z0-9/-]*)\\)")] private static partial Regex Link();

    PublicPage Feature(string lang, string kind, CatalogSnapshot c)
    {
        var photo = kind == "photo"; var folder = photo ? "photo-recognition" : "collection-tracker";
        var body = photo ? L(lang, """
            <p class="lead">Aracın adını bilmiyor musun? Fotoğrafını çek; HotCollect katalogdaki olası eşleşmeleri göstersin.</p>
            <h2>Nasıl çalışır?</h2><ol><li><strong>Kartonetli araç:</strong> kartonetteki ad ve ürün kodu telefonunda okunur, katalogda aranır.</li><li><strong>Kartonetsiz araç:</strong> önce aracın altındaki yazı okunur. Yetmezse, izin verirsen fotoğraf yapay zekâ ile değerlendirilir.</li><li><strong>Son karar senin:</strong> önerilen araçları karşılaştırır, doğru olanı onaylarsın.</li></ol>
            <h2>Bilmen gerekenler</h2><ul><li>Yalnız rengi veya jantı farklı çeşitler birbirine çok benzer; sonucu kontrol et.</li><li>Katalogda olmayan araçları bize bildirebilirsin.</li><li>Fotoğraf, sen izin vermeden yapay zekâ hizmetine gönderilmez.</li></ul>
            """, """
            <p class="lead">Not sure which car you have? Take a photo and HotCollect shows the catalogue entries that may match.</p>
            <h2>How it works</h2><ol><li><strong>Carded car:</strong> the name and product code on the card are read on your device and looked up in the catalogue.</li><li><strong>Loose car:</strong> the text under the car is read first. If that is not enough and you agree, the photo is assessed by AI.</li><li><strong>You decide:</strong> compare the suggested cars and confirm the right one.</li></ol>
            <h2>Good to know</h2><ul><li>Versions that differ only in colour or wheels look very similar, so check the result.</li><li>You can tell us about cars that are missing from the catalogue.</li><li>A photo is never sent to the AI service without your permission.</li><li>The web and mobile apps support Turkish and English.</li></ul>
            """) : L(lang, """
            <p class="lead">Neyin var, neyin eksik, neyi arıyorsun? Hepsini tek yerde tut.</p>
            <h2>Neleri kaydedebilirsin?</h2><ul><li>Her fiziksel kopyayı ayrı ayrı: durumu, kartoneti, alış fiyatı ve notun</li><li>Eksik araçlarını seri seri</li><li>İstek listeni ve kendi listelerini</li><li>Yıl, marka ve seriye göre koleksiyon istatistiklerini</li></ul>
            <h2>Ne görünür, ne gizli kalır?</h2><p>Koleksiyonun sana özeldir. İstersen paylaşıma açar, istediğinde kapatırsın. Alış fiyatların ve notların paylaşılan sayfada yer almaz.</p>
            """, """
            <p class="lead">What do you own, what is missing, what are you looking for? Keep it all in one place.</p>
            <h2>What can you record?</h2><ul><li>Every physical copy on its own: condition, packaging, price paid and notes</li><li>Missing cars, series by series</li><li>A wishlist and lists of your own</li><li>Collection statistics by year, brand and series</li></ul>
            <h2>What is visible?</h2><p>Your collection is private. You can share it and stop sharing whenever you like. Prices and notes are never part of a shared page.</p><p>The web and mobile apps support Turkish and English.</p>
            """);
        body += $"<p class=\"actions\">{A("/", L(lang, "Ücretsiz başla", "Start for free"), "button")}{A($"/{lang}/{(photo ? "features/collection-tracker" : "features/photo-recognition")}", photo ? L(lang, "Koleksiyon takibi", "Track your collection") : L(lang, "Fotoğraftan araç bulma", "Find a car from a photo"))}</p>";
        var p = New(kind, lang, "/features/" + folder, photo ? L(lang, "Fotoğraftan Hot Wheels aracı bul", "Find a Hot Wheels car from a photo") : L(lang, "Hot Wheels koleksiyonunu takip et", "Track your Hot Wheels collection"), body, false);
        p.Data = [new() { ["@type"] = "SoftwareApplication", ["name"] = "{brand}", ["applicationCategory"] = "LifestyleApplication", ["operatingSystem"] = "Web", ["url"] = "{origin}" + p.Path, ["description"] = "{description}" }]; return p;
    }
    PublicPage Find(string lang, CatalogSnapshot c, string q)
    {
        q = q.Trim(); if (q.Length > 80) q = q[..80]; var words = Slugs.Of(q).Split('-', StringSplitOptions.RemoveEmptyEntries);
        var found = words.Length == 0 ? [] : c.All.Where(v => v.Sku.Equals(q, StringComparison.OrdinalIgnoreCase) || v.Casting.Equals(q, StringComparison.OrdinalIgnoreCase) || words.All(w => v.Car.Contains(w, StringComparison.Ordinal))).Take(100).ToArray();
        var body = $"<form action=\"/{lang}/find\" method=\"get\" role=\"search\"><label for=\"q\">{L(lang, "Araç adı veya ürün kodu", "Car name or product code")}</label><div><input id=\"q\" name=\"q\" value=\"{E(q)}\" maxlength=\"80\" placeholder=\"DHP63\"><button>{L(lang, "Ara", "Search")}</button></div></form>"
            + (q == "" ? "" : found.Length == 0 ? $"<p role=\"status\">{L(lang, "Eşleşen araç bulunamadı. Kodu kartonetten kontrol et veya adın bir kısmını yaz.", "No car found. Check the code on the card or type part of the name.")}</p>" : $"<p role=\"status\">{L(lang, found.Length == 100 ? "İlk 100 sonuç gösteriliyor." : $"{found.Length} sonuç", found.Length == 100 ? "Showing the first 100 results." : $"{found.Length} {(found.Length == 1 ? "result" : "results")}")}</p>" + Table(lang, found));
        var p = New("find", lang, "/find", L(lang, "Araç veya ürün kodu ara", "Search a car or product code"), body, true); p.Thin = true; p.Private = q != ""; return p;
    }

    /// <summary>Only for a member who switched sharing on; every switch is checked on each request, so closing it works at once.</summary>
    async Task<(PublicPage?, string)> Collector(string lang, string user, CatalogSnapshot c, CancellationToken ct)
    {
        if (await Shared(user, c, ct) is not { } s) return (null, ""); if (s.Username != user) return (null, $"/{lang}/collectors/{s.Username}");
        var top = s.Items.Where(v => v.Series != "").GroupBy(v => v.Series).OrderByDescending(g => g.Count()).ThenBy(g => g.Key).Take(5).ToArray(); var rare = s.Items.Where(v => v.Rarity != "").GroupBy(v => v.Rarity).ToArray();
        var years = s.Items.Where(v => v.Year is not null).Select(v => v.Year!.Value).ToArray();
        var facts = new List<(string, string)> { (L(lang, "Farklı araç", "Different cars"), N(s.Items.Length, lang)) }; facts.AddRange(rare.Select(r => (r.Key, N(r.Count(), lang)))); if (years.Length > 0) facts.Add((L(lang, "Yıllar", "Years"), Range((years.Min(), years.Max()))));
        var body = (s.Bio == "" ? "" : Intro(s.Bio)) + $"<dl class=\"facts\">{string.Concat(facts.Select(f => $"<div><dt>{E(f.Item1)}</dt><dd>{E(f.Item2)}</dd></div>"))}</dl>"
            + Section(L(lang, "En çok aracı olan seriler", "Largest series"), top.Length == 0 ? "" : List(top.Select(g => $"{E(g.Key)} <small>{N(g.Count(), lang)}</small>")))
            + Section(L(lang, "Araçlar", "Cars"), s.Items.Length == 0 ? $"<p>{L(lang, "Koleksiyonda henüz araç yok.", "There are no cars in the collection yet.")}</p>" : Table(lang, s.Items)) + (s.Items.Length > TableRows ? $"<p>{L(lang, $"İlk {N(TableRows, lang)} araç gösteriliyor.", $"The first {N(TableRows, lang)} cars are shown.")}</p>" : "")
            + $"<p>{A("/u/" + s.Username, L(lang, "Profilini gör", "View profile"))}</p>" + ((await settings.Seo(ct)).Widgets ? Embed(lang, "collector/" + s.Username) : "");
        var p = New("collector", lang, "/collectors/" + s.Username, L(lang, $"{s.Name} koleksiyonu", $"{s.Name}'s collection"), body, true); p.Crumbs.Clear(); p.Private = true; p.Thin = !s.Search || s.Items.Length == 0; p.Values = new() { ["name"] = s.Name, ["count"] = N(s.Items.Length, lang) }; return (p, "");
    }
    public sealed record SharedCollection(string Username, string Name, string Bio, bool Search, PublicVariant[] Items);
    public async Task<SharedCollection?> Shared(string user, CatalogSnapshot c, CancellationToken ct)
    {
        if (user.Length > 60) return null; await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT u.id,g.username,g.display_name,g.bio,g.search_visible FROM hotcollect.garage_addresses a JOIN hotcollect.users u ON u.id=a.user_id JOIN hotcollect.garages g ON g.user_id=u.id WHERE a.kind='u' AND a.address=@n AND u.account_status='Active' AND NOT u.community_restricted AND g.public AND g.share_collection", ct, ("n", user.ToLowerInvariant()));
        if (rows.Count == 0) return null; var r = rows[0];
        var items = await Database.Query(db, "SELECT variant_id FROM hotcollect.collection_items WHERE user_id=@u", ct, ("u", r["id"]));
        return new((string)r["username"]!, (string)r["display_name"]!, r["bio"] as string ?? "", r["search_visible"] is true, items.Select(i => c.ById.GetValueOrDefault((Guid)i["variant_id"]!)).OfType<PublicVariant>().OrderBy(v => v.Title, StringComparer.OrdinalIgnoreCase).ThenBy(v => v.Id).ToArray());
    }

    // ---- Photos: only what a member gave for the catalogue and an administrator approved ----
    public const string PhotoRule = "p.status='Approved' AND p.consent AND EXISTS(SELECT 1 FROM hotcollect.users u WHERE u.id=p.user_id AND u.account_status='Active')";
    async Task<string?> Photo(PublicVariant[] items, SeoSettings seo, CancellationToken ct)
    {
        if (!seo.MemberPhotos) return null; await using var db = await database.Open(ct);
        var rows = await Database.Query(db, $"SELECT p.variant_id FROM hotcollect.photos p WHERE p.variant_id=ANY(@ids) AND {PhotoRule} ORDER BY p.created_at DESC LIMIT 1", ct, ("ids", items.Select(v => v.Id).ToArray()));
        return rows.Count == 0 || items.FirstOrDefault(v => v.Id == (Guid)rows[0]["variant_id"]!) is not { } v ? null : $"/img/{v.Code}/hot-wheels-{v.Car}-{v.Slug[..^(v.Code.Length + 1)]}|{Label(v)}";
    }
    static string Picture(string? photo, string lang)
    {
        if (photo is null) return ""; var at = photo.IndexOf('|'); var url = E(photo[..at]);
        return $"<figure><img src=\"{url}-640.webp\" srcset=\"{url}-320.webp 320w, {url}-640.webp 640w, {url}-1280.webp 1280w\" sizes=\"(max-width: 700px) 100vw, 640px\" width=\"640\" height=\"480\" fetchpriority=\"high\" alt=\"Hot Wheels {E(photo[(at + 1)..])}\"><figcaption>{L(lang, "Fotoğraf: bir HotCollect üyesi", "Photo: a HotCollect member")}</figcaption></figure>";
    }
    static void Pictured(PublicPage p, string? photo)
    { if (photo is null) return; var url = "{origin}" + photo[..photo.IndexOf('|')] + "-1280.webp"; p.Data.Add(new() { ["@type"] = "ImageObject", ["contentUrl"] = url, ["name"] = "Hot Wheels " + photo[(photo.IndexOf('|') + 1)..] }); }

    // ---- Site maps ----
    public const int SitemapSize = 10_000;
    /// <summary>The addresses of one part. Only canonical pages that search engines may list; without the data right no page built from the catalogue.</summary>
    public async Task<Dictionary<string, (string Path, DateTime? Updated)[]>> Map(CancellationToken ct)
    {
        var seo = await settings.Seo(ct); var parts = new Dictionary<string, (string, DateTime?)[]>(); if (!seo.Pages) return parts;
        var c = await catalog.Get(ct); var docs = await documents.Published(ct); var closed = seo.Overrides.Where(o => o.Closed).Select(o => o.Path).ToHashSet();
        foreach (var l in PublicTexts.Languages)
        {
            void Add(string name, IEnumerable<(string Path, DateTime? Updated)> items) { var n = 0; foreach (var part in items.Select(i => ("/" + l + i.Path, i.Updated)).Where(i => !closed.Contains(i.Item1)).Chunk(SitemapSize)) parts[$"{l}-{name}-{++n}"] = part; }
            void Paths(string name, IEnumerable<string> items) => Add(name, items.Select(i => (i, (DateTime?)null)));
            var guides = docs.Where(d => d.Kind == "guide" && d.Content[l].Complete).ToArray(); Paths("pages", ["/", "/features/photo-recognition", "/features/collection-tracker", .. guides.Length > 0 ? new[] { "/guides" } : []]);
            Add("guides", guides.Select(d => ("/guides/" + d.Content[l].Slug, (DateTime?)d.Updated)));
            if (!seo.Vehicles) continue;
            var lists = docs.Where(d => d.Kind == "collection" && d.Content[l].Complete).ToArray();
            Paths("lists", new[] { "/cars", "/brands", "/series", "/years" }.Concat(lists.Length > 0 ? ["/collections"] : []).Concat(lists.Select(d => "/collections/" + d.Content[l].Slug)).Concat(c.Rare.Keys.Select(k => "/" + k)));
            Paths("years", c.Years.Values.Where(g => g.Items.Length >= CatalogSnapshot.MinYear).Select(g => "/years/" + g.Slug)); Paths("brands", c.Brands.Values.Where(g => g.Cars >= CatalogSnapshot.MinBrand).Select(g => "/brands/" + g.Slug)); Paths("series", c.Series.Values.Where(g => g.Items.Length >= CatalogSnapshot.MinSeries).Select(g => "/series/" + g.Slug));
            Paths("cars", c.Cars.Keys.Select(k => "/cars/" + k)); Paths("variants", c.All.Where(v => v.Distinct).Select(v => v.Path));
        }
        return parts;
    }
}
