using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using HotCollect;
using Microsoft.Extensions.DependencyInjection;
using SkiaSharp;
using Xunit;

public sealed class ScanTests
{
    static ScanImage Image(byte shade)
    {
        using var bitmap = new SKBitmap(300, 200); bitmap.Erase(new SKColor(shade, 100, 120)); using var image = SKImage.FromBitmap(bitmap); using var encoded = image.Encode(SKEncodedImageFormat.Jpeg, 85);
        return new("image/jpeg", Convert.ToBase64String(encoded.ToArray()));
    }
    static async Task<Guid> Scan(HttpClient c, byte shade)
    {
        var answer = await c.PostAsJsonAsync("/api/v1/recognitions", new RecognitionInput("Loose", [Image(shade)], true)); Assert.Equal(HttpStatusCode.OK, answer.StatusCode);
        return (Guid)(await answer.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
    }
    static async Task<List<Guid>> Ids(HttpClient c, string path) => (await c.GetFromJsonAsync<JsonObject>(path))!["items"]!.AsArray().Select(x => (Guid)x!["id"]!).ToList();
    static async Task Sql(MvpFactory f, string sql, params (string, object?)[] args) { await using var db = await f.Services.GetRequiredService<Database>().Open(default); await Database.Execute(db, sql, default, args); }
    static async Task<long> Count(MvpFactory f, string sql, params (string, object?)[] args) { await using var db = await f.Services.GetRequiredService<Database>().Open(default); return (long)(await Database.Query(db, sql, default, args))[0]["n"]!; }
    static async Task Purge(MvpFactory f) { using var scope = f.Services.CreateScope(); await scope.ServiceProvider.GetRequiredService<ScanService>().Purge(default); }

    [PostgresFact] public async Task PeopleSeeOnlyTheirOwnScansAndCannotDeleteThem()
    {
        using var f = new MvpFactory(); using var c = f.Client(); using var other = f.Client("scan-other-" + Guid.NewGuid());
        var id = await Scan(c, 10);
        var list = await c.GetFromJsonAsync<JsonObject>("/api/v1/recognitions"); var row = Assert.Single(list!["items"]!.AsArray())!;
        Assert.Equal((id, 1, 1), ((Guid)row["id"]!, (int)row["photo_count"]!, (int)list["total"]!)); Assert.False(row.AsObject().ContainsKey("photos"));
        Assert.Equal(30, ((DateTimeOffset)row["expires_at"]! - (DateTimeOffset)row["created_at"]!).TotalDays);
        Assert.Empty(await Ids(other, "/api/v1/recognitions")); Assert.Equal(HttpStatusCode.NotFound, (await other.GetAsync("/api/v1/recognitions/" + id)).StatusCode);
        Assert.Contains((await c.DeleteAsync("/api/v1/recognitions/" + id)).StatusCode, new[] { HttpStatusCode.MethodNotAllowed, HttpStatusCode.NotFound });
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/api/v1/recognitions/" + id)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await c.GetAsync("/api/v1/recognitions?page=0")).StatusCode);
    }

    [PostgresFact] public async Task ReviewNeedsItsOwnPermissionAndEveryViewIsRecorded()
    {
        using var f = new MvpFactory(); using var c = f.Client(); var name = "Tarayan " + Guid.NewGuid(); c.DefaultRequestHeaders.Add("Test-Name", name);
        using var admin = f.Client("scan-admin-" + Guid.NewGuid(), true); var id = await Scan(c, 20); var search = "/api/v1/admin/scans?q=" + Uri.EscapeDataString(name);
        foreach (var path in new[] { search, "/api/v1/admin/scans/" + id }) Assert.Equal(HttpStatusCode.Forbidden, (await c.GetAsync(path)).StatusCode);

        // A granted administrator without this permission sees nothing; the other permissions do not open it.
        var limited = "scan-limited-" + Guid.NewGuid(); using var reviewer = f.Client(limited, true); await reviewer.GetAsync("/api/v1/lists");
        async Task Grant(params string[] permissions) => await Sql(f, "INSERT INTO hotcollect.admin_grants(user_id,role,permissions,added_by,changed_by,reason) VALUES(@u,'Admin',@p,'test','test','test') ON CONFLICT(user_id) DO UPDATE SET permissions=@p", ("u", limited), ("p", permissions));
        await Grant(AccessService.Permissions.Where(p => p != "ScansRead").ToArray());
        foreach (var path in new[] { search, "/api/v1/admin/scans/" + id, "/api/v1/ADMIN/Scans/" + id + "/" }) Assert.Equal(HttpStatusCode.Forbidden, (await reviewer.GetAsync(path)).StatusCode);
        await Grant("ScansRead"); Assert.Equal([id], await Ids(reviewer, search)); Assert.Equal(HttpStatusCode.Forbidden, (await reviewer.GetAsync("/api/v1/admin/problem-reports")).StatusCode);

        var text = await admin.GetStringAsync(search); Assert.DoesNotContain(f.UserId, text); Assert.DoesNotContain("\"photos\"", text);
        Task<long> Views() => Count(f, "SELECT count(*) AS n FROM hotcollect.audit WHERE action='scan.view' AND record_id=@id", ("id", id));
        Assert.Equal(0, await Views());
        var detail = await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/scans/" + id); Assert.Single(detail!["photos"]!.AsArray()); Assert.Equal(name, (string)detail["member_name"]!); Assert.DoesNotContain(f.UserId, detail.ToJsonString());
        Assert.Equal(1, await Views());

        // Scans from before the notice stay closed.
        await Sql(f, "UPDATE hotcollect.analyses SET admin_visible=false WHERE id=@id", ("id", id));
        Assert.Empty(await Ids(admin, search)); Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync("/api/v1/admin/scans/" + id)).StatusCode); Assert.Equal(1, await Views());
    }

    [PostgresFact] public async Task ScansExpireAfterThirtyDaysUnlessARequestIsOpen()
    {
        using var f = new MvpFactory(); using var c = f.Client();
        var young = await Scan(c, 30); var old = await Scan(c, 40); var open = await Scan(c, 50); var closed = await Scan(c, 60);
        var requests = new Dictionary<Guid, Guid>();
        foreach (var id in new[] { open, closed }) requests[id] = (Guid)(await (await c.PostAsJsonAsync("/api/v1/verifications", new { analysisId = id, description = "" })).Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        await Sql(f, "UPDATE hotcollect.verifications SET status='Rejected' WHERE id=@id", ("id", requests[closed]));
        await Sql(f, "UPDATE hotcollect.analyses SET created_at=now()-interval '29 days 23 hours' WHERE id=@id", ("id", young));
        await Sql(f, "UPDATE hotcollect.analyses SET created_at=now()-interval '30 days 1 minute' WHERE id=ANY(@ids)", ("ids", new[] { old, open, closed }));
        // Expired scans disappear from the list even before the cleanup has run.
        Assert.Equal(new[] { young, open }.Order(), (await Ids(c, "/api/v1/recognitions")).Order());
        await Purge(f);
        Assert.Equal(0, await Count(f, "SELECT count(*) AS n FROM hotcollect.analyses WHERE id=@id", ("id", old)));
        Assert.Equal(2, await Count(f, "SELECT count(*) AS n FROM hotcollect.analyses WHERE id=ANY(@ids) AND photo_count=1", ("ids", new[] { young, open })));
        Assert.Equal(1, await Count(f, "SELECT count(*) AS n FROM hotcollect.analyses WHERE id=@id AND photos='[]'::jsonb AND result IS NOT NULL", ("id", closed)));
        Assert.Equal(HttpStatusCode.OK, (await c.GetAsync("/api/v1/verifications/" + requests[closed])).StatusCode);
        // The same photo can be scanned again after its record is gone.
        Assert.NotEqual(old, await Scan(c, 40));
    }
}
