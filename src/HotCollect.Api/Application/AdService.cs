using HotCollect.Domain;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

public sealed record AdEventInput(string Platform, string Placement, string Kind);

/// <summary>Which ads a Standard member sees and how often. Pro members receive no ad settings at all.</summary>
public sealed class AdService(Database database, SettingsService settings)
{
    /// <summary>Unit identifiers are public by nature: every page and app that shows an ad contains them.</summary>
    public static object? View(AdSettings a) => !a.Enabled ? null : new
    {
        test = a.TestMode, web = a.Web, android = a.Android, ios = a.Ios,
        placements = new { a.Catalog, a.Detail, a.Collection, a.Scan },
        fullScreen = new { a.EveryScans, a.MinMinutes, a.PerDay },
    };
    /// <summary>Google's script may only load where a real web unit can appear.</summary>
    public static bool NeedsGoogleScript(AdSettings a) => a is { Enabled: true, TestMode: false, Web: { ClientId.Length: > 0, Slot.Length: > 0 } };

    public async Task Count(AdEventInput input, CancellationToken ct)
    {
        if (input.Platform is not ("web" or "ios" or "android") || input.Placement is not ("catalog" or "detail" or "collection" or "scan") || input.Kind is not ("impression" or "click")) throw new AppError(400, "Reklam bilgisi geçersiz.");
        var a = await settings.Ads(ct);
        // Sample ads would make the numbers meaningless.
        if (!a.Enabled || a.TestMode) return;
        await using var db = await database.Open(ct); var click = input.Kind == "click";
        await Database.Execute(db, $"INSERT INTO hotcollect.ad_stats(day,platform,placement,impressions,clicks) VALUES({Activity.Today},@p,@l,@i,@c) ON CONFLICT(day,platform,placement) DO UPDATE SET impressions=hotcollect.ad_stats.impressions+@i,clicks=hotcollect.ad_stats.clicks+@c", ct,
            ("p", input.Platform), ("l", input.Placement), ("i", click ? 0L : 1L), ("c", click ? 1L : 0L));
    }

    public async Task<object> Admin(CancellationToken ct)
    {
        var s = await settings.Read<AdSettings>("ads", ct);
        await using var db = await database.Open(ct);
        var days = await Database.Query(db, $"SELECT d.day::date AS day,coalesce(sum(s.impressions),0)::bigint AS impressions,coalesce(sum(s.clicks),0)::bigint AS clicks FROM generate_series({Activity.Today}-29,{Activity.Today},interval '1 day') AS d(day) LEFT JOIN hotcollect.ad_stats s ON s.day=d.day::date GROUP BY d.day ORDER BY d.day", ct);
        var places = await Database.Query(db, $"SELECT platform,placement,sum(impressions)::bigint AS impressions,sum(clicks)::bigint AS clicks FROM hotcollect.ad_stats WHERE day>{Activity.Today}-30 GROUP BY platform,placement ORDER BY platform,placement", ct);
        return new { s.Value, s.Version, s.UpdatedAt, days, places };
    }

    /// <summary>ads.txt and app-ads.txt: tells buyers which publisher may sell this site's and app's ads.</summary>
    public async Task<IResult> SellerFile(bool app, CancellationToken ct)
    {
        var a = await settings.Ads(ct);
        var ids = (app ? new[] { a.Android.AppId, a.Ios.AppId } : [a.Web.ClientId]).Where(x => x != "").Select(x => System.Text.RegularExpressions.Regex.Match(x, "pub-[0-9]{16}").Value).Distinct().ToArray();
        return ids.Length == 0 ? Results.NotFound() : Results.Text(string.Concat(ids.Select(x => $"google.com, {x}, DIRECT, f08c47fec0942fa0\n")), "text/plain");
    }
}
