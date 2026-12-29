using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Xunit;

public sealed class FakeResearcher : IVehicleResearcher
{
    public int Calls; public int Images; public string Hints = ""; public Exception? Error;
    public async Task<VehicleResearch> Research(ScanImage[] images, string packaging, string sku, string modelName, Dictionary<string, string[]> known, CancellationToken ct)
    {
        Interlocked.Increment(ref Calls); Images = images.Length; Hints = $"{packaging}|{sku}|{modelName}"; await Task.Delay(150, ct);
        if (Error is not null) throw Error;
        return new(new() { ["title"] = new(JsonSerializer.SerializeToElement("Synthetic Supra"), "photo"), ["release_year"] = new(JsonSerializer.SerializeToElement(2026), "knowledge") }, ["Kontrol et."], false, "fake-test");
    }
}

public sealed class MissingVehicleTests
{
    const string Admin = "/api/v1/admin/catalog/missing-vehicles/";
    readonly FakeResearcher gemini = new();
    WebApplicationFactory<Program> Host(MvpFactory root, int limit = 100000) => root.WithWebHostBuilder(b => { b.UseSetting("Gemini:DailyAdminLimit", limit.ToString()); b.ConfigureTestServices(s => { s.RemoveAll<IVehicleResearcher>(); s.AddSingleton<IVehicleResearcher>(gemini); }); });
    static HttpClient Client(WebApplicationFactory<Program> f, string user, bool admin = false)
    { var c = f.CreateClient(); c.DefaultRequestHeaders.Add("Test-User", user); if (admin) c.DefaultRequestHeaders.Add("Test-Admin", "1"); c.DefaultRequestHeaders.Add("X-HotCollect", "1"); return c; }
    static object Report(bool share = true, string note = "Marketten aldım", object? images = null) => new { images = images ?? new[] { MvpTests.Image() }, packaging = "Carded", sku = "jkl02", modelName = "Supra", note, reviewConsent = true, shareConsent = share, client = "web" };
    static async Task<Guid> Send(HttpClient c, object body) { var r = await c.PostAsJsonAsync("/api/v1/missing-vehicles", body); Assert.True(r.IsSuccessStatusCode, await r.Content.ReadAsStringAsync()); return (Guid)(await r.Content.ReadFromJsonAsync<JsonObject>())!["id"]!; }
    static async Task<JsonObject> Detail(HttpClient c, Guid id) => (await c.GetFromJsonAsync<JsonObject>(Admin + id))!;
    static Dictionary<string, object?> Car(string title) => new() { ["title"] = title, ["sku"] = "jkl02", ["release_year"] = 2026, ["body_color"] = " Red ", ["rarity"] = "" };
    static string Id() => "missing-" + Guid.NewGuid();

    [PostgresFact] public async Task OnlyTheAdministratorsButtonReachesGeminiAndApprovalAddsTheVehicle()
    {
        using var root = new MvpFactory(); using var f = Host(root); var user = Id(); using var member = Client(f, user); using var admin = Client(f, Id(), true);
        var id = await Send(member, Report());
        foreach (var path in new[] { "", id.ToString() }) Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync(Admin + path)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PostAsJsonAsync(Admin + id + "/evaluate", new { })).StatusCode);
        var row = await Detail(admin, id); Assert.Equal(("JKL02", "Supra", "Open"), ((string)row["sku"]!, (string)row["model_name"]!, (string)row["status"]!)); Assert.Null(row["suggestion"]);
        Assert.DoesNotContain(user, row.ToJsonString());
        var first = (Guid)row["photos"]![0]!["id"]!;
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(Admin + id + "/photos/" + first)).StatusCode);
        var added = (Guid)(await (await admin.PostAsJsonAsync(Admin + id + "/photos", new { image = MvpTests.Image() })).Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        await admin.GetAsync(Admin + "?status=Open");
        Assert.Equal(0, gemini.Calls); Assert.Equal(0, root.Analyzer.Calls);

        // Two presses at once cost one request.
        var answers = await Task.WhenAll(admin.PostAsJsonAsync(Admin + id + "/evaluate", new { }), admin.PostAsJsonAsync(Admin + id + "/evaluate", new { }));
        Assert.Equal([HttpStatusCode.OK, HttpStatusCode.Conflict], answers.Select(a => a.StatusCode).Order());
        Assert.Equal((1, 2, "Carded|JKL02|Supra"), (gemini.Calls, gemini.Images, gemini.Hints));
        row = await Detail(admin, id); Assert.Equal("Synthetic Supra", (string)row["suggestion"]!["fields"]!["title"]!["value"]!); Assert.Equal("Open", (string)row["status"]!);

        var title = "Synthetic Missing " + Guid.NewGuid();
        Task<HttpResponseMessage> Review(object body) => admin.PutAsJsonAsync(Admin + id + "/review", body);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(new { decision = "Approved", catalog = Car(title) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(new { decision = "Approved", catalog = Car(title), confirmed = true, photos = new[] { added } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(new { decision = "Approved", catalog = new { title, hacked = "x" }, confirmed = true })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Review(new { decision = "Approved", catalog = Car(title), confirmed = true, sourceUrl = "javascript:alert(1)" })).StatusCode);
        var approved = await Review(new { decision = "Approved", catalog = Car(title), confirmed = true, photosConfirmed = true, photos = new[] { added, first } });
        Assert.True(approved.IsSuccessStatusCode, await approved.Content.ReadAsStringAsync());
        var variant = (Guid)(await approved.Content.ReadFromJsonAsync<JsonObject>())!["variantId"]!;
        Assert.Equal(HttpStatusCode.Conflict, (await Review(new { decision = "Rejected", reason = "x" })).StatusCode);

        var car = (await member.GetFromJsonAsync<JsonObject>("/api/v1/catalog/" + variant))!; var catalog = car["catalog"]!;
        Assert.Equal((title, "JKL02", 2026, "Red"), ((string)catalog["title"]!, (string)catalog["sku"]!, (int)catalog["release_year"]!, (string)catalog["body_color"]!));
        Assert.True(catalog.AsObject().ContainsKey("rarity")); Assert.Null(catalog["rarity"]);
        var gallery = (Guid)Assert.Single(car["gallery"]!.AsArray())!;
        using var stranger = Client(f, Id());
        foreach (var photo in new[] { (Guid)car["photo_id"]!, gallery }) Assert.Equal(HttpStatusCode.OK, (await stranger.GetAsync("/api/v1/photos/" + photo)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await stranger.PostAsJsonAsync($"/api/v1/photos/{gallery}/reports", new { reason = "Other", notes = "" })).StatusCode);
        Assert.Equal(1, (int)(await member.GetFromJsonAsync<JsonObject>("/api/v1/hot-points"))!["total"]!);
        Assert.Contains((await member.GetFromJsonAsync<JsonArray>("/api/v1/notifications"))!, n => (Guid?)n!["variant_id"] == variant);
        // The member may take the photo back at any time.
        Assert.Equal(HttpStatusCode.NoContent, (await member.DeleteAsync("/api/v1/photos/" + gallery)).StatusCode);
        Assert.Empty((await member.GetFromJsonAsync<JsonObject>("/api/v1/catalog/" + variant))!["gallery"]!.AsArray());
        await using var db = await f.Services.GetRequiredService<Database>().Open(default);
        Assert.Equal(0L, (await Database.Query(db, "SELECT count(*) AS n FROM hotcollect.missing_vehicle_photos WHERE report_id=@id", default, ("id", id)))[0]["n"]);
        Assert.DoesNotContain("Marketten", (string)(await Database.Query(db, "SELECT string_agg(row_to_json(a)::text,'') AS line FROM hotcollect.audit a WHERE record_id IN(@id,@v)", default, ("id", id), ("v", variant)))[0]["line"]!);

        // The same details a second time are refused, and the report can be linked to the existing car instead.
        var again = await Send(member, Report()); 
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync(Admin + again + "/review", new { decision = "Approved", catalog = Car(title), confirmed = true })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.PutAsJsonAsync(Admin + again + "/review", new { decision = "Matched", variantId = Guid.NewGuid() })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync(Admin + again + "/review", new { decision = "Matched", variantId = variant })).StatusCode);
        Assert.Equal("Matched", (string)(await Detail(admin, again))["status"]!); Assert.Equal(1, gemini.Calls);
    }

    [PostgresFact] public async Task WithoutSharingConsentTheMembersPhotoIsNeverPublished()
    {
        using var root = new MvpFactory(); using var f = Host(root); using var member = Client(f, Id()); using var admin = Client(f, Id(), true);
        var id = await Send(member, Report());
        // Members must allow publishing now; a report without that permission still never shows its photo.
        await using (var db = await root.Services.GetRequiredService<Database>().Open(default)) await Database.Execute(db, "UPDATE hotcollect.missing_vehicles SET share_consent=false WHERE id=@id", default, ("id", id));
        var photo = (Guid)(await Detail(admin, id))["photos"]![0]!["id"]!;
        var body = new { decision = "Approved", catalog = Car("Synthetic Private " + Guid.NewGuid()), confirmed = true, photosConfirmed = true, photos = new[] { photo } };
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync(Admin + id + "/review", body)).StatusCode);
        // The refusal added nothing to the catalog.
        Assert.Equal(0, (int)(await member.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=" + Uri.EscapeDataString((string)body.catalog["title"]!)))!["total"]!);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync(Admin + id + "/photos/" + photo)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PutAsJsonAsync(Admin + id + "/review", new { decision = "Rejected" })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.PutAsJsonAsync(Admin + id + "/review", new { decision = "Rejected", reason = "Fotoğraf okunmuyor" })).StatusCode);
        Assert.Contains((await member.GetFromJsonAsync<JsonArray>("/api/v1/notifications"))!, n => ((string)n!["message"]!).Contains("Fotoğraf okunmuyor"));
    }

    [PostgresFact] public async Task InvalidReportsAndTooManyReportsAreRefused()
    {
        using var root = new MvpFactory(); using var f = Host(root); using var member = Client(f, Id()); var image = MvpTests.Image();
        foreach (var bad in new object[] { Report(share: false), new { reviewConsent = true }, new { images = new[] { image } }, new { images = new[] { image }, reviewConsent = true, shareConsent = true, sku = " " }, Report(images: new[] { image, image, image, image }), Report(images: new[] { new { mimeType = "image/jpeg", data = "AAAA" } }), Report(note: new string('a', 1001)) })
            Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/v1/missing-vehicles", bad)).StatusCode);
        using var busy = Client(f, Id()); await busy.GetAsync("/api/v1/lists");
        var answers = await Task.WhenAll(Enumerable.Range(0, 7).Select(_ => busy.PostAsJsonAsync("/api/v1/missing-vehicles", Report())));
        Assert.Equal(5, answers.Count(x => x.IsSuccessStatusCode)); Assert.Equal(2, answers.Count(x => x.StatusCode == HttpStatusCode.TooManyRequests));
    }

    [PostgresFact] public async Task AFailedOrLimitedEvaluationLeavesTheReportOpen()
    {
        using var root = new MvpFactory(); using var f = Host(root); using var member = Client(f, Id()); using var admin = Client(f, Id(), true); var id = await Send(member, Report());
        gemini.Error = new AppError(502, "Gemini isteği tamamlayamadı.");
        Assert.Equal(HttpStatusCode.BadGateway, (await admin.PostAsJsonAsync(Admin + id + "/evaluate", new { })).StatusCode);
        gemini.Error = null; Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync(Admin + id + "/evaluate", new { })).StatusCode); Assert.Equal(2, gemini.Calls);
        using var closed = Host(root, 0); using var limited = Client(closed, Id(), true);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await limited.PostAsJsonAsync(Admin + id + "/evaluate", new { })).StatusCode); Assert.Equal(2, gemini.Calls);
        Assert.Equal("Open", (string)(await Detail(admin, id))["status"]!);
    }
}
