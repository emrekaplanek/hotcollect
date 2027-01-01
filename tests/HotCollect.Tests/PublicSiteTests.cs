using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
using Match = System.Text.RegularExpressions.Match;

/// <summary>In one collection with the tests that change the shared settings, so that they never run at the same moment.</summary>
[Collection("settings")] public sealed class PublicSiteTests
{
    static HttpClient Guest(WebApplicationFactory<Program> f) => f.CreateClient(new() { AllowAutoRedirect = false });
    static async Task<string> Page(HttpClient c, string path) { var r = await c.GetAsync(path); var html = await r.Content.ReadAsStringAsync(); Assert.True(r.StatusCode == HttpStatusCode.OK, $"{path}: {(int)r.StatusCode}"); return html; }
    static async Task<string> FirstVariant(HttpClient c) => Regex.Match(await Page(c, "/tr/find?q=CFH97"), "/tr/cars/[^\"/]+/[^\"]+").Value;
    static string Canonical(string html) => Regex.Match(html, "<link rel=\"canonical\" href=\"([^\"]+)\"").Groups[1].Value;

    [Theory]
    [InlineData("'68 COPO Camaro", "68-copo-camaro")] [InlineData("Nissan Skyline GT-R (R34)", "nissan-skyline-gt-r-r34")] [InlineData("Škoda Çığ Citroën", "skoda-cig-citroen")] [InlineData("  ", "")] [InlineData("日産", "")]
    public void AddressNamesAreStable(string name, string slug) => Assert.Equal(slug, Slugs.Of(name));

    [Fact] public void GuideTextCannotCarryMarkup()
    {
        var html = PublicSite.Markup("## Başlık <script>\n- **bir**\n- [liste](/tr/years/2026)\n\n[kötü](javascript:alert(1)) [dış](https://example.test) <img src=x onerror=alert(1)>");
        Assert.Contains("<h2>Başlık &lt;script&gt;</h2><ul><li><strong>bir</strong></li><li><a href=\"/tr/years/2026\">liste</a></li></ul>", html);
        Assert.DoesNotContain("<script", html); Assert.DoesNotContain("<img", html); Assert.DoesNotContain("href=\"javascript", html); Assert.DoesNotContain("href=\"https", html);
    }

    [Fact] public void EveryMissingConditionKeepsSearchEnginesOut()
    {
        var site = new SiteSettings { Domain = "ornek.test" }; var on = new SeoSettings { Indexing = true };
        Assert.True(SeoPolicy.Open(on, site, "production", "ornek.test"));
        Assert.False(SeoPolicy.Open(new(), site, "production", "ornek.test")); Assert.False(SeoPolicy.Open(on, new(), "production", "ornek.test"));
        foreach (var stage in new[] { "test", "development", "unknown", "" }) Assert.False(SeoPolicy.Open(on, site, stage, "ornek.test"));
        foreach (var host in new[] { "www.ornek.test", "ornek.test.kotu.test", "kotuornek.test", "localhost", "", null }) Assert.False(SeoPolicy.Open(on, site, "production", host));
        foreach (var host in Deployment.TemporaryHosts) Assert.False(SeoPolicy.Open(on, new SiteSettings { Domain = host }, "production", host));
    }

    [PostgresFact] public async Task PagesReadWithoutSignInOrScriptInBothLanguages()
    {
        using var f = new MvpFactory(); using var c = Guest(f); var variant = await FirstVariant(c); var car = variant[..variant.LastIndexOf('/')]; var year = Regex.Match(await Page(c, "/tr/years"), "/tr/years/\\d{4}").Value;
        foreach (var path in new[] { "/tr/", "/tr/cars", "/tr/cars?page=2", car, variant, "/tr/years", year, "/tr/brands", "/tr/series", "/tr/treasure-hunt", "/tr/super-treasure-hunt", "/tr/guides", "/tr/collections", "/tr/features/photo-recognition", "/tr/features/collection-tracker", "/tr/find" })
            foreach (var address in new[] { path, "/en" + path[3..] })
            {
                var r = await c.GetAsync(address); var html = await r.Content.ReadAsStringAsync(); Assert.True(r.StatusCode == HttpStatusCode.OK, address); Assert.Equal("noindex", r.Headers.GetValues("X-Robots-Tag").Single());
                Assert.Contains($"<html lang=\"{address[1..3]}\">", html); Assert.Single(Regex.Matches(html, "<h1>")); Assert.Single(Regex.Matches(html, "<title>[^<]+</title>")); Assert.Matches("<meta name=\"description\" content=\"[^\"]{20,}\"", html); Assert.Contains("Mattel", html);
                // The data source's pictures never reach a page that needs no sign-in, and neither does an unfilled field.
                Assert.DoesNotContain("findmyhw", html, StringComparison.OrdinalIgnoreCase); Assert.DoesNotContain("<img", html); Assert.DoesNotContain("{", Regex.Match(html, "<title>[^<]+</title>").Value); Assert.DoesNotContain("{origin}", html);
                foreach (Match m in Regex.Matches(html, "<script type=\"application/ld\\+json\">(.*?)</script>")) { var data = JsonNode.Parse(m.Groups[1].Value)!; Assert.DoesNotContain("\"Product\"", data.ToJsonString()); Assert.DoesNotContain("Offer", data.ToJsonString()); }
                foreach (Match m in Regex.Matches(html, "hreflang=\"(tr|en)\" href=\"http://localhost(/[^\"]+)\"")) Assert.Equal(address, m.Groups[1].Value == address[1..3] ? WebUtility.HtmlDecode(m.Groups[2].Value) : address);
            }
        // Every page the menu and the home page offer works.
        foreach (Match m in Regex.Matches(await Page(c, "/tr/"), "href=\"(/(?:tr|en)/[^\"]*)\"")) Assert.Equal(HttpStatusCode.OK, (await c.GetAsync(m.Groups[1].Value)).StatusCode);
    }

    [PostgresFact] public async Task SupportPageNeedsNoSignInAndExplainsAccountDeletion()
    {
        using var f = new MvpFactory(); using var c = Guest(f); var email = (await f.Services.GetRequiredService<SettingsService>().Site(default)).Email;
        foreach (var (lang, heading, steps) in new[] { ("tr", "Hesabını silme", "Hesabımı Sil"), ("en", "Deleting your account", "Delete My Account") })
        {
            var r = await c.GetAsync("/support?lang=" + lang); var html = WebUtility.HtmlDecode(await r.Content.ReadAsStringAsync()); Assert.Equal(HttpStatusCode.OK, r.StatusCode); Assert.Equal("noindex", r.Headers.GetValues("X-Robots-Tag").Single());
            Assert.Contains($"<html lang=\"{lang}\">", html); Assert.Single(Regex.Matches(html, "<h1>")); Assert.Contains(heading, html); Assert.Contains(steps, html); Assert.Contains("id=\"delete-account\"", html); Assert.Contains("href=\"#delete-account\"", html); Assert.Contains($"href=\"/{lang}/app#profile\"", html); Assert.Contains("Mattel", html);
            Assert.Contains(lang == "tr" ? "yüklü olmasa da hesabını bu siteden silebilirsin" : "even if the app is not installed", html);
            if (email != "") Assert.Contains("href=\"mailto:" + email + "\"", html); else Assert.DoesNotContain("mailto:", html);
        }
        using var english = new HttpRequestMessage(HttpMethod.Get, "/support"); english.Headers.AcceptLanguage.ParseAdd("en-US"); Assert.Contains("<html lang=\"en\">", await (await c.SendAsync(english)).Content.ReadAsStringAsync());
        Assert.Contains("href=\"/support?lang=tr\"", await Page(c, "/tr/"));
    }

    [PostgresFact] public async Task PrivacyPageNamesTheOperatorFromTheSettings()
    {
        using var f = new MvpFactory(); using var c = Guest(f); var site = await f.Services.GetRequiredService<SettingsService>().Site(default);
        var r = await c.GetAsync("/privacy.html"); var html = WebUtility.HtmlDecode(await r.Content.ReadAsStringAsync()); Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.DoesNotContain("{{", html); Assert.DoesNotContain("Taslak", html); Assert.DoesNotContain("Draft", html); Assert.Contains("id=\"english\"", html); Assert.Contains("ML Kit", html);
        if (site.Company != "") Assert.Contains($"Hizmeti {site.Company} işletir", html); else { Assert.Contains("[İşletmeci adı henüz girilmedi]", html); Assert.Contains("[Operator name not entered yet]", html); }
        if (site.Email != "") Assert.Equal(2, Regex.Matches(html, "mailto:" + Regex.Escape(site.Email)).Count); else Assert.DoesNotContain("mailto:", html);
    }

    [PostgresFact] public async Task WrongAddressesRedirectOrDoNotExist()
    {
        using var f = new MvpFactory(); using var c = Guest(f); var variant = await FirstVariant(c); var code = variant[(variant.LastIndexOf('-') + 1)..];
        foreach (var (from, to) in new[] { ("/tr", "/tr/"), ("/tr/cars/", "/tr/cars"), ($"/tr/cars/v/v-{code}", variant), ($"/tr/cars/eski-ad/eski-{code}", variant) })
        { var r = await c.GetAsync(from); Assert.Equal(HttpStatusCode.MovedPermanently, r.StatusCode); Assert.Equal(to, r.Headers.Location!.OriginalString); }
        foreach (var path in new[] { "/yok", "/yok/alt", "/tr/yok", "/tr/cars/yok-boyle-bir-arac", "/tr/cars/v/v-0000000000", "/tr/years/1901", "/tr/years/abc", "/tr/cars?page=0", "/tr/cars?page=99999", "/tr/years?page=2", "/tr/guides/yok", "/tr/collectors/yok", "/embed/car/yok", "/u/yok-boyle-biri", "/sitemap.xml", "/img/" + code + "/x-640.webp" })
        { var r = await c.GetAsync(path); Assert.True(r.StatusCode == HttpStatusCode.NotFound, path); }
        Assert.Contains("Bu sayfa bulunamadı", await (await c.GetAsync("/yok")).Content.ReadAsStringAsync()); Assert.Contains("This page was not found", await (await c.GetAsync("/en/yok")).Content.ReadAsStringAsync());
        Assert.StartsWith("application/", (await c.GetAsync("/api/v1/yok")).Content.Headers.ContentType?.MediaType ?? "application/none");
        // A search text is shown as text.
        Assert.DoesNotContain("<script>alert", await Page(c, "/tr/find?q=%3Cscript%3Ealert(1)%3C/script%3E"));
        // This assertion covers the Turkish download text; the default application language is now English.
        using var downloadRequest=new HttpRequestMessage(HttpMethod.Get,"/indir");downloadRequest.Headers.AcceptLanguage.ParseAdd("tr-TR");
        var download = await c.SendAsync(downloadRequest); var install = await download.Content.ReadAsStringAsync(); Assert.Equal(HttpStatusCode.OK, download.StatusCode);
        Assert.Contains("href=\"https://hotcollect.app/downloads/hotcollect.apk\"", install); Assert.Contains("Ana Ekrana Ekle", install); Assert.True(download.Headers.Contains("X-Robots-Tag")); Assert.Contains("<meta name=\"robots\" content=\"noindex\">", install); Assert.DoesNotContain("canonical", install);
        var robots = await c.GetStringAsync("/robots.txt"); Assert.Contains("Allow: /", robots); Assert.DoesNotContain("Sitemap", robots); Assert.DoesNotContain("Disallow", robots);
        var card = await c.GetAsync("/og.png?p=" + variant); Assert.Equal("image/png", card.Content.Headers.ContentType!.MediaType); Assert.Equal(HttpStatusCode.NotFound, (await c.GetAsync("/og.png?p=https://example.test/")).StatusCode);
        var widget = await c.GetAsync("/embed/car/" + code); Assert.Equal(HttpStatusCode.OK, widget.StatusCode); Assert.Contains("frame-ancestors *", widget.Headers.GetValues("Content-Security-Policy").Single()); Assert.False(widget.Headers.Contains("X-Frame-Options")); Assert.Contains("rel=\"nofollow", await widget.Content.ReadAsStringAsync());
        Assert.True((await c.GetAsync("/tr/")).Headers.Contains("X-Frame-Options"));
    }

    [PostgresFact] public async Task ACollectionIsPublicOnlyWhileItsOwnerWantsIt()
    {
        using var f = new MvpFactory(); using var owner = f.Client(); using var c = Guest(f); var code = Regex.Match(await FirstVariant(c), "[^-]+$").Value;
        var v = (Guid)(await owner.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97"))!["items"]![0]!["variant_id"]!;
        (await owner.PostAsJsonAsync("/api/v1/collection", new CollectionInput(v, new(Notes: "gizli not", PurchasePrice: 4242)))).EnsureSuccessStatusCode();
        async Task<JsonObject> Mine() => (await owner.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!;
        var name = "kol" + Guid.NewGuid().ToString("N")[..10];
        async Task Save(bool open, bool? share = null, bool? search = null)
        { var m = await Mine(); var r = await owner.PutAsJsonAsync("/api/v1/community/mine", new { username = name, slug = name, displayName = "Deneme Koleksiyoncu", name = "Garajım", bio = "", tags = "", @public = open, featured = Array.Empty<Guid>(), version = (int?)m["version"] ?? 0, shareCollection = share, searchVisible = search }); Assert.True(r.IsSuccessStatusCode, await r.Content.ReadAsStringAsync()); }
        var page = "/tr/collectors/" + name; async Task<HttpStatusCode> Status(string path) => (await c.GetAsync(path)).StatusCode;
        await Save(true); Assert.Equal(HttpStatusCode.NotFound, await Status(page)); Assert.Equal(HttpStatusCode.NotFound, await Status("/embed/collector/" + name)); Assert.Equal(HttpStatusCode.OK, await Status("/u/" + name));
        await Save(true, share: true); var response = await c.GetAsync(page); var html = await response.Content.ReadAsStringAsync();
        Assert.Equal(HttpStatusCode.OK, response.StatusCode); Assert.True(response.Headers.CacheControl!.NoStore); Assert.Contains("Deneme Koleksiyoncu", html); Assert.Contains("CFH97", html); Assert.Contains("noindex", html);
        Assert.DoesNotContain("gizli not", html); Assert.DoesNotContain("4242", html); Assert.DoesNotContain(f.UserId, html); Assert.DoesNotContain("ld+json", html); Assert.Equal(HttpStatusCode.OK, await Status("/embed/collector/" + name)); Assert.Equal(HttpStatusCode.NotFound, await Status("/og.png?p=" + page));
        // An older app that does not know the switch leaves it as it is.
        await Save(true); Assert.True((bool)(await Mine())["share_collection"]!); Assert.False((bool)(await Mine())["search_visible"]!); Assert.Equal(HttpStatusCode.OK, await Status(page));
        await Save(false); Assert.Equal(HttpStatusCode.NotFound, await Status(page)); await Save(true, share: false); Assert.Equal(HttpStatusCode.NotFound, await Status(page));
    }

    /// <summary>Called by the test that owns the shared settings, on a production-like server whose permanent address is <paramref name="site"/>.</summary>
    internal static async Task Settings(MvpFactory root, HttpClient guest, string site, string temporary, Func<string, string, Task<HttpResponseMessage>> get, Func<object, int, Task<HttpStatusCode>> save, HttpClient admin, HttpClient member)
    {
        async Task<bool> Listed(string path, string? host = null) { var r = await get(path, host ?? site); var html = await r.Content.ReadAsStringAsync(); var header = r.Headers.Contains("X-Robots-Tag"); Assert.True(r.StatusCode == HttpStatusCode.OK, path); Assert.Equal(header, html.Contains("<meta name=\"robots\" content=\"noindex\">")); return !header; }
        async Task<string[]> Map() { var index = XDocument.Parse(await (await get("/sitemap.xml", site)).Content.ReadAsStringAsync()); var all = new List<string>(); foreach (var part in index.Descendants().Where(x => x.Name.LocalName == "loc")) all.AddRange(XDocument.Parse(await (await get(new Uri(part.Value).AbsolutePath, site)).Content.ReadAsStringAsync()).Descendants().Where(x => x.Name.LocalName == "loc").Select(x => x.Value)); return [.. all]; }
        // Indexing is on, the right to the catalogue data is not settled: only the site's own texts are offered.
        Assert.True(await Listed("/tr/")); Assert.False(await Listed("/tr/", temporary)); Assert.False(await Listed("/tr/cars")); Assert.False(await Listed("/tr/find")); Assert.True(await Listed("/en/features/photo-recognition"));
        var before = await Map(); Assert.NotEmpty(before); Assert.All(before, x => { Assert.StartsWith("https://" + site + "/", x); Assert.DoesNotContain("/cars", x); Assert.DoesNotContain("/years", x); }); Assert.False(await Listed("/indir")); Assert.DoesNotContain(before, x => x.EndsWith("/indir")); Assert.Contains("Sitemap: https://" + site, await (await get("/robots.txt", site)).Content.ReadAsStringAsync()); Assert.DoesNotContain("Sitemap", await (await get("/robots.txt", temporary)).Content.ReadAsStringAsync());
        Assert.Equal("https://" + site + "/tr/years", Canonical(await (await get("/tr/years", temporary)).Content.ReadAsStringAsync()));

        // Only an administrator with the right permission; wrong values are refused.
        foreach (var path in new[] { "", "/report", "/preview?path=/tr/", "/documents" }) { Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/v1/admin/seo" + path)).StatusCode); Assert.Equal(HttpStatusCode.Unauthorized, (await guest.GetAsync("/api/v1/admin/seo" + path)).StatusCode); }
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PutAsJsonAsync("/api/v1/admin/seo", new { value = new { indexing = true }, version = 1 })).StatusCode);
        foreach (var bad in new object[] { new { verification = "\"><script>" }, new { templates = new Dictionary<string, object> { ["year.tr"] = new { title = "{secret}" } } }, new { templates = new Dictionary<string, object> { ["yok.tr"] = new { title = "a" } } }, new { overrides = new[] { new { path = "https://example.test/" } } }, new { aliases = new[] { new { kind = "car", from = "a", to = "b" }, new { kind = "car", from = "b", to = "c" } } } })
            Assert.Equal(HttpStatusCode.BadRequest, await save(bad, 1));

        var cars = (await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/seo/report"))!; Assert.True((int)cars["counts"]!["cars"]! > 0); Assert.DoesNotContain("findmyhw", cars.ToJsonString());
        using var scope = root.Services.CreateScope(); var all = (await scope.ServiceProvider.GetRequiredService<PublicCatalog>().Get(default)).Cars.Keys.Order(StringComparer.Ordinal).Take(2).ToArray();
        var year = Regex.Match(await (await get("/tr/years", site)).Content.ReadAsStringAsync(), "/tr/years/\\d{4}").Value;
        var next = new { indexing = true, vehicles = true, verification = "abcdefghijklmnopqrstuvwxyz0123", templates = new Dictionary<string, object> { ["year.tr"] = new { title = "Yıl {year} deneme" } }, overrides = new object[] { new { path = "/tr/brands", title = "Kendi <b>başlığım</b>" }, new { path = "/tr/series", closed = true } }, aliases = new[] { new { kind = "car", from = all[0], to = all[1] } } };
        Assert.Equal(HttpStatusCode.NoContent, await save(next, 1)); Assert.Equal(HttpStatusCode.Conflict, await save(next, 1));
        Assert.True(await Listed("/tr/cars")); Assert.True(await Listed(year)); Assert.False(await Listed("/tr/series")); Assert.True(await Listed("/en/series")); Assert.False(await Listed("/tr/find?q=a")); Assert.False(await Listed("/tr/cars", temporary));
        var yearly = await (await get(year, site)).Content.ReadAsStringAsync(); Assert.Contains($"<title>Yıl {year[^4..]} deneme", yearly); Assert.Contains("google-site-verification\" content=\"abcdefghijklmnopqrstuvwxyz0123\"", yearly); Assert.Equal("https://" + site + year, Canonical(yearly));
        Assert.Contains("Kendi &lt;b&gt;başlığım&lt;/b&gt;", await (await get("/tr/brands", site)).Content.ReadAsStringAsync());
        var moved = await get("/tr/cars/" + all[0], site); Assert.Equal(HttpStatusCode.MovedPermanently, moved.StatusCode); Assert.Equal("/tr/cars/" + all[1], moved.Headers.Location!.OriginalString);
        // Everything in the site map can be opened, may be listed and names itself as the original.
        var map = await Map(); Assert.Equal(map.Length, map.Distinct().Count()); Assert.DoesNotContain($"https://{site}/tr/series", map); Assert.DoesNotContain(map, x => x.EndsWith("/cars/" + all[0], StringComparison.Ordinal));
        foreach (var x in map.Where((_, i) => i % Math.Max(1, map.Length / 60) == 0)) { var path = new Uri(x).AbsolutePath; Assert.True(await Listed(path), path); Assert.Equal(x, Canonical(await (await get(path, site)).Content.ReadAsStringAsync())); }

        // A guide appears only after it was published, and only in the languages that are finished.
        var id = Guid.NewGuid(); var slug = "deneme-" + id.ToString("N")[..8]; object Guide(bool on, int version) => new { kind = "guide", content = new { tr = new { slug, title = "Deneme rehberi", description = "Yalnız test için yazıldı.", body = "## Bir\nMetin" } }, cars = Array.Empty<string>(), published = on, version };
        async Task<HttpStatusCode> Put(HttpClient c, bool on, int version) => (await c.PutAsJsonAsync("/api/v1/admin/seo/documents/" + id, Guide(on, version))).StatusCode;
        try
        {
            Assert.Equal(HttpStatusCode.Forbidden, await Put(member, true, 0)); Assert.Equal(HttpStatusCode.NoContent, await Put(admin, false, 0)); Assert.Equal(HttpStatusCode.NotFound, (await get("/tr/guides/" + slug, site)).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict, await Put(admin, true, 0)); Assert.Equal(HttpStatusCode.NoContent, await Put(admin, true, 1)); Assert.True(await Listed("/tr/guides/" + slug)); Assert.Equal(HttpStatusCode.NotFound, (await get("/en/guides/" + slug, site)).StatusCode);
            Assert.DoesNotContain("rel=\"alternate\"", await (await get("/tr/guides/" + slug, site)).Content.ReadAsStringAsync()); Assert.Contains($"https://{site}/tr/guides/{slug}", await Map());
        }
        finally { await using var db = await root.Services.GetRequiredService<Database>().Open(default); await Database.Execute(db, "DELETE FROM hotcollect.public_documents WHERE id=@id", default, ("id", id)); }
        Assert.Equal(HttpStatusCode.NoContent, await save(new { pages = false }, 2)); Assert.Equal(HttpStatusCode.NotFound, (await get("/tr/", site)).StatusCode); Assert.Equal(HttpStatusCode.OK, (await get("/", site)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, await save(new { }, 3));
    }
}
