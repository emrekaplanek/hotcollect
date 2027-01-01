using System.Collections;
using System.Security.Claims;

namespace HotCollect.Application;

/// <summary>One stored key. A secret never carries its value; <c>Tail</c> is its last four characters, where that helps to recognise the key on the provider's page.</summary>
public sealed record KeyRow(string Group, string Name, bool Set, bool Secret, string? Value, string? Tail = null, bool Optional = false);

/// <summary>Read-only list of everything entered in the admin screens and in the server's environment.</summary>
public sealed class KeyOverview(IConfiguration config, SettingsService settings, Deployment deployment)
{
    enum Kind { Open, Secret, Recognisable, Personal }
    // Group, names and how much may be shown. Names use the environment spelling.
    static readonly (string Group, Kind Kind, bool Optional, string[] Names)[] Known =
    [
        ("google", Kind.Open, false, ["Authentication__Google__Enabled", "Authentication__Google__ClientId"]),
        ("google", Kind.Recognisable, false, ["Authentication__Google__ClientSecret"]),
        ("apple", Kind.Open, false, ["Authentication__Apple__Enabled", "Authentication__Apple__ClientId", "Authentication__Apple__TeamId", "Authentication__Apple__KeyId"]),
        ("apple", Kind.Secret, false, ["Authentication__Apple__PrivateKey"]),
        ("gemini", Kind.Recognisable, false, ["Gemini__ApiKey"]),
        ("gemini", Kind.Open, true, ["Gemini__Model", "Gemini__Tier", "Gemini__MockEnabled", "Gemini__ProductionTermsReviewed", "Gemini__FreeTrialAccepted", "Gemini__DailyUserLimit", "Gemini__MinuteUserLimit", "Gemini__DailyAdminLimit"]),
        ("admins", Kind.Personal, false, ["Authentication__OwnerAdminEmail", "Authentication__AdminEmails"]),
        ("admins", Kind.Personal, true, ["Authentication__AdminUserIds", "Development__ProfileOwnerEmail"]),
        ("server", Kind.Secret, false, ["ConnectionStrings__Catalog", "DataProtection__KeySecret"]),
        ("server", Kind.Open, true, ["Deployment__Stage", "ASPNETCORE_ENVIRONMENT", "AllowedHosts", "TrustedProxies", "Database__AutoMigrate", "Development__LoginEnabled", "DataDirectory", "LocalImages__Directory", "LocalImages__Router"]),
        ("limits", Kind.Open, true, ["Community__RequestsPerMinute", "Community__PostsPerHour", "Community__ReportsPerHour", "Community__SocialTargetsPerHour", "Photos__UserQuotaMb", "RateLimits__UserPerMinute", "RateLimits__AnonymousPerMinute", "RateLimits__ConcurrentWrites",
            "Matcher__MinimumScore", "Matcher__Weights__sku", "Matcher__Weights__title", "Matcher__Weights__oem", "Matcher__Weights__release_year", "Matcher__Weights__series_name", "Matcher__Weights__body_color", "Matcher__Weights__wheel_types"]),
    ];
    static readonly HashSet<string> Names = Known.SelectMany(k => k.Names).ToHashSet(StringComparer.OrdinalIgnoreCase);

    public async Task<object> List(ClaimsPrincipal actor, CancellationToken ct)
    {
        AccessService.Require(actor, "SettingsManage");
        var people = actor.IsInRole("Owner") || actor.HasClaim("hc:permission", "AdminsRead");
        return new { stage = deployment.Stage, panel = await Panel(ct), environment = Server(config, Environment.GetEnvironmentVariables(), people) };
    }

    static KeyRow Open(string group, string name, string? value, bool optional = false) => string.IsNullOrWhiteSpace(value) ? new(group, name, false, false, null, null, optional) : new(group, name, true, false, value, null, optional);
    static KeyRow Hidden(string group, string name, string? value, bool tail = false, bool optional = false) =>
        string.IsNullOrWhiteSpace(value) ? new(group, name, false, true, null, null, optional) : new(group, name, true, true, null, tail && value.Trim() is { Length: >= 20 } v ? v[^4..] : null, optional);

    public static KeyRow[] Server(IConfiguration config, IDictionary variables, bool people)
    {
        var rows = new List<KeyRow>();
        foreach (var (group, kind, optional, names) in Known)
            foreach (var name in names)
            {
                var value = config[name.Replace("__", ":", StringComparison.Ordinal)];
                rows.Add(kind == Kind.Open || kind == Kind.Personal && people ? Open(group, name, value, optional) : Hidden(group, name, value, kind == Kind.Recognisable, optional));
            }
        // A setting this list does not know could be a secret, so only its name is shown.
        foreach (var name in variables.Keys.OfType<string>().Where(n => n.Contains("__", StringComparison.Ordinal) && !n.StartsWith("__", StringComparison.Ordinal) && !Names.Contains(n)).Order(StringComparer.Ordinal))
            rows.Add(Hidden("other", name, variables[name] as string));
        return [.. rows];
    }

    async Task<KeyRow[]> Panel(CancellationToken ct)
    {
        var ads = await settings.Ads(ct); var a = await settings.Analytics(ct); var f = await settings.Firebase(ct); var pay = await settings.Payments(ct);
        var rows = new List<KeyRow> { Open("adsense", "web.clientId", ads.Web.ClientId), Open("adsense", "web.slot", ads.Web.Slot) };
        // An empty place uses the general unit, so only the filled ones are keys of their own.
        foreach (var (place, rule) in ads.Places.Where(p => p.Value.Slot != "")) rows.Add(Open("adsense", $"places.{place}.slot", rule.Slot));
        foreach (var (platform, u) in new[] { ("android", ads.Android), ("ios", ads.Ios) })
            rows.AddRange([Open("admob", platform + ".appId", u.AppId), Open("admob", platform + ".banner", u.Banner), Open("admob", platform + ".interstitial", u.Interstitial), Open("admob", platform + ".native", u.Native, true), Open("admob", platform + ".rewarded", u.Rewarded, true)]);
        rows.AddRange([Open("analytics", "measurementId", a.MeasurementId), Open("analytics", "temporaryMeasurementId", a.TemporaryMeasurementId, true), Open("analytics", "testMeasurementId", a.TestMeasurementId, true)]);
        // Firebase client keys only name the project and are built into every app; Google does not treat them as secrets.
        foreach (var (platform, app) in new[] { ("android", f.Android), ("ios", f.Ios), ("web", f.Web) })
            rows.AddRange([Open("firebase", platform + ".projectId", app.ProjectId), Open("firebase", platform + ".appId", app.AppId), Open("firebase", platform + ".apiKey", app.ApiKey), Open("firebase", platform + ".senderId", app.SenderId),
                Open("firebase", platform + ".authDomain", app.AuthDomain, true), Open("firebase", platform + ".storageBucket", app.StorageBucket, true), Open("firebase", platform + ".measurementId", app.MeasurementId, true)]);
        rows.Add(Open("searchConsole", "verification", (await settings.Seo(ct)).Verification, true)); rows.Add(Open("site", "domain", (await settings.Site(ct)).Domain));
        rows.AddRange([Open("payments", "iyzico.planCode", pay.Iyzico.PlanCode), Hidden("payments", "iyzico.apiKey", pay.Iyzico.ApiKey, true), Hidden("payments", "iyzico.secretKey", pay.Iyzico.SecretKey),
            Open("payments", "apple.bundleId", pay.Apple.BundleId), Open("payments", "apple.productId", pay.Apple.ProductId),
            Open("payments", "google.packageName", pay.Google.PackageName), Open("payments", "google.productId", pay.Google.ProductId), Hidden("payments", "google.serviceAccount", pay.Google.ServiceAccount)]);
        return [.. rows];
    }
}
