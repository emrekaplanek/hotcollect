namespace HotCollect.Application;

/// <summary><c>live</c>: real ads. <c>test</c>: Google's samples in the apps, a labelled box on the web. <c>off</c>: nothing.</summary>
public sealed record AdDecision(string Mode, IReadOnlyList<string> Reasons) { public bool Live => Mode == "live"; }

/// <summary>
/// The one place that decides whether real ads may run. The session, the page policy, the counters, the seller files and
/// the diagnostics page all ask here. Everything that is missing or invalid counts as "no".
/// </summary>
public static class AdPolicy
{
    public static readonly string[] Placements = ["home", "catalog", "feed", "detail", "collection", "scan"];

    public static AdDecision Web(AdSettings a, string stage, string? host)
    {
        var why = General(a, stage);
        if (!a.Web.Enabled) why.Add("AdSense kapalı.");
        if (!a.Web.ManualAds) why.Add("Elle yerleştirilen reklamlar kapalı; otomatik reklam desteklenmiyor.");
        if (!SettingsService.ValidWebUnit(a.Web)) why.Add("AdSense yayıncı kimliği veya reklam birimi eksik ya da geçersiz.");
        if (!Listed(a, host)) why.Add("Bu alan adı izin verilen reklam alan adları listesinde değil.");
        else if (!a.Domains.Any(d => d.Approved && Deployment.Host(d.Host) == Deployment.Host(host))) why.Add("Bu alan adının Google AdSense onayı henüz işaretlenmedi.");
        if (!a.Web.ConsentReady) why.Add("Google sertifikalı izin aracının (CMP) hazır olduğu işaretlenmedi.");
        if (!Placements.Any(p => Placed(a, p))) why.Add("Açık reklam yeri yok.");
        return Decide(a, why, true);
    }

    /// <summary>The apps have no host name; the build, the store and the platform's own settings take its place.</summary>
    public static AdDecision App(AdSettings a, AdUnits units, string stage)
    {
        var why = General(a, stage);
        if (!units.Enabled) why.Add("Bu platform kapalı.");
        if (!SettingsService.ValidAppUnits(units)) why.Add("AdMob uygulama kimliği veya banner birimi eksik ya da geçersiz.");
        if (!units.StoreReady) why.Add("Uygulamanın mağazada yayında ve AdMob'da onaylı olduğu işaretlenmedi.");
        return Decide(a, why, units.Enabled);
    }

    static List<string> General(AdSettings a, string stage)
    {
        var why = new List<string>();
        if (a.KillSwitch) why.Add("Acil durdurma açık.");
        if (!a.Enabled) why.Add("Reklamlar genel olarak kapalı.");
        if (stage != Deployment.ProductionStage) why.Add("Ortam canlı değil: " + StageName(stage) + ".");
        if (a.TestMode) why.Add("Deneme modu açık.");
        return why;
    }
    static AdDecision Decide(AdSettings a, List<string> why, bool samples) =>
        new(why.Count == 0 ? "live" : a is { Enabled: true, KillSwitch: false, TestMode: true } && samples ? "test" : "off", why);

    public static string StageName(string stage) => stage switch { "production" => "canlı", "test" => "test", "local" => "yerel", "development" => "geliştirme", _ => "belirlenmemiş" };

    /// <summary>Whether a host may publish this site's seller records. Approval comes later: Google reads ads.txt in order to approve.</summary>
    public static bool Listed(AdSettings a, string? host) => Deployment.Host(host) is { } name && !Deployment.TemporaryHosts.Contains(name) && a.Domains.Any(d => Deployment.Host(d.Host) == name);

    public static bool Placed(AdSettings a, string placement) => placement switch
    {
        "home" => a.Home, "catalog" => a.Catalog, "feed" => a.Feed, "detail" => a.Detail, "collection" => a.Collection, "scan" => a.Scan, _ => false,
    };

    /// <summary>Administrators are Pro without paying, so only their own switch applies to them.</summary>
    public static bool Exempt(AdSettings a, bool admin, bool pro) => admin ? a.HideForAdmins : pro && a.HideForPro;
}
