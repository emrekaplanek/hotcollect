using System.Security.Claims;
using HotCollect.Domain;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

public sealed record AdEventInput(string Platform, string Placement, string Kind);

/// <summary>Which ads a member sees and how often. Whether real ads may run at all is decided in <see cref="AdPolicy"/>.</summary>
public sealed class AdService(Database database, SettingsService settings, Deployment deployment)
{
    /// <summary>What one signed-in member's page or app needs; null when there is nothing to show them.</summary>
    public async Task<object?> View(ClaimsPrincipal user, string? host, CancellationToken ct)
    {
        if (user.Identity?.IsAuthenticated != true) return null;
        var a = await settings.Ads(ct);
        return AdPolicy.Exempt(a, user.IsInRole("Admin"), user.FindFirstValue("hc:plan") == "Pro") ? null : View(a, deployment.Stage, host);
    }

    /// <summary>Unit identifiers are public by nature, but they are only sent where the real unit may be used.</summary>
    public static object? View(AdSettings a, string stage, string? host)
    {
        var web = AdPolicy.Web(a, stage, host); var android = AdPolicy.App(a, a.Android, stage); var ios = AdPolicy.App(a, a.Ios, stage);
        if (web.Mode == "off" && android.Mode == "off" && ios.Mode == "off") return null;
        static object Units(AdUnits u, AdDecision d) => d.Live
            ? new { mode = d.Mode, u.AppId, u.Banner, u.Native, u.Interstitial }
            : new { mode = d.Mode, appId = "", banner = "", native = "", interstitial = "" };
        return new
        {
            // Apps before 1.4 know only this flag. They show samples while it is true and nothing for an empty unit.
            test = a.TestMode,
            web = new { mode = web.Mode, clientId = web.Live ? a.Web.ClientId : "", slot = web.Live ? a.Web.Slot : "" },
            android = Units(a.Android, android), ios = Units(a.Ios, ios),
            placements = AdPolicy.Placements.ToDictionary(p => p, p => AdPolicy.Placed(a, p)),
            places = AdPolicy.Placements.ToDictionary(p => p, p => a.Places.GetValueOrDefault(p) is { } x ? new { slot = web.Live ? x.Slot : "", minItems = x.MinItems, device = x.Device } : new { slot = "", minItems = 0, device = "all" }),
            fullScreen = new { a.EveryScans, a.MinMinutes, a.PerDay },
        };
    }

    public async Task Count(AdEventInput input, string? host, CancellationToken ct)
    {
        if (input.Platform is not ("web" or "ios" or "android") || !AdPolicy.Placements.Contains(input.Placement) || input.Kind is not ("impression" or "click")) throw new AppError(400, "Reklam bilgisi geçersiz.");
        var a = await settings.Ads(ct);
        // Sample ads would make the numbers meaningless.
        var live = input.Platform == "web" ? AdPolicy.Web(a, deployment.Stage, host) : AdPolicy.App(a, input.Platform == "ios" ? a.Ios : a.Android, deployment.Stage);
        if (!live.Live) return;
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

    /// <summary>
    /// Independent of whether ads run: Google reads ads.txt to review the site, before an ad unit can exist, so the web record needs
    /// only the publisher. The stage and the exact host still apply.
    /// </summary>
    public static string[] Sellers(AdSettings a, bool app, string stage, string? host) => stage != Deployment.ProductionStage || !AdPolicy.Listed(a, host) ? []
        : (app ? new[] { a.Android, a.Ios }.Where(SettingsService.ValidAppUnits).Select(u => u.AppId) : new[] { a.Web }.Where(SettingsService.ValidPublisher).Select(w => w.ClientId))
            .Select(x => System.Text.RegularExpressions.Regex.Match(x, "pub-[0-9]{16}").Value).Distinct().ToArray();

    /// <summary>
    /// ads.txt (this site) and app-ads.txt (the apps whose store page names this site): who may sell the ads. On any other
    /// host the file exists but authorises nobody, so a publisher record can never leak to the test or temporary address.
    /// </summary>
    public async Task<IResult> SellerFile(bool app, HttpContext c, CancellationToken ct)
    {
        var ids = Sellers(await settings.Ads(ct), app, deployment.Stage, c.Request.Host.Host);
        c.Response.Headers.CacheControl = "public, max-age=300"; c.Response.Headers.Vary = "Host";
        return Results.Text(ids.Length == 0 ? "# No advertising sellers are authorised for this host.\n" : string.Concat(ids.Select(x => $"google.com, {x}, DIRECT, f08c47fec0942fa0\n")), "text/plain", System.Text.Encoding.UTF8);
    }
}
