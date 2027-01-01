using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using SkiaSharp;
using Xunit;

/// <summary>Everything here uses synthetic accounts and invented providers; no payment company or ad network is contacted.</summary>
[Collection("settings")] public sealed class MembershipTests
{
    static ScanImage Photo()
    {
        // A different picture each time: an identical one is answered from the cache and takes no right.
        using var bitmap = new SKBitmap(300, 200); var r = Random.Shared;
        for (var i = 0; i < 40; i++) { using var canvas = new SKCanvas(bitmap); using var paint = new SKPaint { Color = new((byte)r.Next(256), (byte)r.Next(256), (byte)r.Next(256)) }; canvas.DrawRect(r.Next(260), r.Next(160), 40, 40, paint); }
        using var image = SKImage.FromBitmap(bitmap); using var data = image.Encode(SKEncodedImageFormat.Jpeg, 85); return new("image/jpeg", Convert.ToBase64String(data.ToArray()));
    }
    static Task<HttpResponseMessage> Scan(HttpClient c, ScanImage? image = null) => c.PostAsJsonAsync("/api/v1/recognitions", new RecognitionInput("Loose", [image ?? Photo()], true));
    static async Task<JsonObject> Membership(HttpClient c) => (await c.GetFromJsonAsync<JsonObject>("/api/v1/membership"))!;
    static async Task Sql(MvpFactory f, string sql, params (string, object?)[] args) { await using var db = await f.Services.GetRequiredService<Database>().Open(default); await Database.Execute(db, sql, default, args); }
    static async Task<List<Dictionary<string, object?>>> Rows(MvpFactory f, string sql, params (string, object?)[] args) { await using var db = await f.Services.GetRequiredService<Database>().Open(default); return await Database.Query(db, sql, default, args); }

    [PostgresFact] public async Task StandardHasFiveScansForLifeAndFailuresAreGivenBack()
    {
        using var f = new MvpFactory(); f.Analyzer.Result = f.Analyzer.Result with { IsMock = true }; using var c = f.Client();
        Assert.Equal(("Standard", 5L), ((string)(await Membership(c))["plan"]!, (long)(await Membership(c))["aiLeft"]!));
        f.Analyzer.Error = new AppError(502, "Sentetik hata"); Assert.Equal(HttpStatusCode.BadGateway, (await Scan(c)).StatusCode); f.Analyzer.Error = null;
        Assert.Equal(5, (int)(await Membership(c))["aiLeft"]!);
        var same = Photo(); Assert.Equal(HttpStatusCode.OK, (await Scan(c, same)).StatusCode); Assert.Equal(HttpStatusCode.OK, (await Scan(c, same)).StatusCode);
        Assert.Equal(4, (int)(await Membership(c))["aiLeft"]!);
        // Old scans count too: it is not a daily limit.
        await Sql(f, "UPDATE hotcollect.ai_usage SET created_at=now()-interval '400 days' WHERE user_id=@u", ("u", f.UserId));
        var burst = await Task.WhenAll(Enumerable.Range(0, 6).Select(_ => Scan(c)));
        Assert.Equal(4, burst.Count(r => r.StatusCode == HttpStatusCode.OK));
        var refused = burst.First(r => r.StatusCode == HttpStatusCode.PaymentRequired);
        Assert.Equal("pro_required", (string?)(await refused.Content.ReadFromJsonAsync<JsonObject>())!["code"]);
        Assert.Equal(0, (int)(await Membership(c))["aiLeft"]!);
    }

    [PostgresFact] public async Task AHotPointPaysForOneScanAfterTheFreeOnes()
    {
        using var f = new MvpFactory(); f.Analyzer.Result = f.Analyzer.Result with { IsMock = true }; using var c = f.Client(); await c.GetAsync("/api/v1/session");
        // A withdrawn photo keeps its point, and unlike a published one it cannot collide with other tests.
        await Sql(f, "INSERT INTO hotcollect.photos(id,user_id,variant_id,bytes,status) SELECT gen_random_uuid(),@u,variant_id,'\\x00'::bytea,'Removed' FROM (SELECT variant_id FROM public.catalog_variants ORDER BY variant_id LIMIT 2) v", ("u", f.UserId));
        await Sql(f, "INSERT INTO hotcollect.photo_rewards(photo_id,user_id,variant_id,image_hash) SELECT id,user_id,variant_id,id::text FROM hotcollect.photos WHERE user_id=@u", ("u", f.UserId));
        Task<HttpResponseMessage> Pay(ScanImage? image = null) => c.PostAsJsonAsync("/api/v1/recognitions", new RecognitionInput("Loose", [image ?? Photo()], true, true));
        async Task<(int Left, int Points)> State() { var m = await Membership(c); Assert.Equal((int)m["hotPoints"]!, (int)(await c.GetFromJsonAsync<JsonObject>("/api/v1/hot-points"))!["total"]!); return ((int)m["aiLeft"]!, (int)m["hotPoints"]!); }
        // Free scans go first, even when the member offers a point.
        Assert.Equal(HttpStatusCode.OK, (await Pay()).StatusCode); Assert.Equal((4, 2), await State());
        await Sql(f, "INSERT INTO hotcollect.ai_usage(id,user_id) SELECT gen_random_uuid(),@u FROM generate_series(1,4)", ("u", f.UserId));
        // No point is taken unless the request says so.
        Assert.Equal(HttpStatusCode.PaymentRequired, (await Scan(c)).StatusCode); Assert.Equal((0, 2), await State());
        f.Analyzer.Error = new AppError(503, "Sentetik hata"); Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Pay()).StatusCode); f.Analyzer.Error = null; Assert.Equal((0, 2), await State());
        var same = Photo(); Assert.Equal(HttpStatusCode.OK, (await Pay(same)).StatusCode); Assert.Equal(HttpStatusCode.OK, (await Pay(same)).StatusCode); Assert.Equal((0, 1), await State());
        var burst = await Task.WhenAll(Enumerable.Range(0, 3).Select(_ => Pay())); Assert.Equal(1, burst.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Equal("pro_required", (string?)(await (burst.First(r => r.StatusCode == HttpStatusCode.PaymentRequired)).Content.ReadFromJsonAsync<JsonObject>())!["code"]); Assert.Equal((0, 0), await State());
        Assert.Equal([-1, -1, 1, 1], (await c.GetFromJsonAsync<JsonObject>("/api/v1/hot-points/history"))!["items"]!.AsArray().Select(x => (int)x!["points"]!).Order());
    }

    [PostgresFact] public async Task AnAdministratorMovesAMemberToProAndBack()
    {
        using var f = new MvpFactory(); f.Analyzer.Result = f.Analyzer.Result with { IsMock = true };
        var name = "Uye " + Unique.Word(10); var memberId = f.UserId + "-uye"; using var member = f.Client(memberId); member.DefaultRequestHeaders.Add("Test-Name", name); using var admin = f.Client(f.UserId + "-yonetici", true); using var stranger = f.Client(f.UserId + "-baska");
        var id = (string)(await member.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["publicId"]!;
        await Sql(f, "INSERT INTO hotcollect.ai_usage(id,user_id) SELECT gen_random_uuid(),@u FROM generate_series(1,5)", ("u", memberId));
        Assert.Equal(HttpStatusCode.PaymentRequired, (await Scan(member)).StatusCode);
        async Task<JsonNode?> Find(string plan) => (await admin.GetFromJsonAsync<JsonObject>($"/api/v1/access/users?q={Uri.EscapeDataString(name)}&plan={plan}"))!["items"]!.AsArray().SingleOrDefault();
        var row = (await Find("Standard"))!; Assert.Null(await Find("Pro"));
        Assert.Equal((5, 1, 0, 3), ((int)row["ai_used"]!, (int)row["days_used"]!, (int)row["vehicles"]!, (int)row["lists"]!)); Assert.NotNull(row["created_at"]);
        Task<HttpResponseMessage> Set(HttpClient c, string plan, int version, string reason = "Sentetik deneme") => c.PutAsJsonAsync($"/api/v1/access/users/{id}/plan", new { plan, reason, version });
        var v = (int)row["access_version"]!;
        Assert.Equal(HttpStatusCode.Forbidden, (await Set(stranger, "Pro", v)).StatusCode); Assert.Equal(HttpStatusCode.Forbidden, (await Set(member, "Pro", v)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Set(admin, "Gold", v)).StatusCode); Assert.Equal(HttpStatusCode.Conflict, (await Set(admin, "Pro", v + 9)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Set(admin, "Pro", v)).StatusCode);
        Assert.Equal("Pro", (string?)(await member.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["plan"]); Assert.Null((await Membership(member))["aiLeft"]);
        Assert.Equal(HttpStatusCode.OK, (await Scan(member)).StatusCode); Assert.NotNull(await Find("Pro"));
        Assert.Equal(HttpStatusCode.NoContent, (await Set(admin, "Standard", v + 1)).StatusCode); Assert.Equal(HttpStatusCode.PaymentRequired, (await Scan(member)).StatusCode);
        Assert.Equal(["plan.Pro", "plan.Standard"], (await admin.GetFromJsonAsync<JsonArray>($"/api/v1/access/users/{id}/history"))!.Select(x => (string)x!["action"]!).Order());
        var sum = await admin.GetFromJsonAsync<JsonObject>("/api/v1/access/summary"); Assert.Equal((int)sum!["members"]!, (int)sum["pro"]! + (int)sum["standard"]!);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/v1/access/summary")).StatusCode);
    }

    [PostgresFact] public async Task AnAdministratorManagesScansPointsAndLimitSeparately()
    {
        using var f = new MvpFactory(); f.Analyzer.Result = f.Analyzer.Result with { IsMock = true };
        using var member = f.Client(); using var other = f.Client(f.UserId + "-baska"); using var admin = f.Client(f.UserId + "-yonetici", true); await other.GetAsync("/api/v1/session");
        var id = (string)(await member.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["publicId"]!;
        Task<HttpResponseMessage> Give(HttpClient c, string account, string type, int amount, Guid? key = null, string reason = "Sentetik") => c.PostAsJsonAsync($"/api/v1/access/users/{id}/credits", new { account, type, amount, reason, key = key ?? Guid.NewGuid() });
        async Task<JsonObject> Detail() => (await admin.GetFromJsonAsync<JsonObject>($"/api/v1/access/users/{id}/credits"))!;
        async Task<(int Standard, int Bonus, int Left, int Points)> State(HttpClient? c = null) { var m = await Membership(c ?? member); return ((int)m["scans"]!["standardLeft"]!, (int)m["scans"]!["bonus"]!, (int)m["aiLeft"]!, (int)m["hotPoints"]!); }
        foreach (var c in new[] { member, other }) { Assert.Equal(HttpStatusCode.Forbidden, (await Give(c, "scan", "AdminGrant", 10)).StatusCode); Assert.Equal(HttpStatusCode.Forbidden, (await c.PutAsJsonAsync($"/api/v1/access/users/{id}/scan-limit", new { limit = 20, reason = "x", version = 1 })).StatusCode); Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync($"/api/v1/access/users/{id}/credits")).StatusCode); }
        Assert.Equal(HttpStatusCode.BadRequest, (await Give(admin, "scan", "AdminGrant", 10, reason: " ")).StatusCode); Assert.Equal(HttpStatusCode.BadRequest, (await Give(admin, "scan", "AdminGrant", -1)).StatusCode); Assert.Equal(HttpStatusCode.BadRequest, (await Give(admin, "scan", "RewardedAdReward", 1)).StatusCode);

        // The same request sent several times at once counts once.
        var key = Guid.NewGuid(); var repeats = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Give(admin, "scan", "AdminGrant", 10, key))); Assert.All(repeats, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
        Assert.Equal((5, 10, 15, 0), await State()); Assert.Equal(HttpStatusCode.Conflict, (await Give(admin, "scan", "AdminGrant", 11, key)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await Give(admin, "point", "AdminGrant", 500)).StatusCode); Assert.Equal((5, 10, 15, 500), await State());
        var version = (int)(await Detail())["version"]!; Task<HttpResponseMessage> Limit(int? limit) => admin.PutAsJsonAsync($"/api/v1/access/users/{id}/scan-limit", new { limit, reason = "Sentetik", version = version++ });
        Assert.Equal(HttpStatusCode.NoContent, (await Limit(20)).StatusCode); Assert.Equal((20, 10, 30, 500), await State()); Assert.Equal((5, 0, 5, 0), await State(other));
        Assert.Equal(HttpStatusCode.NoContent, (await Limit(1)).StatusCode); Assert.Equal((1, 10, 11, 500), await State());

        // Standard first, then bonus; a failed scan gives back what it took, and points stay untouched.
        Assert.Equal(HttpStatusCode.OK, (await Scan(member)).StatusCode); Assert.Equal((0, 10, 10, 500), await State());
        f.Analyzer.Error = new AppError(504, "Sentetik zaman aşımı"); Assert.False((await Scan(member)).IsSuccessStatusCode); f.Analyzer.Error = null; Assert.Equal((0, 10, 10, 500), await State());
        Assert.Equal(HttpStatusCode.OK, (await Scan(member)).StatusCode); Assert.Equal((0, 9, 9, 500), await State());
        // Taking back can never go below zero, not even when several arrive together.
        Assert.Equal(HttpStatusCode.Conflict, (await Give(admin, "scan", "AdminDeduction", -10)).StatusCode);
        var burst = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Give(admin, "scan", "AdminDeduction", -4))); Assert.Equal(2, burst.Count(r => r.IsSuccessStatusCode)); Assert.Equal((0, 1, 1, 500), await State());
        var scans = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Scan(member))); Assert.Equal(1, scans.Count(r => r.IsSuccessStatusCode)); Assert.Equal((0, 0, 0, 500), await State());
        Assert.Equal(HttpStatusCode.NoContent, (await Give(admin, "point", "AdminAdjustment", -499)).StatusCode); Assert.Equal((0, 0, 0, 1), await State());
        Assert.Equal(HttpStatusCode.NoContent, (await Limit(null)).StatusCode); Assert.Equal((4, 0, 4, 1), await State());

        // A scan cut off by a restart is given back once.
        var analysis = Guid.NewGuid(); await Sql(f, "INSERT INTO hotcollect.analyses(id,user_id,request_hash,scan_type,photos,status) VALUES(@id,@u,@id::text,'Loose','[]','Processing')", ("id", analysis), ("u", f.UserId)); await Sql(f, "INSERT INTO hotcollect.ai_usage(id,user_id,analysis_id,created_at) VALUES(gen_random_uuid(),@u,@a,now()-interval '1 hour')", ("u", f.UserId), ("a", analysis));
        Assert.Equal(3, (await State()).Standard); using (var scope = f.Services.CreateScope()) { await scope.ServiceProvider.GetRequiredService<AiUsage>().Release(default); await scope.ServiceProvider.GetRequiredService<AiUsage>().Release(default); } Assert.Equal(4, (await State()).Standard);

        var detail = await Detail(); Assert.Equal((5, null, 1), ((int)detail["rights"]!["base"]!, (int?)detail["rights"]!["override"], (int)detail["hotPoints"]!)); Assert.Equal((12, false), (detail["entries"]!.AsArray().Count, (bool)detail["hasMore"]!));
        Assert.Equal(["credits.point", "credits.scan", "scan-limit.removed", "scan-limit.set"], (await admin.GetFromJsonAsync<JsonArray>($"/api/v1/access/users/{id}/history"))!.Select(x => (string)x!["action"]!).Distinct().Order());
        var chain = await Rows(f, "SELECT amount,balance_before,balance_after FROM hotcollect.balance_entries WHERE user_id=@u AND account='scan' ORDER BY created_at", ("u", f.UserId)); var balance = 0;
        foreach (var e in chain) { Assert.Equal(balance, (int)e["balance_before"]!); balance += (int)e["amount"]!; Assert.Equal(balance, (int)e["balance_after"]!); } Assert.Equal(0, balance);
        // The ledger goes with the account.
        await Sql(f, "SELECT hotcollect.erase_account(@u)", ("u", f.UserId)); Assert.Empty(await Rows(f, "SELECT 1 FROM hotcollect.balance_entries WHERE user_id=@u", ("u", f.UserId)));
    }

    [PostgresFact] public async Task RealAdministratorsAreAlwaysProAndExpiredTimeIsNot()
    {
        using var f = new MvpFactory(); using var a = f.Client(); await a.GetAsync("/api/v1/session");
        await Sql(f, "INSERT INTO hotcollect.subscriptions(id,user_id,source,external_id,status,paid_until) VALUES(gen_random_uuid(),@u,'google',@u,'Active',now()-interval '1 minute')", ("u", f.UserId));
        Assert.Equal("Standard", (string?)(await Membership(a))["plan"]);
        await Sql(f, "INSERT INTO hotcollect.admin_grants(user_id,role,permissions,added_by,changed_by,reason) VALUES(@u,'Admin','{}','t','t','Sentetik')", ("u", f.UserId));
        var m = await Membership(a); Assert.Equal(("Pro", true), ((string)m["plan"]!, (bool)m["staff"]!));
        await Sql(f, "UPDATE hotcollect.admin_grants SET active=false WHERE user_id=@u", ("u", f.UserId)); Assert.Equal("Standard", (string?)(await Membership(a))["plan"]);
    }

    /// <summary>Settings are shared by the whole test database, so everything that changes them runs in this one test, one step after another.</summary>
    [PostgresFact] public async Task SettingsPaymentsAndAds()
    {
        using var root = new MvpFactory(); var fake = new FakeIyzico();
        var pages = Path.Combine(Path.GetTempPath(), "hotcollect-pages-" + Guid.NewGuid().ToString("N"));
        // The provider double always answers with this one id; a run that was cut off must not block the next.
        await Sql(root, "DELETE FROM hotcollect.app_settings"); await Sql(root, "DELETE FROM hotcollect.subscriptions WHERE external_id='sentetik-abonelik'");
        try
        {
            // Its own small page, so the test does not depend on a built web client.
            Directory.CreateDirectory(pages); await File.WriteAllTextAsync(Path.Combine(pages, "index.html"), "<!doctype html><html><head><script src=\"/a.js\"></script></head><body></body></html>");
            using var f = root.WithWebHostBuilder(b => b.UseWebRoot(pages).UseSetting("Deployment:Stage", "production").ConfigureServices(s => s.AddHttpClient(Iyzico.Client).ConfigurePrimaryHttpMessageHandler(() => fake)));
            HttpClient Client(string user, bool admin = false, string? email = null)
            {
                var c = f.CreateClient(new() { AllowAutoRedirect = false }); c.DefaultRequestHeaders.Add("Test-User", user); c.DefaultRequestHeaders.Add("X-HotCollect", "1"); if (admin) c.DefaultRequestHeaders.Add("Test-Admin", "1"); if (email is not null) c.DefaultRequestHeaders.Add("Test-Email", email); return c;
            }
            var buyerId = root.UserId + "-alici"; using var admin = Client(root.UserId + "-yonetici", true, "yonetici@example.test"); using var buyer = Client(buyerId, false, "alici@example.test"); using var guest = f.CreateClient(new() { AllowAutoRedirect = false });

            // Price: 250 instead of 350 is 28.57 percent, and the page must not claim more than that.
            var price = await guest.GetFromJsonAsync<JsonObject>("/api/v1/pricing"); Assert.Equal((250, 350, 28, false), ((int)price!["amount"]!, (int)price["listAmount"]!, (int)price["percent"]!, (bool)price["showOldPrice"]!));
            Assert.Equal(HttpStatusCode.Forbidden, (await buyer.GetAsync("/api/v1/admin/pricing")).StatusCode); Assert.Equal(HttpStatusCode.Forbidden, (await buyer.GetAsync("/api/v1/admin/payments")).StatusCode); Assert.Equal(HttpStatusCode.Forbidden, (await buyer.GetAsync("/api/v1/admin/ads")).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/v1/admin/pricing", new { value = new { amount = 400, listAmount = 350 }, version = 0 })).StatusCode);
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await buyer.PostAsJsonAsync("/api/v1/membership/checkout", Buyer)).StatusCode);

            // Secrets are kept encrypted and never come back; an empty field keeps the stored one.
            object Pay(string api, string secret, bool sandbox, int version) => new { value = new { iyzico = new { enabled = true, sandbox, planCode = FakeIyzico.Plan, apiKey = api, secretKey = secret }, apple = new { }, google = new { } }, version };
            Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync("/api/v1/admin/payments", Pay("sentetik-api", "sentetik-gizli", true, 0))).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync("/api/v1/admin/pricing", new { value = new { amount = 250, listAmount = 350, termsUrl = "https://example.test/sozlesme" }, version = 0 })).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync("/api/v1/admin/payments", Pay("sentetik-api", "sentetik-gizli", true, 0))).StatusCode);
            Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync("/api/v1/admin/payments", Pay("", "", true, 0))).StatusCode);
            Assert.DoesNotContain("sentetik-", await admin.GetStringAsync("/api/v1/admin/payments")); Assert.DoesNotContain("sentetik-", (await Rows(root, "SELECT value::text AS v FROM hotcollect.app_settings WHERE key='payments'"))[0]["v"]!.ToString());
            // Test cards never sell Pro to a real member.
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await buyer.PostAsJsonAsync("/api/v1/membership/checkout", Buyer)).StatusCode);
            Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync("/api/v1/admin/payments", Pay("", "", false, 1))).StatusCode);

            // Buying on the web.
            Assert.Equal(HttpStatusCode.BadRequest, (await buyer.PostAsJsonAsync("/api/v1/membership/checkout", Buyer with { AcceptTerms = false })).StatusCode); Assert.Equal(HttpStatusCode.BadRequest, (await buyer.PostAsJsonAsync("/api/v1/membership/checkout", Buyer with { Phone = "123" })).StatusCode);
            var started = await buyer.PostAsJsonAsync("/api/v1/membership/checkout", Buyer); Assert.True(started.IsSuccessStatusCode, await started.Content.ReadAsStringAsync()); var url = (string)(await started.Content.ReadFromJsonAsync<JsonObject>())!["url"]!;
            Assert.Equal("sentetik-api", fake.ApiKey); Assert.True(fake.SignatureValid);
            var page = await buyer.GetAsync(url); Assert.Contains("sentetik-form", await page.Content.ReadAsStringAsync()); Assert.Contains("iyzipay.com", page.Headers.GetValues("Content-Security-Policy").Single()); Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync(url)).StatusCode);
            async Task<string> Back(string token) => (await guest.PostAsync("/odeme/sonuc", new FormUrlEncodedContent([KeyValuePair.Create("token", token)]))).Headers.Location!.ToString();
            fake.Paid = false; Assert.EndsWith("bekliyor", await Back(fake.Token)); Assert.Equal("Standard", (string?)(await Membership(buyer))["plan"]);
            Assert.EndsWith("bekliyor", await Back("uydurma"));
            fake.Paid = true; Assert.EndsWith("tamam", await Back(fake.Token));
            var mine = await Membership(buyer); Assert.Equal(("Pro", "iyzico", false, 250m), ((string)mine["plan"]!, (string)mine["subscription"]!["source"]!, (bool)mine["subscription"]!["auto_renew"]!, (decimal)mine["subscription"]!["amount"]!));
            Assert.Equal(HttpStatusCode.Conflict, (await buyer.PostAsJsonAsync("/api/v1/membership/checkout", Buyer)).StatusCode);
            // What the buyer typed for the invoice is passed on and not stored.
            Assert.DoesNotContain("10000000146", string.Concat((await Rows(root, "SELECT to_jsonb(s)::text AS v FROM hotcollect.subscriptions s WHERE user_id=@u", ("u", buyerId))).Select(x => x["v"])));

            // Renewal is the member's own later choice; without it the provider is told to stop before the period ends.
            using (var scope = f.Services.CreateScope()) await scope.ServiceProvider.GetRequiredService<PaymentService>().Maintain(default); Assert.Equal(0, fake.Cancelled);
            var renewed = await buyer.PutAsJsonAsync("/api/v1/membership/renewal", new { autoRenew = true }); Assert.True((bool)(await renewed.Content.ReadFromJsonAsync<JsonObject>())!["subscription"]!["auto_renew"]!);
            async Task Near() { fake.End = DateTimeOffset.UtcNow.AddDays(3); await Sql(root, "UPDATE hotcollect.subscriptions SET paid_until=now()+interval '3 days' WHERE user_id=@u", ("u", buyerId)); using var scope = f.Services.CreateScope(); await scope.ServiceProvider.GetRequiredService<PaymentService>().Maintain(default); }
            await Near(); Assert.Equal(0, fake.Cancelled); Assert.Equal(1L, (await Rows(root, "SELECT count(*) AS n FROM hotcollect.community_notices WHERE user_id=@u AND kind='account.plan'", ("u", buyerId)))[0]["n"]);
            await Sql(root, "UPDATE hotcollect.subscriptions SET auto_renew=false WHERE user_id=@u", ("u", buyerId)); await Near(); await Near(); Assert.Equal(1, fake.Cancelled); Assert.Equal("Pro", (string?)(await Membership(buyer))["plan"]);
            Assert.Equal(HttpStatusCode.Conflict, (await buyer.PutAsJsonAsync("/api/v1/membership/renewal", new { autoRenew = true })).StatusCode);

            // Deleting the account must stop the charges first; if that fails the account stays.
            await Sql(root, "UPDATE hotcollect.subscriptions SET stopped=false WHERE user_id=@u", ("u", buyerId)); fake.Refuse = true;
            Assert.Equal(HttpStatusCode.BadGateway, (await buyer.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = AccountDeletion.Phrase })).StatusCode); Assert.Equal("Pro", (string?)(await Membership(buyer))["plan"]);
            fake.Refuse = false; Assert.Equal(HttpStatusCode.NoContent, (await buyer.PostAsJsonAsync("/api/v1/account/delete", new { confirmation = AccountDeletion.Phrase })).StatusCode); Assert.Equal(2, fake.Cancelled);
            Assert.Empty(await Rows(root, "SELECT 1 FROM hotcollect.subscriptions WHERE user_id=@u", ("u", buyerId)));

            // Providers may post without this site's header, everything else may not.
            Assert.Equal(HttpStatusCode.OK, (await guest.PostAsJsonAsync("/webhooks/iyzico", new { subscriptionReferenceCode = "bilinmeyen" })).StatusCode); Assert.Equal(HttpStatusCode.OK, (await guest.PostAsJsonAsync("/webhooks/google", new { message = new { data = "bozuk" } })).StatusCode); Assert.Equal(HttpStatusCode.ServiceUnavailable, (await guest.PostAsJsonAsync("/webhooks/apple", new { signedPayload = "x" })).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden, (await guest.PostAsJsonAsync("/api/v1/membership/store", new { store = "apple", token = "x" })).StatusCode);

            // Ads. The process says it is production, which is only the first of the conditions for real ads.
            const string Site = "reklam.example.test", Temporary = "hotcollect.emrekaplanek.com";
            using var member = Client(root.UserId + "-uye"); async Task<JsonNode?> Seen(HttpClient c, string host = Site) { var r = new HttpRequestMessage(HttpMethod.Get, "/api/v1/session"); r.Headers.Host = host; return (await (await c.SendAsync(r)).Content.ReadFromJsonAsync<JsonObject>())!["ads"]; }
            async Task<HttpResponseMessage> Get(HttpClient c, string path, string host = Site, string? consent = null) { var r = new HttpRequestMessage(HttpMethod.Get, path); r.Headers.Host = host; if (consent is not null) r.Headers.Add("Cookie", "hotcollect.consent=" + consent); return await c.SendAsync(r); }
            string Policy(HttpResponseMessage r) => r.Headers.GetValues("Content-Security-Policy").Single();
            Assert.Null(await Seen(member));
            var version = 0;
            async Task<HttpStatusCode> SaveAds(bool test = false, bool kill = false, string client = "ca-pub-1234567890123456", string? domain = Site, bool approved = true, bool cmp = true, bool admins = true, bool auto = false, string slot = "1234567890", bool on = true)
            {
                var units = new { enabled = true, storeReady = true, appId = "ca-app-pub-1234567890123456~1234567890", banner = "ca-app-pub-1234567890123456/1234567890" };
                var r = await admin.PutAsJsonAsync("/api/v1/admin/ads", new { value = new { enabled = on, killSwitch = kill, hideForAdmins = admins, testMode = test, web = new { clientId = client, slot, consentReady = cmp, autoAds = auto }, android = units, ios = new { }, domains = domain is null ? [] : new[] { new { host = domain, approved } } }, version });
                if (r.IsSuccessStatusCode) version++; return r.StatusCode;
            }
            Assert.Equal(HttpStatusCode.BadRequest, await SaveAds(client: "<script>")); Assert.Equal(HttpStatusCode.BadRequest, await SaveAds(auto: true));
            foreach (var bad in new[] { Temporary, "HotCollect.EmreKaplanek.com.", "https://ornek.com", "localhost", "127.0.0.1", "ornek.com/yol", "*.ornek.com" }) Assert.Equal(HttpStatusCode.BadRequest, await SaveAds(domain: bad));
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(test: true));
            var ads = (await Seen(member))!; Assert.Equal((true, 3, 10, 4, "test", ""), ((bool)ads["test"]!, (int)ads["fullScreen"]!["everyScans"]!, (int)ads["fullScreen"]!["minMinutes"]!, (int)ads["fullScreen"]!["perDay"]!, (string)ads["web"]!["mode"]!, (string)ads["web"]!["clientId"]!));
            Assert.Contains("script-src 'self';", Policy(await Get(member, "/", consent: "1.1.1.1")));
            var hit = new AdEventInput("web", "catalog", "impression"); await Sql(root, "DELETE FROM hotcollect.ad_stats");
            async Task Hit(AdEventInput i, string host = Site) { var r = new HttpRequestMessage(HttpMethod.Post, "/api/v1/ads/events") { Content = JsonContent.Create(i) }; r.Headers.Host = host; Assert.Equal(HttpStatusCode.NoContent, (await member.SendAsync(r)).StatusCode); }
            await Hit(hit); Assert.Empty(await Rows(root, "SELECT 1 FROM hotcollect.ad_stats"));
            // Every missing condition alone keeps the web ads off: page policy, session and seller file agree.
            async Task WebIsOff(string host = Site) { Assert.NotEqual("live", (string?)(await Seen(member, host))?["web"]?["mode"]); Assert.Contains("script-src 'self';", Policy(await Get(member, "/", host, "1.1.1.1"))); }
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(domain: null)); await WebIsOff();
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(approved: false)); await WebIsOff();
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(cmp: false)); await WebIsOff();
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(client: "")); await WebIsOff();
            // While Google reviews the site there is no ad unit, no approval and ads are off, but the seller record is already there, on this host only.
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(test: true, approved: false, cmp: false, slot: "", on: false)); await WebIsOff(); Assert.Null(await Seen(member));
            Assert.Equal("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n", await (await Get(guest, "/ads.txt")).Content.ReadAsStringAsync());
            foreach (var other in new[] { Temporary, "hotcollect-test.emrekaplanek.com", "localhost", "www." + Site }) Assert.DoesNotContain("pub-", await (await Get(guest, "/ads.txt", other)).Content.ReadAsStringAsync());
            using (var test = f.WithWebHostBuilder(b => b.UseSetting("Deployment:Stage", "test"))) using (var c = test.CreateClient()) Assert.DoesNotContain("pub-", await (await Get(c, "/ads.txt")).Content.ReadAsStringAsync());
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(slot: "")); await WebIsOff();
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds(kill: true)); await WebIsOff(); Assert.Null(await Seen(member));
            Assert.Equal(HttpStatusCode.NoContent, await SaveAds());
            foreach (var other in new[] { Temporary, "x" + Site, "x." + Site, Site + ".kotu.example" }) { await WebIsOff(other); Assert.DoesNotContain("pub-", await (await Get(guest, "/ads.txt", other)).Content.ReadAsStringAsync()); Assert.DoesNotContain("pub-", await (await Get(guest, "/app-ads.txt", other)).Content.ReadAsStringAsync()); }
            ads = (await Seen(member, Site.ToUpperInvariant()))!; Assert.Equal(("live", "ca-pub-1234567890123456", "live", "off", ""), ((string)ads["web"]!["mode"]!, (string)ads["web"]!["clientId"]!, (string)ads["android"]!["mode"]!, (string)ads["ios"]!["mode"]!, (string)ads["ios"]!["banner"]!));
            Assert.Null(await Seen(admin));
            await Hit(hit); await Hit(hit with { Kind = "click" }); await Hit(hit, Temporary); await Hit(hit with { Platform = "ios" });
            var report = await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/ads"); Assert.Equal(30, report!["days"]!.AsArray().Count); Assert.Equal((1, 1), ((int)report["days"]![29]!["impressions"]!, (int)report["days"]![29]!["clicks"]!));
            var file = await Get(guest, "/ads.txt"); Assert.Equal((HttpStatusCode.OK, "text/plain", "google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n"), (file.StatusCode, file.Content.Headers.ContentType!.MediaType, await file.Content.ReadAsStringAsync()));
            Assert.Contains("pub-1234567890123456", await (await Get(guest, "/app-ads.txt")).Content.ReadAsStringAsync()); Assert.Contains("max-age", file.Headers.CacheControl!.ToString());

            // The page that may run Google's script goes only to Standard members who accepted advertising, with a new nonce each time.
            foreach (var no in new[] { null, "1.1.0.1", "2.1.1.1", "1.1.1", "x" }) Assert.Contains("script-src 'self';", Policy(await Get(member, "/", consent: no)));
            var one = await Get(member, "/", consent: "1.0.1.0"); var nonce = System.Text.RegularExpressions.Regex.Match(Policy(one), "'nonce-([^']+)'").Groups[1].Value; Assert.NotEmpty(nonce);
            var html = await one.Content.ReadAsStringAsync(); Assert.Equal(System.Text.RegularExpressions.Regex.Count(html, "<script"), System.Text.RegularExpressions.Regex.Count(html, "<script nonce=\"" + System.Text.RegularExpressions.Regex.Escape(nonce))); Assert.DoesNotContain(nonce, Policy(await Get(member, "/", consent: "1.0.1.0")));
            foreach(var lang in new[]{"tr","en"}) {
                var localized=await Get(member,"/"+lang+"/app",consent:"1.0.1.0");Assert.Contains("'nonce-",Policy(localized));
                Assert.Contains("lang=\""+(lang=="tr"?"tr-TR":"en-US")+"\"",await localized.Content.ReadAsStringAsync());
                Assert.Contains("script-src 'self';",Policy(await Get(member,"/"+lang+"/app")));
            }
            Assert.Contains("script-src 'self';", Policy(await Get(guest, "/", consent: "1.1.1.1")));
            // Same database, but a deployment that does not say "production": nothing an administrator saved can switch ads on.
            foreach (var stage in new[] { "test", "", "Prod" })
            {
                using var other = f.WithWebHostBuilder(b => b.UseSetting("Deployment:Stage", stage)); using var c = other.CreateClient(new() { AllowAutoRedirect = false }); c.DefaultRequestHeaders.Add("Test-User", root.UserId + "-uye"); c.DefaultRequestHeaders.Add("X-HotCollect", "1");
                Assert.Null(await Seen(c)); Assert.Contains("script-src 'self';", Policy(await Get(c, "/", consent: "1.1.1.1"))); Assert.DoesNotContain("pub-", await (await Get(c, "/ads.txt")).Content.ReadAsStringAsync());
            }
            // An unreadable record counts as "off", and the page still answers.
            await Sql(root, "UPDATE hotcollect.app_settings SET value='{\"enabled\":\"bozuk\"}' WHERE key='ads'");
            using (var broken = f.WithWebHostBuilder(_ => { })) { using var c = broken.CreateClient(); c.DefaultRequestHeaders.Add("Test-User", root.UserId + "-uye"); Assert.Null(await Seen(c)); }
            await Sql(root, "DELETE FROM hotcollect.app_settings WHERE key='ads'");
            await Sql(root, "INSERT INTO hotcollect.subscriptions(id,user_id,source,external_id,status) VALUES(gen_random_uuid(),@u,'admin',@u,'Active')", ("u", root.UserId + "-uye"));
            Assert.Null(await Seen(member)); Assert.Contains("script-src 'self';", Policy(await Get(member, "/", consent: "1.1.1.1")));

            // Analytics: a separate property per kind of address, and the page may contact Google only after consent.
            async Task<HttpStatusCode> Save(string name, object value, int v = 0) => (await admin.PutAsJsonAsync("/api/v1/admin/" + name, new { value, version = v })).StatusCode;
            async Task<JsonObject> Config(string host = Site) => (await (await Get(guest, "/api/v1/config", host)).Content.ReadFromJsonAsync<JsonObject>())!;
            Assert.Null((await Config())["analytics"]);
            Assert.Equal(HttpStatusCode.BadRequest, await Save("analytics", new { enabled = true, measurementId = "G-KALICI1", testMeasurementId = "G-KALICI1" })); Assert.Equal(HttpStatusCode.BadRequest, await Save("analytics", new { measurementId = "UA-1" }));
            Assert.Equal(HttpStatusCode.NoContent, await Save("analytics", new { enabled = true, measurementId = "G-KALICI1", temporaryMeasurementId = "G-GECICI1", testMeasurementId = "G-TEST1" }));
            Assert.Equal(HttpStatusCode.BadRequest, await Save("site", new { brand = "Deneme", domain = Temporary })); Assert.Equal(HttpStatusCode.BadRequest, await Save("site", new { brand = "Deneme", legalReviewed = true }));
            Assert.Equal(HttpStatusCode.NoContent, await Save("site", new { brand = "Deneme", domain = Site.ToUpperInvariant() }));
            Assert.Equal("G-KALICI1", (string?)(await Config())["analytics"]!["measurementId"]); Assert.Equal("G-GECICI1", (string?)(await Config(Temporary))["analytics"]!["measurementId"]);
            // Search engines stay out until an administrator lets them in, and then only on the permanent address in production.
            async Task<bool> Hidden(HttpClient c, string host = Site, string path = "/") { var r = await Get(c, path, host); return r.Headers.TryGetValues("X-Robots-Tag", out var v) && v.Single() == "noindex"; }
            Assert.True(await Hidden(guest)); Assert.Equal(HttpStatusCode.NoContent, await Save("seo", new { indexing = true }));
            Assert.False(await Hidden(guest)); foreach (var other in new[] { Temporary, "hotcollect-test.emrekaplanek.com", "www." + Site, "sahte-" + Site }) Assert.True(await Hidden(guest, other)); Assert.True(await Hidden(guest, path: "/api/v1/config"));
            foreach (var stage in new[] { "test", "" }) using (var closedSite = f.WithWebHostBuilder(b => b.UseSetting("Deployment:Stage", stage))) { using var c = closedSite.CreateClient(); Assert.True(await Hidden(c)); Assert.Equal(HttpStatusCode.NotFound, (await Get(c, "/sitemap.xml")).StatusCode); }
            await PublicSiteTests.Settings(root, guest, Site, Temporary, (path, host) => Get(guest, path, host), (value, version) => Save("seo", value, version), admin, buyer);
            using (var test = f.WithWebHostBuilder(b => b.UseSetting("Deployment:Stage", "test"))) { using var c = test.CreateClient(); Assert.Equal("G-TEST1", (string?)(await (await Get(c, "/api/v1/config")).Content.ReadFromJsonAsync<JsonObject>())!["analytics"]!["measurementId"]); }
            Assert.DoesNotContain("google-analytics", Policy(await Get(guest, "/", consent: "1.0.1.1"))); Assert.DoesNotContain("googletagmanager", Policy(await Get(guest, "/"))); Assert.Contains("script-src 'self' https://www.googletagmanager.com;", Policy(await Get(guest, "/", consent: "1.1.0.0")));
            // Firebase accepts public identifiers only, and the public answer holds none of it.
            Assert.Equal(HttpStatusCode.BadRequest, await Save("firebase", new { web = new { apiKey = "-----BEGIN PRIVATE KEY-----" }, android = new { }, ios = new { } })); Assert.Equal(HttpStatusCode.BadRequest, await Save("firebase", new { web = new { }, android = new { enabled = true }, ios = new { } }));
            var key = "AIza" + new string('x', 35); Assert.Equal(HttpStatusCode.NoContent, await Save("firebase", new { enabled = true, web = new { }, android = new { enabled = true, projectId = "sentetik-proje", appId = "1:1234567890:android:abcdef", apiKey = key, senderId = "1234567890" }, ios = new { } }));
            var shown = (await Config()).ToJsonString(); foreach (var secret in new[] { key, "sentetik-gizli", "sentetik-proje", "sentetik-api" }) Assert.DoesNotContain(secret, shown);
            foreach (var closed in new[] { "analytics", "firebase", "site", "scan-rules", "diagnostics", "settings-history", "keys" }) Assert.Equal(HttpStatusCode.Forbidden, (await buyer.GetAsync("/api/v1/admin/" + closed)).StatusCode);
            var state = await (await Get(admin, "/api/v1/admin/diagnostics", Temporary)).Content.ReadFromJsonAsync<JsonObject>(); Assert.Equal(("production", true), ((string)state!["stage"]!, (bool)state["temporaryHost"]!)); Assert.Contains(state["rows"]!.AsArray(), x => (string)x!["key"]! == "domain" && !(bool)x["active"]!);
            // The key list shows public identifiers in full, and of a payment secret only that it exists.
            var keys = await admin.GetStringAsync("/api/v1/admin/keys"); foreach (var open in new[] { "G-KALICI1", "sentetik-proje", key }) Assert.Contains(open, keys); foreach (var secret in new[] { "sentetik-gizli", "sentetik-api", "Password=" }) Assert.DoesNotContain(secret, keys);
            var log = (await admin.GetStringAsync("/api/v1/admin/settings-history")); Assert.Contains("settings.analytics", log); Assert.Contains("measurementId", log); Assert.DoesNotContain("G-KALICI1", log);

            // Hot Points become scans only after an administrator has set the rate, and both sides move together.
            var saverId = root.UserId + "-puan"; using var saver = Client(saverId); await saver.GetAsync("/api/v1/session"); await Sql(root, "INSERT INTO hotcollect.balance_entries(id,user_id,account,type,amount,balance_before,balance_after,reason,idempotency_key) VALUES(gen_random_uuid(),@u,'point','PromotionReward',25,0,25,'Sentetik',@u)", ("u", saverId));
            Task<HttpResponseMessage> Turn(int scans, Guid id) => saver.PostAsJsonAsync("/api/v1/hot-points/convert", new { scans, key = id });
            Assert.Equal(HttpStatusCode.Conflict, (await Turn(1, Guid.NewGuid())).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest, await Save("scan-rules", new { baseLimit = 5, pointsPerScan = 0, reward = new { } })); Assert.Equal(HttpStatusCode.BadRequest, await Save("scan-rules", new { baseLimit = 5, reward = new { android = true } }));
            Assert.Equal(HttpStatusCode.NoContent, await Save("scan-rules", new { baseLimit = 5, pointsPerScan = 10, reward = new { } }));
            var once = Guid.NewGuid(); Assert.Equal(HttpStatusCode.OK, (await Turn(1, once)).StatusCode); Assert.Equal(HttpStatusCode.OK, (await Turn(1, once)).StatusCode);
            var rush = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Turn(1, Guid.NewGuid()))); Assert.Equal(1, rush.Count(r => r.IsSuccessStatusCode));
            var wallet = await Membership(saver); Assert.Equal((5, 2, 7), ((int)wallet["hotPoints"]!, (int)wallet["scans"]!["bonus"]!, (int)wallet["aiLeft"]!));
        }
        finally { await Sql(root, "DELETE FROM hotcollect.app_settings"); await Sql(root, "DELETE FROM hotcollect.ad_stats"); if (Directory.Exists(pages)) Directory.Delete(pages, true); }
    }
    static readonly CheckoutInput Buyer = new("Sentetik", "Alıcı", "0555 000 00 00", "10000000146", "Deneme Sokak 1", "İstanbul", "34000", true);

    sealed class FakeIyzico : HttpMessageHandler
    {
        public const string Plan = "7515f763-5da3-4a35-8f7f-d425ae44ac04"; public string Token = "sentetik-token-" + Guid.NewGuid().ToString("N"), ApiKey = ""; public bool Paid, SignatureValid, Refuse; public int Cancelled; public DateTimeOffset End = DateTimeOffset.UtcNow.AddYears(1);
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage r, CancellationToken ct)
        {
            var path = r.RequestUri!.AbsolutePath; var body = r.Content is null ? "" : await r.Content.ReadAsStringAsync(ct); Assert.Equal("api.iyzipay.com", r.RequestUri.Host);
            var random = r.Headers.GetValues("x-iyzi-rnd").Single(); var header = r.Headers.GetValues("Authorization").Single();
            SignatureValid = header == Iyzico.Authorization("sentetik-api", "sentetik-gizli", random, path, body); ApiKey = Encoding.UTF8.GetString(Convert.FromBase64String(header[8..])).Split('&')[0]["apiKey:".Length..];
            object Failure() => new { status = "failure", errorCode = "1" };
            object answer = path.EndsWith("/initialize") ? new { status = "success", token = Token, checkoutFormContent = "<script>/*sentetik-form*/</script>" }
                : path.EndsWith("/cancel") ? Refuse ? Failure() : Stop()
                : path.Contains("/checkoutform/") ? Paid ? new { status = "success", data = new { referenceCode = "sentetik-abonelik" } } : Failure()
                : new { status = "success", data = new { items = new[] { new { referenceCode = "sentetik-abonelik", pricingPlanReferenceCode = Plan, subscriptionStatus = Cancelled > 0 ? "CANCELED" : "ACTIVE", orders = new object[] { new { price = 250, currencyCode = "TRY", endPeriod = End.AddYears(1).ToUnixTimeMilliseconds(), orderStatus = "WAITING" }, new { price = 250, currencyCode = "TRY", endPeriod = End.ToUnixTimeMilliseconds(), orderStatus = "SUCCESS" } } } } } };
            return new(HttpStatusCode.OK) { Content = JsonContent.Create(answer) };
        }
        object Stop() { Cancelled++; return new { status = "success" }; }
    }

    [Fact] public void IyzicoRequestsAreSignedAsDocumented()
    {
        // docs.iyzico.com: base64("apiKey:…&randomKey:…&signature:" + HMACSHA256(randomKey + path + body, secretKey))
        var header = Iyzico.Authorization("k", "s", "123456789", "/payment/bin/check", "{\"binNumber\":\"589004\"}"); Assert.StartsWith("IYZWSv2 ", header);
        var expected = Convert.ToHexStringLower(HMACSHA256.HashData("s"u8, "123456789/payment/bin/check{\"binNumber\":\"589004\"}"u8));
        Assert.Equal("apiKey:k&randomKey:123456789&signature:" + expected, Encoding.UTF8.GetString(Convert.FromBase64String(header[8..])));
    }

    sealed class FakeApple
    {
        public readonly X509Certificate2 Root; readonly X509Certificate2 middle, leaf; readonly ECDsa key = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        public FakeApple(bool marked = true)
        {
            var from = DateTimeOffset.UtcNow.AddYears(-1); var to = DateTimeOffset.UtcNow.AddYears(1);
            static CertificateRequest Request(string name, ECDsa key, bool ca, string? oid) { var r = new CertificateRequest("CN=" + name, key, HashAlgorithmName.SHA256); r.CertificateExtensions.Add(new X509BasicConstraintsExtension(ca, false, 0, true)); if (oid is not null) r.CertificateExtensions.Add(new X509Extension(oid, [5, 0], false)); return r; }
            var rootKey = ECDsa.Create(ECCurve.NamedCurves.nistP256); Root = Request("Sentetik Kök", rootKey, true, null).CreateSelfSigned(from, to);
            var middleKey = ECDsa.Create(ECCurve.NamedCurves.nistP256); middle = Request("Sentetik Ara", middleKey, true, "1.2.840.113635.100.6.2.1").Create(Root, from, to, [1]).CopyWithPrivateKey(middleKey);
            leaf = Request("Sentetik Uç", key, false, marked ? "1.2.840.113635.100.6.11.1" : null).Create(middle, from, to, [2]);
        }
        public string Sign(object payload)
        {
            static string Part(object v) => WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(v));
            var body = Part(new { alg = "ES256", x5c = new[] { leaf, middle, Root }.Select(c => Convert.ToBase64String(c.RawData)) }) + "." + Part(payload);
            return body + "." + WebEncoders.Base64UrlEncode(key.SignData(Encoding.ASCII.GetBytes(body), HashAlgorithmName.SHA256));
        }
    }
    static object Transaction(DateTimeOffset until, string product = "pro.yillik", long? revoked = null) => new { bundleId = "app.test", productId = product, originalTransactionId = "1000", expiresDate = until.ToUnixTimeMilliseconds(), signedDate = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(), environment = "Production", price = 249990, currency = "TRY", revocationDate = revoked };

    [Fact] public void OnlyPurchasesSignedByAppleAreAccepted()
    {
        var apple = new FakeApple(); var until = DateTimeOffset.UtcNow.AddYears(1); var signed = apple.Sign(Transaction(until));
        var p = AppleStore.Purchase(signed, "app.test", "pro.yillik", apple.Root); Assert.Equal(("1000", true, false, 249.99m), (p.Id, p.Active, p.Test, p.Amount));
        void Refused(string? value, X509Certificate2? root, string product = "pro.yillik") => Assert.Equal(400, Assert.Throws<AppError>(() => AppleStore.Purchase(value, "app.test", product, root)).Status);
        // Signed by somebody else, changed after signing, for another product, without Apple's marker, or no document at all.
        Refused(signed, null); Refused(signed, new FakeApple().Root); Refused(signed, apple.Root, "baska");
        var parts = signed.Split('.'); Refused(parts[0] + "." + WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(Transaction(until.AddYears(50)))) + "." + parts[2], apple.Root);
        var unmarked = new FakeApple(false); Refused(unmarked.Sign(Transaction(until)), unmarked.Root); Refused("a.b.c", apple.Root); Refused(null, apple.Root); Refused("", apple.Root);
        Assert.False(AppleStore.Purchase(apple.Sign(Transaction(until, revoked: 1)), "app.test", "pro.yillik", apple.Root).Active);
        var notice = AppleStore.Notification(apple.Sign(new { notificationType = "DID_CHANGE_RENEWAL_STATUS", data = new { signedTransactionInfo = signed, signedRenewalInfo = apple.Sign(new { autoRenewStatus = 0 }) } }), "app.test", "pro.yillik", apple.Root);
        Assert.Equal((true, false), (notice!.Active, notice.AutoRenew)); Assert.Null(AppleStore.Notification(apple.Sign(new { notificationType = "TEST", data = new { } }), "app.test", "pro.yillik", apple.Root));
    }

    [Fact] public void GooglePlayAnswersAreReadByState()
    {
        StorePurchase Read(string state, DateTimeOffset until, string product = "pro") => GooglePlay.Parse("t", JsonSerializer.SerializeToElement(new { subscriptionState = "SUBSCRIPTION_STATE_" + state, lineItems = new[] { new { productId = product, expiryTime = until, autoRenewingPlan = new { autoRenewEnabled = state == "ACTIVE", recurringPrice = new { currencyCode = "TRY", units = "249", nanos = 990000000 } } } } }), "pro");
        var later = DateTimeOffset.UtcNow.AddDays(30); var active = Read("ACTIVE", later); Assert.Equal((true, true, 249.99m, "TRY"), (active.Active, active.AutoRenew, active.Amount, active.Currency));
        // A cancelled subscription keeps the time that was paid for; a pending or held one gives nothing.
        Assert.Equal((true, false), (Read("CANCELED", later).Active, Read("CANCELED", later).AutoRenew)); Assert.False(Read("PENDING", later).Active); Assert.False(Read("ON_HOLD", later).Active); Assert.False(Read("ACTIVE", DateTimeOffset.UtcNow.AddDays(-1)).Active);
        Assert.Throws<AppError>(() => Read("ACTIVE", later, "baska"));
    }
}
