using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using System.Xml.Linq;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Npgsql;
using Xunit;

public sealed class HardeningTests
{
    sealed class FakeGoogle(string subject) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        {
            Content = request.Method == HttpMethod.Post ? JsonContent.Create(new { access_token = "synthetic-access-token", token_type = "Bearer", expires_in = 3600 })
                : JsonContent.Create(new { id = subject, name = "Synthetic User", email = subject + "@example.test", verified_email = true })
        });
    }
    static HttpClient Browser(GoogleFactory f, string agent)
    {
        var c = f.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") });
        c.DefaultRequestHeaders.Add("X-HotCollect", "1"); c.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", agent); return c;
    }
    static void UseGoogle(GoogleFactory f, string subject) =>
        f.Services.GetRequiredService<IOptionsMonitor<GoogleOptions>>().Get(GoogleDefaults.AuthenticationScheme).Backchannel = new HttpClient(new FakeGoogle(subject));
    static async Task<HttpResponseMessage> Google(HttpClient browser, string start) => await browser.GetAsync("/signin-google?code=c&state=" +
        Uri.EscapeDataString(QueryHelpers.ParseQuery((await browser.GetAsync(start)).Headers.Location!.Query)["state"].ToString()));
    static async Task<string> SignIn(HttpClient browser) =>
        (await Google(browser, "/auth/google")).Headers.GetValues("Set-Cookie").Single(c => c.StartsWith("hotcollect.session=")).Split(';')[0];
    static async Task<string> MobileToken(GoogleFactory f)
    {
        using var browser = Browser(f, "Safari"); var verifier = new string('v', 64);
        var done = await Google(browser, "/auth/mobile?state=synthetic-app-state-0001&code_challenge=" + WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier))));
        using var app = Browser(f, "okhttp/4.12.0");
        var response = await app.PostAsJsonAsync("/auth/mobile/token", new { code = QueryHelpers.ParseQuery(done.Headers.Location!.Query)["code"].ToString(), verifier });
        return (string)(await response.Content.ReadFromJsonAsync<JsonObject>())!["token"]!;
    }
    static async Task<HttpStatusCode> Lists(HttpClient c) => (await c.GetAsync("/api/v1/lists")).StatusCode;
    static async Task<JsonArray> Sessions(HttpClient c) => (await c.GetFromJsonAsync<JsonArray>("/api/v1/sessions"))!;

    const string Mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
    const string Phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1";

    [PostgresFact] public async Task WebAndMobileSessionsAreListedAndEndedRemotely()
    {
        using var f = new GoogleFactory(true); UseGoogle(f, "synthetic-devices-" + Guid.NewGuid());
        using var laptop = Browser(f, Mac); using var phone = Browser(f, Phone);
        await SignIn(laptop); var phoneCookie = await SignIn(phone); var token = await MobileToken(f);
        using var app = Browser(f, "okhttp/4.12.0"); app.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var list = await Sessions(laptop);
        Assert.Equal(3, list.Count);
        Assert.True((bool)list[0]!["current"]!); Assert.Equal("Chrome · macOS", (string?)list[0]!["device"]);
        Assert.Equal(["Android uygulaması", "Safari · iPhone"], list.Skip(1).Select(x => (string)x!["device"]!).Order());
        Assert.DoesNotContain("hash", list.ToJsonString());
        Assert.True((bool)(await Sessions(app)).Single(x => (string?)x!["kind"] == "mobile")!["current"]!);
        // Another account can neither see nor end these sessions.
        UseGoogle(f, "synthetic-devices-" + Guid.NewGuid()); using var stranger = Browser(f, Mac); await SignIn(stranger);
        Assert.Single(await Sessions(stranger));
        var phoneId = (string)list.Single(x => (string?)x!["device"] == "Safari · iPhone")!["id"]!;
        Assert.Equal(HttpStatusCode.NotFound, (await stranger.DeleteAsync("/api/v1/sessions/" + phoneId)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, await Lists(phone));
        // Ending it works at once, even for a copy of the cookie.
        Assert.Equal(HttpStatusCode.NoContent, (await laptop.DeleteAsync("/api/v1/sessions/" + phoneId)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await Lists(phone));
        using var copy = f.CreateClient(new() { HandleCookies = false, BaseAddress = new Uri("https://localhost:3000") }); copy.DefaultRequestHeaders.Add("Cookie", phoneCookie);
        Assert.Equal(HttpStatusCode.Unauthorized, await Lists(copy));
        Assert.Equal(HttpStatusCode.OK, await Lists(app));
        var ended = await laptop.PostAsJsonAsync("/api/v1/sessions/revoke-others", new { });
        Assert.Equal(1, (int)(await ended.Content.ReadFromJsonAsync<JsonObject>())!["ended"]!);
        Assert.Equal(HttpStatusCode.Unauthorized, await Lists(app)); Assert.Equal(HttpStatusCode.OK, await Lists(laptop)); Assert.Equal(HttpStatusCode.OK, await Lists(stranger));
    }

    [PostgresFact] public async Task SignOutAndSigningInAgainEndTheOldCookie()
    {
        using var f = new GoogleFactory(true); var subject = "synthetic-devices-" + Guid.NewGuid(); UseGoogle(f, subject); using var browser = Browser(f, Mac);
        var first = await SignIn(browser); Assert.Equal(HttpStatusCode.OK, await Lists(browser));
        var second = await SignIn(browser); Assert.Single(await Sessions(browser));
        async Task<HttpStatusCode> With(string cookie) { using var c = f.CreateClient(new() { HandleCookies = false, BaseAddress = new Uri("https://localhost:3000") }); c.DefaultRequestHeaders.Add("Cookie", cookie); return await Lists(c); }
        Assert.Equal(HttpStatusCode.Unauthorized, await With(first)); Assert.Equal(HttpStatusCode.OK, await With(second));
        Assert.Equal(HttpStatusCode.NoContent, (await browser.PostAsJsonAsync("/api/v1/logout", new { })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, await With(second));
        // Idle and total limits are enforced on the server too.
        foreach (var change in new[] { "last_used_at=now()-interval '8 days'", "created_at=now()-interval '31 days'" })
        {
            var cookie = await SignIn(browser); Assert.Equal(HttpStatusCode.OK, await With(cookie));
            await using var db = await f.Services.GetRequiredService<Database>().Open(default);
            Assert.Equal(1, await Database.Execute(db, $"UPDATE hotcollect.web_sessions SET {change} WHERE user_id=@u", default, ("u", subject)));
            Assert.Equal(HttpStatusCode.Unauthorized, await With(cookie));
        }
        // A cookie from before server-side sessions has no key and is refused.
        var options = f.Services.GetRequiredService<IOptionsMonitor<CookieAuthenticationOptions>>().Get(CookieAuthenticationDefaults.AuthenticationScheme);
        var ticket = options.TicketDataFormat.Unprotect((await SignIn(browser)).Split('=', 2)[1])!; ticket.Properties.Items.Remove("hotcollect:session");
        Assert.Equal(HttpStatusCode.Unauthorized, await With("hotcollect.session=" + options.TicketDataFormat.Protect(ticket)));
    }

    [Theory]
    [InlineData("", "")]
    [InlineData("HotCollect/1 CFNetwork/3860 Darwin/25.0.0", "iOS uygulaması")]
    [InlineData("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140.0 Safari/537.36 Edg/140.0", "Edge · Windows")]
    [InlineData("<script>alert(1)</script>", "")]
    public void DeviceLabelsUseKnownNamesOnly(string agent, string expected) => Assert.Equal(expected, UserSessions.Device(agent));

    [Fact] public void SessionKeysAreEncryptedOnDiskAndOldKeysKeepWorking()
    {
        var directory = Path.Combine(Path.GetTempPath(), "hc-keys-" + Guid.NewGuid()); const string secret = "synthetic-key-secret-synthetic-key-secret";
        IDataProtector Open(string? value, out WebApplicationHolder holder) { holder = new(directory, value); return holder.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("test"); }
        string Files() => string.Concat(Directory.GetFiles(directory, "keys/*.xml").Select(File.ReadAllText));
        try
        {
            var old = Open(null, out var a).Protect("eski"); a.Dispose();
            var master = XDocument.Parse(Files()).Descendants("masterKey").Single().Value;
            Assert.Equal("eski", Open(secret, out var b).Unprotect(old)); b.Dispose();
            Assert.DoesNotContain(master, Files()); Assert.Contains("encryptedKey", Files());
            // Without the right secret the copied directory is useless.
            var other = Open("another-secret-another-secret-another-secret", out var c); Assert.ThrowsAny<CryptographicException>(() => other.Unprotect(old)); Assert.Equal("yine", other.Unprotect(other.Protect("yine"))); c.Dispose();
            // Keys created after the secret was set are encrypted as well.
            Directory.Delete(directory, true); var fresh = Open(secret, out var d); var text = fresh.Protect("yeni"); d.Dispose();
            Assert.DoesNotContain("<masterKey", Files()); Assert.Equal("yeni", Open(secret, out var e).Unprotect(text)); e.Dispose();
        }
        finally { if (Directory.Exists(directory)) Directory.Delete(directory, true); }
    }
    sealed class WebApplicationHolder : IDisposable
    {
        readonly Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program> factory;
        public WebApplicationHolder(string directory, string? secret) => factory = new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program>().WithWebHostBuilder(b =>
        { b.UseEnvironment("Testing"); b.UseSetting("DataDirectory", directory); if (secret is not null) b.UseSetting("DataProtection:KeySecret", secret); });
        public IServiceProvider Services => factory.Services;
        public void Dispose() => factory.Dispose();
    }

    [PostgresFact] public async Task PhotoSpaceIsLimitedPerAccountAndFreedByDeleting()
    {
        using var f = new MvpFactory(); using var small = f.WithWebHostBuilder(b => b.UseSetting("Photos:UserQuotaMb", "1"));
        HttpClient Client(string user) { var c = small.CreateClient(); c.DefaultRequestHeaders.Add("Test-User", user); c.DefaultRequestHeaders.Add("X-HotCollect", "1"); return c; }
        using var user = Client(f.UserId); using var other = Client("test-quota-" + Guid.NewGuid());
        user.DefaultRequestHeaders.AcceptLanguage.ParseAdd("tr-TR");
        async Task<(Guid Variant, Guid List)> Target(HttpClient c)
        {
            var variant = (Guid)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97"))!["items"]![0]!["variant_id"]!; var list = (Guid)(await c.GetFromJsonAsync<JsonArray>("/api/v1/lists"))![0]!["id"]!;
            (await c.PostAsJsonAsync($"/api/v1/lists/{list}/items", new VariantInput(variant))).EnsureSuccessStatusCode(); return (variant, list);
        }
        var target = await Target(user); Task<HttpResponseMessage> Upload() => user.PostAsJsonAsync("/api/v1/photos", new PhotoInput(target.Variant, MvpTests.Image(), ListId: target.List));
        var first = (Guid)(await (await Upload()).EnsureSuccessStatusCode().Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        Assert.True((long)(await user.GetFromJsonAsync<JsonObject>("/api/v1/photo-storage"))!["used"]! > 0);
        await using (var db = await f.Services.GetRequiredService<Database>().Open(default))
            await Database.Execute(db, "UPDATE hotcollect.photos SET bytes=@b WHERE id=@id", default, ("b", new byte[1024 * 1024 - 10]), ("id", first));
        // Enough room to pass the early check, too little for the photo itself.
        var refused = await Upload(); Assert.Equal(HttpStatusCode.Conflict, refused.StatusCode); Assert.Contains("Fotoğraf alanın doldu (1 MB)", (string)(await refused.Content.ReadFromJsonAsync<JsonObject>())!["error"]!);
        Assert.Equal(1024 * 1024 - 10, (long)(await user.GetFromJsonAsync<JsonObject>("/api/v1/photo-storage"))!["used"]!);
        var others = await Target(other); (await other.PostAsJsonAsync("/api/v1/photos", new PhotoInput(others.Variant, MvpTests.Image(), ListId: others.List))).EnsureSuccessStatusCode();
        (await user.DeleteAsync("/api/v1/photos/" + first)).EnsureSuccessStatusCode(); (await Upload()).EnsureSuccessStatusCode();
    }

    [PostgresFact] public async Task ApplicationRoleCannotChangeCatalogueHistoryOrSchema()
    {
        var owner = Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")!; var role = "hc_test_" + Guid.NewGuid().ToString("N")[..12]; var password = Guid.NewGuid().ToString("N");
        using var f = new MvpFactory(); await using var db = await f.Services.GetRequiredService<Database>().Open(default);
        try
        {
            await DatabaseSetup.Grant(db, role, password, default); await DatabaseSetup.Grant(db, role, password, default);
            var restricted = new NpgsqlConnectionStringBuilder(owner) { Username = role, Password = password, Pooling = false }.ConnectionString; await using var source = NpgsqlDataSource.Create(restricted); await using var app = await source.OpenConnectionAsync();
            foreach (var allowed in new[] { "SELECT 1 FROM public.catalog_variants LIMIT 1", "SELECT 1 FROM hotcollect.catalog_effective LIMIT 1", "UPDATE hotcollect.lists SET name=name WHERE false", "DELETE FROM hotcollect.web_sessions WHERE false" }) await Database.Execute(app, allowed, default);
            foreach (var denied in new[] { "UPDATE public.catalog_variants SET catalog=catalog WHERE false", "DELETE FROM public.catalog_variants WHERE false", "DELETE FROM hotcollect.users WHERE false", "UPDATE hotcollect.audit SET reason='' WHERE false", "DELETE FROM hotcollect.access_history WHERE false", "UPDATE hotcollect.photo_rewards SET points=points WHERE false", "INSERT INTO hotcollect.schema_versions(version) VALUES(9999)", "CREATE TABLE hotcollect.x(id int)", "CREATE TABLE public.x(id int)", "DROP TABLE hotcollect.lists", "CREATE ROLE hc_test_other", "COPY (SELECT 1) TO PROGRAM 'true'" })
                Assert.Equal("42501", (await Assert.ThrowsAsync<PostgresException>(() => Database.Execute(app, denied, default))).SqlState);
            // The hourly cleanup runs with this role; a missing right would leave expired scans in place without anyone noticing.
            await using var limited = new Database(new Microsoft.Extensions.Configuration.ConfigurationManager { ["ConnectionStrings:Catalog"] = restricted }); await new HotCollect.Application.ScanService(limited).Purge(default);
            // The app starts with this role too, so a migration that does not record its version would stop the start.
            await limited.Migrate(default);
            await Assert.ThrowsAsync<InvalidOperationException>(() => DatabaseSetup.Grant(db, new NpgsqlConnectionStringBuilder(owner).Username!, password, default));
        }
        finally { await Database.Execute(db, $"DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='{role}') THEN DROP OWNED BY {role}; DROP ROLE {role}; END IF; END $$", default); }
    }
}
