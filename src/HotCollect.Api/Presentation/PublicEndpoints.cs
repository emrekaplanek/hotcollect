using System.Collections.Concurrent;
using System.Globalization;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using SkiaSharp;

namespace HotCollect.Presentation;

/// <summary>Pages that need no sign-in and no JavaScript, and the files search engines ask for. Visitors and crawlers get the same answer.</summary>
public static class PublicEndpoints
{
    public static void AddPublicSite(this WebApplicationBuilder b)
    { b.Services.AddSingleton<PublicCatalog>(); b.Services.AddSingleton<PublicDocuments>(); b.Services.AddSingleton<PublicSite>(); b.Services.AddSingleton<PublicImages>(); }

    public static void MapPublicSite(this WebApplication app)
    {
        foreach (var lang in PublicTexts.Languages)
        {
            app.MapMethods("/" + lang + "/{**rest}", ["GET", "HEAD"], (string? rest, HttpContext c, PublicSite s, SettingsService x, Deployment d, CancellationToken ct) => Page(lang, rest ?? "", c, s, x, d, ct));
        }
        app.MapMethods("/indir", ["GET", "HEAD"], Download);
        app.MapMethods("/support", ["GET", "HEAD"], Support);
        app.MapMethods("/privacy.html", ["GET", "HEAD"], Privacy);
        app.MapMethods("/robots.txt", ["GET", "HEAD"], async (HttpContext c, SettingsService x, Deployment d, CancellationToken ct) =>
        {
            var site = await x.Site(ct); var open = SeoPolicy.Open(await x.Seo(ct), site, d.Stage, c.Request.Host.Host);
            // Closed pages are not blocked here: a crawler has to read the page to see that it must not list it.
            return Results.Text(open ? $"User-agent: *\nDisallow: /api/\nDisallow: /auth/\nDisallow: /odeme/\n\nSitemap: https://{site.Domain}/sitemap.xml\n" : "# Pages on this address carry a noindex header.\nUser-agent: *\nAllow: /\n", "text/plain", Encoding.UTF8);
        });
        app.MapMethods("/sitemap.xml", ["GET", "HEAD"], (HttpContext c, PublicSite s, SettingsService x, Deployment d, CancellationToken ct) => Sitemap(null, c, s, x, d, ct));
        app.MapMethods("/sitemaps/{name}.xml", ["GET", "HEAD"], (string name, HttpContext c, PublicSite s, SettingsService x, Deployment d, CancellationToken ct) => Sitemap(name, c, s, x, d, ct));
        app.MapGet("/og.png", async (string? p, HttpContext c, PublicSite s, PublicImages images, SettingsService x, CancellationToken ct) =>
        {
            if (Split(p) is not { } a || (await s.Resolve(a.Lang, a.Tail, new QueryCollection(), ct)).Page is not { Private: false } page) return Results.NotFound();
            c.Response.Headers.CacheControl = "public, max-age=86400"; return Results.Bytes(images.Card((await x.Site(ct)).Brand, page.Heading, page.Description), "image/png");
        });
        app.MapGet("/img/{code}/{name}.webp", async (string code, string name, HttpContext c, PublicCatalog catalog, PublicImages images, SettingsService x, CancellationToken ct) =>
        {
            var width = name[(name.LastIndexOf('-') + 1)..] switch { "320" => 320, "640" => 640, "1280" => 1280, _ => 0 };
            if (width == 0 || !(await x.Seo(ct)).MemberPhotos || !(await catalog.Get(ct)).ByCode.TryGetValue(code, out var v) || await images.Photo(v.Id, width, ct) is not { } bytes) return Results.NotFound();
            // Short, because a member can withdraw the permission at any time.
            c.Response.Headers.CacheControl = "public, max-age=3600"; return Results.Bytes(bytes, "image/webp");
        });
        app.MapGet("/embed/{kind}/{id}", Embed);

        var admin = app.MapGroup("/api/v1/admin/seo").RequireAuthorization(p => p.RequireRole("Admin"));
        admin.MapGet("", async (ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { AccessService.Require(u, "SettingsManage"); return await s.Read<SeoSettings>("seo", ct); });
        admin.MapPut("", async (SettingsInput<SeoSettings> i, ClaimsPrincipal u, SettingsService s, PublicCatalog catalog, CancellationToken ct) => { AccessService.Require(u, "SettingsManage"); await s.SaveSeo(AccessService.User(u), i, ct); catalog.Recheck(); return Results.NoContent(); });
        admin.MapGet("/report", async (ClaimsPrincipal u, HttpContext c, SettingsService s, Deployment d, PublicCatalog catalog, PublicSite site, CancellationToken ct) =>
        {
            AccessService.Require(u, "SettingsManage"); var seo = await s.Seo(ct); var closed = SeoPolicy.Closed(seo, await s.Site(ct), d.Stage, c.Request.Host.Host); var k = await catalog.Get(ct);
            return new
            {
                open = closed.Count == 0, reasons = closed, vehicles = seo.Vehicles, sitemap = (await site.Map(ct)).Sum(x => x.Value.Length),
                templates = PublicTexts.Templates.Select(t => new { key = t.Key, t.Value.Title, t.Value.Description, fields = PublicTexts.Allowed(t.Key) }),
                counts = new { cars = k.Cars.Count, variants = k.All.Length, years = k.Years.Count, series = k.Series.Count, brands = k.Brands.Count },
                issues = new[]
                {
                    new { label = "Markası yazılmamış çeşit", count = k.All.Count(v => v.Brand == "") }, new { label = "Rengi yazılmamış çeşit", count = k.All.Count(v => v.Color == "") }, new { label = "Ürün kodu yazılmamış çeşit", count = k.All.Count(v => v.Sku == "") },
                    new { label = "Başka bir çeşidin sayfasını gösteren çeşit", count = k.All.Count(v => v.Main != v) }, new { label = "Bilgisi az olduğu için listelenmeyecek çeşit", count = k.All.Count(v => v.Main == v && !v.Distinct) },
                    new { label = "Az araçlı olduğu için listelenmeyecek seri", count = k.Series.Values.Count(g => g.Items.Length < CatalogSnapshot.MinSeries) }, new { label = "Az araçlı olduğu için listelenmeyecek marka", count = k.Brands.Values.Count(g => g.Cars < CatalogSnapshot.MinBrand) },
                },
                suggestions = k.Suggestions(100),
            };
        });
        admin.MapGet("/preview", async (string? path, ClaimsPrincipal u, HttpContext c, SettingsService s, Deployment d, PublicSite site, CancellationToken ct) =>
        {
            AccessService.Require(u, "SettingsManage"); if (Split(path) is not { } a) throw new AppError(400, "Adres /tr/ veya /en/ ile başlamalı.");
            var r = await site.Resolve(a.Lang, a.Tail, new QueryCollection(), ct); if (r.Redirect is not null) return new { redirect = r.Redirect }; if (r.Page is not { } p) throw new AppError(404, "Bu adreste bir sayfa yok.");
            var why = SeoPolicy.Closed(await s.Seo(ct), await s.Site(ct), d.Stage, c.Request.Host.Host); why.AddRange(Reasons(p, await s.Seo(ct)));
            return (object)new { p.Kind, p.Path, p.Title, p.Description, canonical = p.Canonical ?? p.Path, languages = p.Languages, listed = why.Count == 0, reasons = why };
        });
        admin.MapGet("/documents", async (ClaimsPrincipal u, PublicDocuments s, CancellationToken ct) => { AccessService.Require(u, "SettingsManage"); return await s.All(ct); });
        admin.MapPut("/documents/{id:guid}", async (Guid id, DocumentInput i, ClaimsPrincipal u, PublicDocuments s, PublicCatalog catalog, CancellationToken ct) => { await s.Save(u, id, i, await catalog.Get(ct), ct); return Results.NoContent(); });
        admin.MapPost("/documents/preview", (DocumentText i, ClaimsPrincipal u) => { AccessService.Require(u, "SettingsManage"); return new { html = PublicSite.Markup(i.Body.Length > 30_000 ? "" : i.Body) }; });
    }
    static (string Lang, string Tail)? Split(string? path) => path is { Length: > 2 and < 300 } && PublicTexts.Languages.FirstOrDefault(l => path.StartsWith($"/{l}/", StringComparison.Ordinal) || path == "/" + l) is { } lang ? (lang, path.Length > 4 ? path[4..] : "") : null;

    static IEnumerable<string> Reasons(PublicPage p, SeoSettings seo)
    {
        if (p.Vehicle && !seo.Vehicles) yield return "Katalog verisinin kullanım izni netleşti olarak işaretlenmedi.";
        if (p.Canonical is not null) yield return "Neredeyse aynı olan başka bir çeşidin sayfası gösteriliyor."; else if (p.Thin) yield return "Sayfanın kendine ait bilgisi az, sahibi istemedi veya sayfa elle kapatıldı.";
    }

    static async Task<IResult> Page(string lang, string rest, HttpContext c, PublicSite site, SettingsService settings, Deployment deployment, CancellationToken ct)
    {
        if (rest == "" && !c.Request.Path.Value!.EndsWith('/')) return Results.Redirect($"/{lang}/", true);
        var result = await site.Resolve(lang, rest, c.Request.Query, ct);
        if (result.Redirect is { } to) return Results.Redirect(to, true);
        if (result.Page is not { } p) return await NotFound(c, lang, settings, ct);
        var seo = await settings.Seo(ct); var brand = await settings.Site(ct); var listed = !Reasons(p, seo).Any() && SeoPolicy.Open(seo, brand, deployment.Stage, c.Request.Host.Host);
        if (listed) c.Response.Headers.Remove("X-Robots-Tag");
        c.Response.Headers.CacheControl = p.Private || p.Kind == "collector" ? "no-store" : "public, max-age=300";
        return Results.Content(Layout(p, brand, seo, SeoPolicy.Origin(brand, c.Request), listed), "text/html; charset=utf-8");
    }
    /// <summary>For people who were given the address; never listed, whatever the search settings say. The package itself is served by the
    /// "downloads" container of the permanent address only, so the link is absolute and also works from the test site.</summary>
    static async Task<IResult> Download(HttpContext c, SettingsService settings, CancellationToken ct)
    {
        var site = await settings.Site(ct); c.Response.Headers.CacheControl = "no-cache";
        var page = new PublicPage { Kind = "download", Lang = "tr", Path = "/indir", Private = true, Heading = "HotCollect'i telefonuna kur", Title = "Uygulamayı indir | " + site.Brand, Description = "HotCollect Android deneme sürümünü indir veya iPhone'da ana ekranına ekle.",
            Body = """
                <section><h2>Android</h2><p class="actions"><a class="button" href="https://hotcollect.app/downloads/hotcollect.apk">Android uygulamasını indir</a></p><p>Yaklaşık 110 MB, deneme sürümü. Wi-Fi ile indirmeni öneririz.</p>
                <ol><li>İndirme bitince dosyayı aç.</li><li>Telefon sorarsa tarayıcına "bilinmeyen uygulama yükleme" izni ver.</li><li>"Yükle"ye dokun. Hata verirse telefondaki eski HotCollect'i silip yeniden dene; koleksiyonun hesabında kalır.</li></ol></section>
                <section><h2>iPhone</h2><p>iPhone'da indirme gerekmez, siteyi uygulama gibi ana ekranına ekleyebilirsin.</p>
                <ol><li><a href="/">hotcollect.app</a> adresini Safari'de aç.</li><li>Paylaş düğmesine dokun.</li><li>"Ana Ekrana Ekle"yi seç.</li></ol></section>
                """ };
        var culture=CultureInfo.CurrentUICulture.Name;
        page.Lang=LocaleService.Normalize(culture)=="tr-TR"?"tr":"en";
        page.Heading=LocaleText.Message(page.Heading,culture);page.Title=LocaleText.Message("Uygulamayı indir | ",culture)+site.Brand;page.Description=LocaleText.Message(page.Description,culture);
        // Only this application's own static download instructions are translated, never user-authored HTML.
        page.Body=System.Text.RegularExpressions.Regex.Replace(page.Body,@">([^<>]+)<",match=>{
            var source=System.Net.WebUtility.HtmlDecode(match.Groups[1].Value);var trimmed=source.Trim();
            if(trimmed.Length==0)return match.Value;
            var translated=LocaleText.Message(trimmed,culture);if(translated==trimmed)return match.Value;
            var leading=source[..(source.Length-source.TrimStart().Length)];var trailing=source[(source.TrimEnd().Length)..];
            return ">"+System.Net.WebUtility.HtmlEncode(leading+translated+trailing)+"<";
        });
        return Results.Content(Layout(page, site, await settings.Seo(ct), "", false), "text/html; charset=utf-8");
    }
    /// <summary>The privacy address given to the app stores. The text is the static file; who runs the service comes from the admin settings.</summary>
    static async Task<IResult> Privacy(HttpContext c, SettingsService settings, IWebHostEnvironment env, CancellationToken ct)
    {
        var file = env.WebRootFileProvider.GetFileInfo("privacy.html"); if (!file.Exists) return Results.NotFound();
        using var reader = new StreamReader(file.CreateReadStream()); var html = await reader.ReadToEndAsync(ct); var site = await settings.Site(ct);
        var company = PublicSite.E(site.Company); var mail = PublicSite.E(site.Email);
        // A missing value is shown as missing, never invented.
        html = System.Text.RegularExpressions.Regex.Replace(html, @"\{\{(operator|email):([^{}]+)\}\}", m => (m.Groups[1].Value, company, mail) switch { ("operator", not "", _) => company, ("email", _, not "") => $"<a href=\"mailto:{mail}\">{mail}</a>", _ => $"[{m.Groups[2].Value}]" });
        c.Response.Headers.CacheControl = "no-cache"; return Results.Content(html, "text/html; charset=utf-8");
    }
    /// <summary>The support address given to the app stores. It needs no sign-in and says how an account is deleted; never listed.</summary>
    static async Task<IResult> Support(string? lang, HttpContext c, SettingsService settings, CancellationToken ct)
    {
        var site = await settings.Site(ct); c.Response.Headers.CacheControl = "no-cache"; c.Response.Headers.Vary = "Accept-Language, Cookie";
        var tr = lang is "tr" or "en" ? lang == "tr" : LocaleService.Normalize(CultureInfo.CurrentUICulture.Name) == "tr-TR"; string L(string a, string b) => tr ? a : b; var l = L("tr", "en"); var brand = PublicSite.E(site.Brand); var mail = PublicSite.E(site.Email);
        var contact = mail == "" ? L("İletişim adresi henüz girilmedi.", "The contact address has not been entered yet.") : $"{L("Bize e-posta ile yaz:", "Write to us by email:")} <a href=\"mailto:{mail}\">{mail}</a>";
        var page = new PublicPage { Kind = "support", Lang = l, Path = "/support", Private = true, Heading = L("Destek", "Support"), Title = L("Destek | ", "Support | ") + site.Brand, Description = L("HotCollect desteğine ulaş ve hesabını nasıl sileceğini öğren.", "Contact HotCollect support and learn how to delete your account."),
            Languages = new() { ["tr"] = "/support?lang=tr", ["en"] = "/support?lang=en" },
            Body = $"""
                <section><h2>{L("İletişim", "Contact")}</h2><p>{contact}</p><p>{L("Giriş yaptıysan uygulamada Yardım ve Gizlilik ekranından da sorun bildirebilirsin.", "If you are signed in, you can also report a problem from the Help &amp; privacy screen of the app.")}</p></section>
                <section><h2>{L("Sık gerekenler", "Common topics")}</h2><ul><li><a href="#delete-account">{L("Hesabımı nasıl silerim?", "How do I delete my account?")}</a></li><li><a href="/{l}/app#help">{L("Kullanım yardımı", "Help with using the app")}</a></li><li><a href="/{l}/app#privacy">{L("Gizlilik politikası", "Privacy policy")}</a></li></ul></section>
                <section id="delete-account"><h2>{L("Hesabını silme", "Deleting your account")}</h2>
                <p>{L($"{brand} uygulaması telefonunda yüklü olmasa da hesabını bu siteden silebilirsin.", $"You can delete your {brand} account on this site even if the app is not installed on your phone.")}</p>
                <ol><li>{L($"Mobil uygulamada veya <a href=\"/{l}/app#profile\">web'de</a> {brand} hesabına giriş yap.", $"Sign in to your {brand} account in the mobile app or <a href=\"/{l}/app#profile\">on the web</a>.")}</li><li>{L("Ayarlarım ekranını aç ve en alttaki Hesabımı Sil düğmesine dokun.", "Open Settings and choose Delete My Account at the end of the screen.")}</li><li>{L("Ekranda istenen onay metnini yaz ve silmeyi onayla.", "Type the confirmation text shown on the screen and confirm.")}</li></ol>
                <p>{L("Koleksiyonun, listelerin, fotoğrafların, taramaların ve Hot Point'lerin hemen ve kalıcı olarak silinir. Denetim kayıtları kimliğin kaldırılarak saklanır. Kısıtlı bir hesap silinirse yalnız giriş kimliği saklanır. Yedekler hemen temizlenmez.", "Your collection, lists, photos, scans and Hot Points are deleted immediately and permanently. Audit records are kept with your identity removed. If a restricted account is deleted, only the sign-in ID is kept. Backups are not cleared immediately.")}</p>{(mail == "" ? "" : $"<p>{L("Hesabına giremiyorsan silme isteğini e-posta ile gönder:", "If you cannot sign in, send your deletion request by email:")} <a href=\"mailto:{mail}\">{mail}</a></p>")}</section>
                """ };
        return Results.Content(Layout(page, site, await settings.Seo(ct), "", false), "text/html; charset=utf-8");
    }
    public static async Task<IResult> NotFound(HttpContext c, string lang, SettingsService settings, CancellationToken ct)
    {
        var tr = lang != "en"; var site = await settings.Site(ct); var seo = await settings.Seo(ct); c.Response.Headers.CacheControl = "no-store"; c.Response.StatusCode = 404;
        var links = seo.Pages ? $"<a href=\"/{lang}/find\">{(tr ? "Araç ara" : "Search cars")}</a>" : "";
        var page = new PublicPage { Kind = "missing", Lang = lang, Path = $"/{lang}/", Heading = tr ? "Bu sayfa bulunamadı" : "This page was not found", Thin = true, Title = (tr ? "Sayfa bulunamadı | " : "Page not found | ") + site.Brand, Languages = [],
            Body = $"<p class=\"lead\">{(tr ? "Adres yanlış yazılmış veya sayfa kaldırılmış olabilir." : "The address may be mistyped, or the page may have been removed.")}</p><p class=\"actions\"><a class=\"button\" href=\"/{lang}/app\">{(tr ? "Ana sayfaya dön" : "Go to the home page")}</a>{links}</p>" };
        return Results.Content(Layout(page, site, seo, "", false), "text/html; charset=utf-8", statusCode: 404);
    }

    static readonly Lazy<string> Version = new(() => { var f = Path.Combine(AppContext.BaseDirectory, "wwwroot", "public.css"); return File.Exists(f) ? Convert.ToHexStringLower(SHA256.HashData(File.ReadAllBytes(f)))[..8] : "1"; });
    static string Layout(PublicPage p, SiteSettings site, SeoSettings seo, string origin, bool listed)
    {
        static string E(string? s) => PublicSite.E(s); var tr = p.Lang != "en"; string L(string a, string b) => tr ? a : b; var missing = p.Kind == "missing"; var brand = E(site.Brand);
        var url = origin + (p.Canonical ?? p.Path); var image = $"{origin}/og.png?p={Uri.EscapeDataString(p.Path.Split('?')[0])}"; var h = new StringBuilder();
        h.Append($"<!doctype html><html lang=\"{p.Lang}\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><title>{E(p.Title)}</title>");
        if (p.Description != "") h.Append($"<meta name=\"description\" content=\"{E(p.Description)}\">");
        if (!listed) h.Append("<meta name=\"robots\" content=\"noindex\">");
        if (!missing && !p.Private)
        {
            h.Append($"<link rel=\"canonical\" href=\"{E(url)}\">");
            if (p.Canonical is null && p.Languages.Count > 1) { foreach (var (lang, path) in p.Languages) h.Append($"<link rel=\"alternate\" hreflang=\"{lang}\" href=\"{E(origin + path)}\">"); h.Append($"<link rel=\"alternate\" hreflang=\"x-default\" href=\"{E(origin + p.Languages["en"])}\">"); }
            h.Append($"<meta property=\"og:type\" content=\"{(p.Kind == "guide" ? "article" : "website")}\"><meta property=\"og:site_name\" content=\"{brand}\"><meta property=\"og:locale\" content=\"{L("tr_TR", "en_US")}\"><meta property=\"og:title\" content=\"{E(p.Title)}\"><meta property=\"og:description\" content=\"{E(p.Description)}\"><meta property=\"og:url\" content=\"{E(url)}\"><meta property=\"og:image\" content=\"{E(image)}\"><meta property=\"og:image:width\" content=\"1200\"><meta property=\"og:image:height\" content=\"630\"><meta name=\"twitter:card\" content=\"summary_large_image\">");
        }
        if (seo.Verification != "") h.Append($"<meta name=\"google-site-verification\" content=\"{E(seo.Verification)}\">");
        h.Append($"<meta name=\"theme-color\" content=\"#1C1F24\"><link rel=\"icon\" type=\"image/svg+xml\" href=\"/favicon.svg\"><link rel=\"apple-touch-icon\" href=\"/apple-touch-icon.png\"><link rel=\"manifest\" href=\"/manifest.webmanifest\"><link rel=\"stylesheet\" href=\"/public.css?v={Version.Value}\"><script type=\"module\" src=\"/public.js\"></script>");
        if (!missing && Data(p, site, origin) is { } data) h.Append("<script type=\"application/ld+json\">").Append(data).Append("</script>");
        h.Append($"</head><body><a class=\"skip\" href=\"#main\">{L("İçeriğe geç", "Skip to content")}</a><header><a class=\"brand\" href=\"/{p.Lang}/\">{brand}</a>");
        if (seo.Pages) h.Append($"<nav aria-label=\"{L("Ana menü", "Main menu")}\"><a href=\"/{p.Lang}/cars\">{L("Araçlar", "Cars")}</a><a href=\"/{p.Lang}/years\">{L("Yıllar", "Years")}</a><a href=\"/{p.Lang}/treasure-hunt\">Treasure Hunt</a><a href=\"/{p.Lang}/guides\">{L("Rehberler", "Guides")}</a><a href=\"/{p.Lang}/find\">{L("Ara", "Search")}</a></nav>");
        var other = tr ? "en" : "tr"; h.Append($"<div class=\"side\">{(missing || !p.Languages.TryGetValue(other, out var twin) ? "" : $"<a lang=\"{other}\" hreflang=\"{other}\" href=\"{E(twin)}\">{(tr ? "English" : "Türkçe")}</a>")}<a class=\"button\" href=\"/{p.Lang}/app\">{L("Uygulamayı aç", "Open the app")}</a></div></header><main id=\"main\">");
        if (p.Crumbs.Count > 1) h.Append($"<nav class=\"crumbs\" aria-label=\"{L("Konum", "Breadcrumb")}\"><ol>{string.Concat(p.Crumbs.Select((x, i) => i == p.Crumbs.Count - 1 ? $"<li aria-current=\"page\">{E(x.Name)}</li>" : $"<li><a href=\"{E(x.Path)}\">{E(x.Name)}</a></li>"))}</ol></nav>");
        h.Append($"<h1>{E(p.Heading)}</h1>").Append(p.Body.Replace("{origin}", E(origin)));
        // Independence from the maker of the cars is said on every page.
        h.Append($"</main><footer><p>{L($"{brand} bağımsız bir koleksiyon uygulamasıdır. Mattel ile bağlantısı yoktur ve onun tarafından desteklenmez. Hot Wheels, Mattel'in tescilli markasıdır.", $"{brand} is an independent collecting app. It is not affiliated with or endorsed by Mattel. Hot Wheels is a registered trademark of Mattel.")}</p><nav aria-label=\"{L("Alt menü", "Footer")}\">{(seo.Pages ? $"<a href=\"/{p.Lang}/brands\">{L("Markalar", "Brands")}</a><a href=\"/{p.Lang}/series\">{L("Seriler", "Series")}</a><a href=\"/{p.Lang}/super-treasure-hunt\">Super Treasure Hunt</a><a href=\"/{p.Lang}/features/photo-recognition\">{L("Fotoğraftan bulma", "Photo recognition")}</a><a href=\"/{p.Lang}/features/collection-tracker\">{L("Koleksiyon takibi", "Collection tracker")}</a>" : "")}<a href=\"/support?lang={p.Lang}\">{L("Destek", "Support")}</a><a href=\"/{p.Lang}/app#privacy\">{L("Gizlilik", "Privacy")}</a><a href=\"/{p.Lang}/app#cookies\">{L("Çerezler", "Cookies")}</a></nav></footer></body></html>");
        return h.ToString();
    }
    static string? Data(PublicPage p, SiteSettings site, string origin)
    {
        var graph = p.Data.Select(d => (JsonNode)d.DeepClone()).ToList();
        if (p.Crumbs.Count > 1) graph.Add(new JsonObject { ["@type"] = "BreadcrumbList", ["itemListElement"] = new JsonArray(p.Crumbs.Select((x, i) => (JsonNode)new JsonObject { ["@type"] = "ListItem", ["position"] = i + 1, ["name"] = x.Name, ["item"] = origin + x.Path }).ToArray()) });
        if (graph.Count == 0) return null;
        void Fill(JsonNode? n)
        {
            if (n is JsonArray a) foreach (var x in a) Fill(x);
            else if (n is JsonObject o) foreach (var (key, value) in o.ToArray())
                if (value is JsonValue v && v.TryGetValue(out string? s)) o[key] = s.Replace("{origin}", origin).Replace("{brand}", site.Brand).Replace("{description}", p.Description); else Fill(value);
        }
        var root = new JsonObject { ["@context"] = "https://schema.org", ["@graph"] = new JsonArray([.. graph]) }; Fill(root["@graph"]);
        // The default encoder escapes "<", so a name can never close the script element.
        return root.ToJsonString();
    }

    static async Task<IResult> Sitemap(string? name, HttpContext c, PublicSite s, SettingsService x, Deployment d, CancellationToken ct)
    {
        static string E(string value)=>System.Net.WebUtility.HtmlEncode(value);
        var site = await x.Site(ct); if (!SeoPolicy.Open(await x.Seo(ct), site, d.Stage, c.Request.Host.Host)) return Results.NotFound();
        var map = await s.Map(ct); var origin = "https://" + site.Domain; var xml = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>");
        if (name is null)
        {
            xml.Append("<sitemapindex xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">");
            foreach(var part in map.Keys)
                xml.Append($"<sitemap><loc>{E(origin)}/sitemaps/{E(part)}.xml</loc></sitemap>");
            xml.Append("</sitemapindex>");
        }
        else
        {
            // PublicSite already splits each sitemap by language and keeps existing addresses stable.
            if(!map.TryGetValue(name,out var items))return Results.NotFound();
            var paths=map.Values.SelectMany(v=>v).Select(x=>x.Path).ToHashSet(StringComparer.Ordinal);
            xml.Append("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\" xmlns:xhtml=\"http://www.w3.org/1999/xhtml\">");
            foreach(var (path,updated) in items)
            {
                xml.Append("<url><loc>").Append(E(origin+path)).Append("</loc>");
                if(updated is {} at)xml.Append("<lastmod>").Append(at.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture)).Append("</lastmod>");
                if(path.StartsWith("/tr/")||path.StartsWith("/en/")) {
                    var tr="/tr"+path[3..];var en="/en"+path[3..];
                    if(paths.Contains(tr)&&paths.Contains(en))
                        xml.Append($"<xhtml:link rel=\"alternate\" hreflang=\"tr\" href=\"{E(origin+tr)}\"/><xhtml:link rel=\"alternate\" hreflang=\"en\" href=\"{E(origin+en)}\"/><xhtml:link rel=\"alternate\" hreflang=\"x-default\" href=\"{E(origin+en)}\"/>");
                }
                xml.Append("</url>");
            }
            xml.Append("</urlset>");
        }
        c.Response.Headers.CacheControl = "public, max-age=3600"; return Results.Content(xml.ToString(), "application/xml; charset=utf-8");
    }

    /// <summary>The one kind of page another site may show in a frame. It holds no session, no form and no script.</summary>
    static async Task<IResult> Embed(string kind, string id, string? lang, HttpContext c, PublicSite site, PublicCatalog catalog, SettingsService settings, CancellationToken ct)
    {
        var seo = await settings.Seo(ct); if (!seo.Pages || !seo.Widgets) return Results.NotFound(); var tr = lang != "en"; var l = tr ? "tr" : "en"; var k = await catalog.Get(ct); static string E(string? s) => PublicSite.E(s);
        string title, text, path;
        if (kind == "car" && k.ByCode.TryGetValue(id, out var v)) { title = "Hot Wheels " + v.Title; text = string.Join(" · ", new[] { v.Year?.ToString(CultureInfo.InvariantCulture), v.Series, v.Color, v.Sku, v.Rarity }.Where(x => !string.IsNullOrEmpty(x))); path = $"/{l}{v.Path}"; c.Response.Headers.CacheControl = "public, max-age=3600"; }
        else if (kind == "collector" && await site.Shared(id, k, ct) is { } s) { title = s.Name; text = tr ? $"{s.Items.Length} farklı Hot Wheels aracı" : $"{s.Items.Length} different Hot Wheels cars"; path = $"/{l}/collectors/{s.Username}"; c.Response.Headers.CacheControl = "no-store"; }
        else return Results.NotFound();
        c.Response.Headers.Remove("X-Frame-Options"); c.Response.Headers.ContentSecurityPolicy = "default-src 'none'; style-src 'self'; img-src 'self'; frame-ancestors *; base-uri 'none'; form-action 'none'";
        var brand = E((await settings.Site(ct)).Brand); var href = E(SeoPolicy.Origin(await settings.Site(ct), c.Request) + path);
        return Results.Content($"<!doctype html><html lang=\"{l}\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex\"><title>{E(title)}</title><link rel=\"stylesheet\" href=\"/public.css?v={Version.Value}\"></head><body class=\"widget\"><article><h1>{E(title)}</h1><p>{E(text)}</p><p><a href=\"{href}\" rel=\"nofollow noopener\" target=\"_blank\">{(tr ? $"{brand} üzerinde gör" : $"View on {brand}")}</a></p></article></body></html>", "text/html; charset=utf-8");
    }
}

/// <summary>Pictures made on the server: the share card of a page and smaller copies of a member's catalogue photo.</summary>
public sealed class PublicImages(Database database)
{
    const int Kept = 200;
    readonly ConcurrentDictionary<string, byte[]> cards = new(); readonly SemaphoreSlim busy = new(2, 2);
    static readonly SKTypeface Font = SKTypeface.FromStream(typeof(PublicImages).Assembly.GetManifestResourceStream("HotCollect.Font.ttf")!);

    public byte[] Card(string brand, string title, string text)
    {
        var key = brand + "\n" + title + "\n" + text; if (cards.TryGetValue(key, out var done)) return done;
        using var surface = SKSurface.Create(new SKImageInfo(1200, 630)); var c = surface.Canvas; c.Clear(new SKColor(0x1C, 0x1F, 0x24)); using var paint = new SKPaint { IsAntialias = true, Color = new SKColor(0xF9, 0x73, 0x16) }; c.DrawRect(0, 0, 1200, 14, paint);
        using (var f = new SKFont(Font, 40)) c.DrawText(brand, 80, 110, SKTextAlign.Left, f, paint);
        var y = Draw(c, title, 72, 80, 220, 1040, 3, new SKColor(0xF7, 0xF6, 0xF2)); Draw(c, text, 34, 80, y + 24, 1040, 3, new SKColor(0xC3, 0xC6, 0xCE));
        using var image = surface.Snapshot(); using var data = image.Encode(SKEncodedImageFormat.Png, 90); var bytes = data.ToArray(); if (cards.Count >= Kept) cards.Clear(); cards[key] = bytes; return bytes;
    }
    static float Draw(SKCanvas c, string text, float size, float x, float y, float width, int lines, SKColor color)
    {
        using var f = new SKFont(Font, size); using var paint = new SKPaint { IsAntialias = true, Color = color }; var line = ""; var used = 0;
        foreach (var word in text.Split(' ', StringSplitOptions.RemoveEmptyEntries).Append("\0"))
        {
            var next = line == "" ? word : line + " " + word;
            if (word != "\0" && f.MeasureText(next) <= width) { line = next; continue; }
            if (line != "") { used++; c.DrawText(used == lines && word != "\0" ? line.TrimEnd('.', ',', ':') + "…" : line, x, y, SKTextAlign.Left, f, paint); y += size * 1.25f; }
            if (used == lines) break; line = word;
        }
        return y;
    }
    public async Task<byte[]?> Photo(Guid variant, int width, CancellationToken ct)
    {
        await using var db = await database.Open(ct); var rows = await Database.Query(db, $"SELECT p.bytes FROM hotcollect.photos p WHERE p.variant_id=@v AND {PublicSite.PhotoRule} LIMIT 1", ct, ("v", variant)); if (rows.Count == 0) return null;
        await busy.WaitAsync(ct);
        try
        {
            using var source = SKBitmap.Decode((byte[])rows[0]["bytes"]!); if (source is null) return null; var w = Math.Min(width, source.Width); var h = Math.Max(1, source.Height * w / source.Width);
            using var small = source.Resize(new SKImageInfo(w, h), new SKSamplingOptions(SKCubicResampler.Mitchell)); using var image = SKImage.FromBitmap(small); using var data = image.Encode(SKEncodedImageFormat.Webp, 80); return data.ToArray();
        }
        finally { busy.Release(); }
    }
}
