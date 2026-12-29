using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

/// <summary>Synthetic Apple: remembers what was asked and answers with an unsigned token, as the server reads it over TLS.</summary>
sealed class FakeApple(string subject) : HttpMessageHandler
{
    public const string Client = "com.example.synthetic";
    public readonly List<(string Path, Dictionary<string, string> Form)> Calls = [];
    public string Audience = Client; public string? Nonce; public HttpStatusCode Revoke = HttpStatusCode.OK;
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
    {
        var form = QueryHelpers.ParseQuery(await request.Content!.ReadAsStringAsync(token)).ToDictionary(x => x.Key, x => x.Value.ToString());
        Calls.Add((request.RequestUri!.AbsolutePath, form));
        if (request.RequestUri.AbsolutePath == "/auth/revoke") return new(Revoke);
        if (form["code"] == "used") return new(HttpStatusCode.BadRequest);
        static string Part(object x) => WebEncoders.Base64UrlEncode(System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(x));
        var id = Part(new { alg = "RS256" }) + "." + Part(new { iss = "https://appleid.apple.com", aud = Audience, sub = subject, email = "admin@example.test", email_verified = "true", nonce = Nonce, exp = DateTimeOffset.UtcNow.AddMinutes(10).ToUnixTimeSeconds() }) + ".x";
        return new(HttpStatusCode.OK) { Content = JsonContent.Create(new { access_token = "a", refresh_token = "synthetic-refresh", id_token = id }) };
    }
}

public sealed class AccountDeletionTests
{
    const string Phrase = "HESABIMI SİL";
    static readonly string RawNonce = new('n', 43);
    static string Sha(string value) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(value)));
    static readonly string Key = NewKey();
    static string NewKey() { using var key = ECDsa.Create(ECCurve.NamedCurves.nistP256); return Convert.ToBase64String(Encoding.ASCII.GetBytes(key.ExportPkcs8PrivateKeyPem())); }
    static WebApplicationFactory<Program> Host(GoogleFactory root, FakeApple apple) => root.WithWebHostBuilder(b =>
    {
        foreach (var (k, v) in new[] { ("Enabled", "true"), ("ClientId", FakeApple.Client), ("TeamId", "TEAM"), ("KeyId", "KEY"), ("PrivateKey", Key) }) b.UseSetting("Authentication:Apple:" + k, v);
        b.ConfigureTestServices(s => s.AddHttpClient(AppleSignIn.Client).ConfigurePrimaryHttpMessageHandler(() => apple));
    });
    static HttpClient App(WebApplicationFactory<Program> f, string? token = null)
    {
        var c = f.CreateClient(new() { HandleCookies = false, AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") }); c.DefaultRequestHeaders.Add("X-HotCollect", "1");
        if (token is not null) c.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return c;
    }
    static async Task<string> SignIn(WebApplicationFactory<Program> f, string? name = "Synthetic Apple")
    {
        using var app = App(f); var r = await app.PostAsJsonAsync("/auth/mobile/apple", new { code = "synthetic", nonce = RawNonce, name });
        Assert.Equal(HttpStatusCode.OK, r.StatusCode); return (string)(await r.Content.ReadFromJsonAsync<JsonObject>())!["token"]!;
    }
    static async Task<long> Count(WebApplicationFactory<Program> f, string sql, string user)
    {
        await using var db = await f.Services.GetRequiredService<Database>().Open(default);
        return (long)(await Database.Query(db, sql, default, ("u", user)))[0]["count"]!;
    }
    static async Task Run(WebApplicationFactory<Program> f, string sql, params (string, object?)[] args)
    { await using var db = await f.Services.GetRequiredService<Database>().Open(default); await Database.Execute(db, sql, default, args); }

    [PostgresFact] public async Task AppleSignInIsASeparateAccountAndDeletionRevokesItsToken()
    {
        var subject = "synthetic." + Guid.NewGuid(); var user = "apple:" + subject; var apple = new FakeApple(subject) { Nonce = Sha(RawNonce) };
        using var root = new GoogleFactory(true); using var f = Host(root, apple);
        using var app = App(f, await SignIn(f));
        var session = await app.GetFromJsonAsync<JsonObject>("/api/v1/session");
        Assert.True((bool)session!["apple"]!); Assert.Equal("Synthetic Apple", (string?)session["name"]);
        // The address equals the configured administrator's, but Apple's e-mail grants nothing.
        Assert.False((bool)session["admin"]!); Assert.False((bool)session["owner"]!);
        Assert.Equal(0, await Count(f, "SELECT count(*) FROM hotcollect.users WHERE id=@u AND verified_email IS NOT NULL", user));
        var secret = apple.Calls[0].Form["client_secret"].Split('.');
        using (var key = ECDsa.Create()) { key.ImportFromPem(Encoding.ASCII.GetString(Convert.FromBase64String(Key))); Assert.True(key.VerifyData(Encoding.ASCII.GetBytes(secret[0] + "." + secret[1]), WebEncoders.Base64UrlDecode(secret[2]), HashAlgorithmName.SHA256)); }
        // Apple sends the name once; the stored one stays.
        using var second = App(f, await SignIn(f, null)); Assert.Equal("Synthetic Apple", (string?)(await second.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["name"]);

        apple.Revoke = HttpStatusCode.InternalServerError;
        Assert.Equal(HttpStatusCode.NoContent, (await app.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = Phrase })).StatusCode);
        Assert.Equal("synthetic-refresh", apple.Calls.Single(x => x.Path == "/auth/revoke").Form["token"]);
        Assert.Equal(0, await Count(f, "SELECT count(*) FROM hotcollect.users WHERE id=@u", user));
        Assert.Equal(HttpStatusCode.Unauthorized, (await second.GetAsync("/api/v1/lists")).StatusCode);
    }

    [PostgresFact] public async Task ForeignOrReplayedAppleAnswersAreRefused()
    {
        var apple = new FakeApple("synthetic." + Guid.NewGuid()); using var root = new GoogleFactory(true); using var f = Host(root, apple); using var app = App(f);
        async Task<HttpStatusCode> Try(string code = "synthetic") => (await app.PostAsJsonAsync("/auth/mobile/apple", new { code, nonce = RawNonce })).StatusCode;
        Assert.Equal(HttpStatusCode.BadRequest, await Try("used"));
        apple.Nonce = Sha("another"); Assert.Equal(HttpStatusCode.BadRequest, await Try());
        apple.Nonce = null; apple.Audience = "com.example.other"; Assert.Equal(HttpStatusCode.BadRequest, await Try());
        using var plain = App(root); Assert.False((bool)(await plain.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["apple"]!);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await plain.PostAsJsonAsync("/auth/mobile/apple", new { code = "c", nonce = RawNonce })).StatusCode);
    }

    [PostgresFact] public async Task DeletionErasesOwnDataKeepsRepliesAndAllowsAFreshStart()
    {
        var subject = "synthetic." + Guid.NewGuid(); var user = "apple:" + subject;
        using var root = new GoogleFactory(true); using var f = Host(root, new FakeApple(subject)); using var g = Host(root, new FakeApple("synthetic." + Guid.NewGuid()));
        using var app = App(f, await SignIn(f)); using var other = App(g, await SignIn(g));
        await app.GetAsync("/api/v1/lists"); await other.GetAsync("/api/v1/lists");
        var otherId = Guid.Parse((string)(await other.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["publicId"]!);
        Guid topic = Guid.NewGuid(), reply = Guid.NewGuid(), item = Guid.NewGuid(), photo = Guid.NewGuid(), analysis = Guid.NewGuid(), request = Guid.NewGuid();
        await Run(f, """
            INSERT INTO hotcollect.collection_items(id,user_id,variant_id) SELECT @item,@u,variant_id FROM public.catalog_variants ORDER BY variant_id LIMIT 1;
            INSERT INTO hotcollect.instances(id,item_id,condition,packaging,currency) VALUES(gen_random_uuid(),@item,'Unknown','Unknown','TRY');
            INSERT INTO hotcollect.photos(id,user_id,variant_id,bytes,status,consent) SELECT @photo,@u,variant_id,'\x01'::bytea,'Removed',false FROM hotcollect.collection_items WHERE id=@item;
            INSERT INTO hotcollect.photo_rewards(photo_id,user_id,variant_id,image_hash) SELECT id,user_id,variant_id,'h' FROM hotcollect.photos WHERE id=@photo;
            INSERT INTO hotcollect.community_content(id,author,kind,title,body,status) VALUES(@topic,@u,'Topic','Gizli başlık','Gizli metin','Published');
            INSERT INTO hotcollect.community_history(id,content_id,actor,version,action,reason,previous) VALUES(gen_random_uuid(),@topic,@u,1,'edit','','{"body":"eski"}');
            INSERT INTO hotcollect.community_content(id,author,kind,parent_id,body,status) SELECT @reply,id,'Reply',@topic,'Başkasının yanıtı','Published' FROM hotcollect.users WHERE public_id=@other;
            INSERT INTO hotcollect.analyses(id,user_id,request_hash,scan_type,status,photos) VALUES(@analysis,@u,'h','Loose','Completed','[]');
            INSERT INTO hotcollect.verifications(id,user_id,analysis_id) VALUES(@request,@u,@analysis);
            INSERT INTO hotcollect.verification_history(id,request_id,actor,status,notes) VALUES(gen_random_uuid(),@request,@u,'Pending','');
            INSERT INTO hotcollect.ai_usage(id,user_id) VALUES(gen_random_uuid(),@u);
            INSERT INTO hotcollect.ai_point_spends(usage_id) SELECT id FROM hotcollect.ai_usage WHERE user_id=@u;
            INSERT INTO hotcollect.problem_reports(id,user_id,message,client) VALUES(gen_random_uuid(),@u,'Sentetik sorun','web');
            INSERT INTO hotcollect.problem_reports(id,user_id,message,client,status,reviewed_by) SELECT gen_random_uuid(),id,'Sentetik sorun','web','Resolved',@u FROM hotcollect.users WHERE public_id=@other;
            INSERT INTO hotcollect.missing_vehicles(id,user_id,packaging,client) VALUES(@analysis,@u,'Carded','web');
            INSERT INTO hotcollect.missing_vehicle_photos(id,report_id,added_by,from_member,bytes) VALUES(gen_random_uuid(),@analysis,@u,true,'\x01'::bytea);
            INSERT INTO hotcollect.missing_vehicles(id,user_id,packaging,client,status,reviewed_by) SELECT gen_random_uuid(),id,'Loose','web','Rejected',@u FROM hotcollect.users WHERE public_id=@other;
            INSERT INTO hotcollect.missing_vehicle_evaluations(id,report_id,admin_id) VALUES(gen_random_uuid(),@analysis,@u);
            """, ("u", user), ("item", item), ("photo", photo), ("topic", topic), ("reply", reply), ("other", otherId), ("analysis", analysis), ("request", request));

        Assert.Equal(HttpStatusCode.BadRequest, (await app.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = "sil" })).StatusCode);
        Assert.Equal(1, await Count(f, "SELECT count(*) FROM hotcollect.collection_items WHERE user_id=@u", user));
        Assert.Equal(HttpStatusCode.NoContent, (await app.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = Phrase })).StatusCode);

        // No text column of any table still holds the provider identity.
        await using (var db = await f.Services.GetRequiredService<Database>().Open(default))
        {
            var columns = await Database.Query(db, "SELECT c.table_name::text AS t,c.column_name::text AS c FROM information_schema.columns c JOIN information_schema.tables t USING(table_schema,table_name) WHERE c.table_schema='hotcollect' AND t.table_type='BASE TABLE' AND c.data_type='text'", default);
            foreach (var column in columns) Assert.True((long)(await Database.Query(db, $"SELECT count(*) FROM hotcollect.{column["t"]} WHERE \"{column["c"]}\"=@u", default, ("u", user)))[0]["count"]! == 0, $"{column["t"]}.{column["c"]}");
            var kept = (await Database.Query(db, "SELECT c.body,c.title,c.status,u.account_status,(SELECT body FROM hotcollect.community_content WHERE id=@r) AS reply,(SELECT bool_and(previous IS NULL) FROM hotcollect.community_history WHERE content_id=c.id) AS cleared FROM hotcollect.community_content c JOIN hotcollect.users u ON u.id=c.author WHERE c.id=@t", default, ("t", topic), ("r", reply)))[0];
            Assert.Equal(("[Silindi]", "", "Removed", "Deleted", "Başkasının yanıtı", true), ((string)kept["body"]!, (string)kept["title"]!, (string)kept["status"]!, (string)kept["account_status"]!, (string)kept["reply"]!, (bool)kept["cleared"]!));
        }
        Assert.Equal(HttpStatusCode.OK, (await other.GetAsync("/api/v1/lists")).StatusCode);
        using var again = App(f, await SignIn(f)); var fresh = await again.GetFromJsonAsync<JsonObject>("/api/v1/session");
        Assert.Equal("Active", (string?)fresh!["accountStatus"]); Assert.Equal(0, await Count(f, "SELECT count(*) FROM hotcollect.collection_items WHERE user_id=@u", user));
    }

    [PostgresFact] public async Task RestrictedPeopleCanDeleteButStayBlocked()
    {
        var subject = "synthetic." + Guid.NewGuid(); var user = "apple:" + subject; using var root = new GoogleFactory(true); using var f = Host(root, new FakeApple(subject));
        using var app = App(f, await SignIn(f)); await Run(f, "UPDATE hotcollect.users SET account_status='Banned' WHERE id=@u", ("u", user));
        Assert.Equal(HttpStatusCode.Forbidden, (await app.GetAsync("/api/v1/lists")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await app.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = Phrase })).StatusCode);
        Assert.Equal(0, await Count(f, "SELECT count(*) FROM hotcollect.garages WHERE user_id=@u", user));
        using var again = App(f, await SignIn(f)); Assert.Equal("Deleted", (string?)(await again.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["accountStatus"]);
        Assert.Equal(HttpStatusCode.Forbidden, (await again.GetAsync("/api/v1/lists")).StatusCode);
    }

    sealed class FakeGoogle(string subject, string email) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) => Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK)
        { Content = request.Method == HttpMethod.Post ? JsonContent.Create(new { access_token = "synthetic", token_type = "Bearer", expires_in = 3600 }) : JsonContent.Create(new { id = subject, name = "Synthetic Admin", email, verified_email = true }) });
    }
    [PostgresFact] public async Task ADeletedAdministratorDoesNotRegainTheRoleFromConfiguration()
    {
        using var f = new GoogleFactory(true); var subject = "synthetic-admin-" + Guid.NewGuid();
        f.Services.GetRequiredService<IOptionsMonitor<GoogleOptions>>().Get(GoogleDefaults.AuthenticationScheme).Backchannel = new HttpClient(new FakeGoogle(subject, "another-admin@example.test"));
        async Task<HttpClient> Browser()
        {
            var c = f.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") }); c.DefaultRequestHeaders.Add("X-HotCollect", "1");
            await c.GetAsync("/signin-google?code=c&state=" + Uri.EscapeDataString(QueryHelpers.ParseQuery((await c.GetAsync("/auth/google")).Headers.Location!.Query)["state"].ToString())); return c;
        }
        using var first = await Browser(); Assert.True((bool)(await first.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["admin"]!);
        Assert.Equal(HttpStatusCode.NoContent, (await first.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = Phrase })).StatusCode);
        Assert.False((bool)(await first.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["authenticated"]!);
        using var second = await Browser(); var session = await second.GetFromJsonAsync<JsonObject>("/api/v1/session");
        Assert.True((bool)session!["authenticated"]!); Assert.False((bool)session["admin"]!);
    }
}
