using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

public sealed class ProblemReportTests
{
    [PostgresFact] public async Task AReportReachesOnlyAdministratorsAndItsResultReachesTheReporter()
    {
        using var f = new MvpFactory(); using var member = f.Client(); using var admin = f.Client("problem-admin-" + Guid.NewGuid(), true); using var guest = f.CreateClient(); guest.DefaultRequestHeaders.Add("X-HotCollect", "1");
        var text = "Katalog açılmıyor <b>" + Guid.NewGuid() + "</b>";
        Assert.Equal(HttpStatusCode.Unauthorized, (await guest.PostAsJsonAsync("/api/v1/problem-reports", new { message = text })).StatusCode);
        foreach (var bad in new object[] { new { message = "kısa" }, new { message = new string('a', 2001) }, new { message = text, client = "desktop" }, new { message = text, appVersion = new string('1', 41) }, new { } })
            Assert.Equal(HttpStatusCode.BadRequest, (await member.PostAsJsonAsync("/api/v1/problem-reports", bad)).StatusCode);
        var sent = await member.PostAsJsonAsync("/api/v1/problem-reports", new { message = text, client = "ios", appVersion = "1.0.0" }); Assert.Equal(HttpStatusCode.OK, sent.StatusCode);
        var id = (Guid)(await sent.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;

        Assert.Equal(HttpStatusCode.Forbidden, (await member.GetAsync("/api/v1/admin/problem-reports")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await member.PutAsJsonAsync("/api/v1/admin/problem-reports/" + id, new { resolution = "x" })).StatusCode);
        async Task<JsonNode?> Find(string status)
        {
            for (var page = 1; ; page++)
            {
                var data = await admin.GetFromJsonAsync<JsonObject>($"/api/v1/admin/problem-reports?status={status}&page={page}"); var items = data!["items"]!.AsArray();
                if (items.FirstOrDefault(x => (Guid)x!["id"]! == id) is { } found) return found;
                if (items.Count == 0) return null;
            }
        }
        var row = await Find("Open"); Assert.Equal((text, "ios", "1.0.0"), ((string)row!["message"]!, (string)row["client"]!, (string)row["app_version"]!));
        Assert.DoesNotContain(f.UserId, row.ToJsonString());

        Assert.Equal(HttpStatusCode.NoContent, (await admin.PutAsJsonAsync("/api/v1/admin/problem-reports/" + id, new { resolution = "Düzeltildi" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await admin.PutAsJsonAsync("/api/v1/admin/problem-reports/" + id, new { resolution = "Tekrar" })).StatusCode);
        Assert.Null(await Find("Open")); Assert.NotNull(await Find("Resolved"));
        Assert.Contains((await member.GetFromJsonAsync<JsonArray>("/api/v1/notifications"))!, n => ((string)n!["message"]!).Contains("Düzeltildi"));
        await using var db = await f.Services.GetRequiredService<Database>().Open(default);
        var audit = await Database.Query(db, "SELECT row_to_json(a)::text AS line FROM hotcollect.audit a WHERE record_id=@id", default, ("id", id));
        Assert.DoesNotContain("Katalog açılmıyor", (string)Assert.Single(audit)["line"]!);
    }

    [PostgresFact] public async Task ParallelReportsCannotPassTheHourlyLimit()
    {
        using var f = new MvpFactory(); using var member = f.Client(); await member.GetAsync("/api/v1/lists");
        var answers = await Task.WhenAll(Enumerable.Range(0, 8).Select(i => member.PostAsJsonAsync("/api/v1/problem-reports", new { message = "Sentetik sorun bildirimi " + i })));
        Assert.Equal(5, answers.Count(x => x.StatusCode == HttpStatusCode.OK)); Assert.Equal(3, answers.Count(x => x.StatusCode == HttpStatusCode.TooManyRequests));
    }
}
