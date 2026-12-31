using HotCollect.Infrastructure;

namespace HotCollect.Application;

/// <summary>What the visitor allowed. Kept only in their own browser; the server reads it to decide what a page may load.</summary>
public sealed record Consent(bool Analytics, bool Advertising, bool Preferences)
{
    public const string Cookie = "hotcollect.consent";
    /// <summary>Written by the web client as <c>version.analytics.advertising.preferences</c>, for example <c>1.1.0.1</c>. Anything else means no.</summary>
    public static Consent Read(HttpRequest request, int version) =>
        request.Cookies[Cookie]?.Split('.') is [var v, var a, var d, var p] && v == version.ToString(System.Globalization.CultureInfo.InvariantCulture) ? new(a == "1", d == "1", p == "1") : new(false, false, false);
}

/// <summary>The public runtime configuration, the page's script policy and the diagnostics page.</summary>
public sealed class SiteService(Database database, SettingsService settings, Deployment deployment)
{
    /// <summary>One property per kind of address. Only the permanent address in production reaches the permanent property.</summary>
    public static (string Id, string Stream) Measurement(AnalyticsSettings a, SiteSettings site, string stage, string? host) => stage != Deployment.ProductionStage ? (a.TestMeasurementId, "test")
        : site.Domain != "" && Deployment.Host(host) == site.Domain ? (a.MeasurementId, "permanent") : (a.TemporaryMeasurementId, "temporary");

    /// <summary>Public by design: only what every visitor's browser needs. No unit, Firebase or secret value is in it.</summary>
    public async Task<object> Public(string? host, CancellationToken ct)
    {
        var a = await settings.Analytics(ct); var site = await settings.Site(ct); var ads = AdPolicy.Web(await settings.Ads(ct), deployment.Stage, host);
        var (id, stream) = Measurement(a, site, deployment.Stage, host);
        return new
        {
            ads = ads.Mode,
            analytics = a.Enabled && id != "" ? new { measurementId = id, stream, a.Debug, a.Events } : null,
            consentVersion = site.ConsentVersion,
            scanLimit = (await settings.Scans(ct)).BaseLimit,
            site = new { site.Brand, site.Company, site.Address, site.Email, site.Domain, site.LegalReviewed },
        };
    }

    public async Task<bool> MayMeasure(HttpContext c, CancellationToken ct)
    {
        var a = await settings.Analytics(ct); if (!a.Enabled) return false;
        var site = await settings.Site(ct);
        return Measurement(a, site, deployment.Stage, c.Request.Host.Host).Id != "" && Consent.Read(c.Request, site.ConsentVersion).Analytics;
    }

    /// <summary>Works everything out from the stored settings. Nothing is requested from Google, so no ad is ever shown or counted.</summary>
    public async Task<object> Diagnostics(string? host, CancellationToken ct)
    {
        var ads = await settings.Ads(ct); var a = await settings.Analytics(ct); var f = await settings.Firebase(ct); var site = await settings.Site(ct); var stage = deployment.Stage; var name = Deployment.Host(host);
        var web = AdPolicy.Web(ads, stage, host); var (id, stream) = Measurement(a, site, stage, host);
        var seo = await settings.Seo(ct); var closed = SeoPolicy.Closed(seo, site, stage, host);
        static object Row(string key, string label, bool configured, bool active, string state, IEnumerable<string>? reasons = null) => new { key, label, configured, active, state, reasons = reasons ?? [] };
        static string Mode(AdDecision d) => d.Mode switch { "live" => "Gerçek reklam açık", "test" => "Deneme reklamı", _ => "Kapalı" };
        object App(string key, string label, AdUnits u) { var d = AdPolicy.App(ads, u, stage); return Row(key, label, SettingsService.ValidAppUnits(u), d.Live, Mode(d), d.Reasons); }
        object Seller(string key, bool app)
        {
            var n = AdService.Sellers(ads, app, stage, host).Length; var configured = app ? SettingsService.ValidAppUnits(ads.Android) || SettingsService.ValidAppUnits(ads.Ios) : SettingsService.ValidPublisher(ads.Web);
            return Row(key, key == "adsTxt" ? "ads.txt" : "app-ads.txt", configured, n > 0, n > 0 ? n + " yayıncı kaydı yayında" : "Yayıncı kaydı içermiyor", n > 0 ? null : configured ? ["Bu ortam veya alan adı yayıncı kaydı yayınlayamaz."] : ["Geçerli yayıncı kimliği girilmedi."]);
        }
        var approved = ads.Domains.FirstOrDefault(d => d.Host == name)?.Approved == true; var listed = AdPolicy.Listed(ads, host);
        var firebase = new[] { ("Web", f.Web), ("Android", f.Android), ("iPhone", f.Ios) }.Where(x => x.Item2.Enabled && SettingsService.ValidFirebase(x.Item2)).Select(x => x.Item1).ToArray();
        await using var db = await database.Open(ct);
        var versions = await Database.Query(db, "SELECT s.key,s.version,s.updated_at,u.display_name AS updated_by FROM hotcollect.app_settings s LEFT JOIN hotcollect.users u ON u.id=s.updated_by WHERE s.key IN ('ads','analytics','firebase','site','seo') ORDER BY s.updated_at DESC", ct);
        return new
        {
            stage, stageName = AdPolicy.StageName(stage), host = name ?? host, temporaryHost = Deployment.TemporaryHosts.Contains(name),
            rows = new[]
            {
                Row("domain", "Alan adı reklam için izinli", ads.Domains.Length > 0, listed, listed ? "İzinli" : "İzinli değil", listed ? null : [Deployment.TemporaryHosts.Contains(name) ? "Bu adres geçici; hiçbir ayarla izin verilemez." : "Alan adı izin verilenler listesinde değil."]),
                Row("global", "Reklamlar genel olarak", ads.Enabled, ads is { Enabled: true, KillSwitch: false }, ads.KillSwitch ? "Acil durdurma açık" : ads.Enabled ? "Açık" : "Kapalı"),
                Row("approval", "AdSense alan adı onayı", approved, listed && approved, listed && approved ? "Onaylandı olarak işaretli" : "Onay işaretlenmedi", ["Onay durumunu Google'dan otomatik okuyamayız; AdSense hesabında görüp elle işaretlersin."]),
                Row("adsense", "Web reklamları (AdSense)", SettingsService.ValidWebUnit(ads.Web), web.Live, Mode(web), web.Reasons),
                App("admobAndroid", "Android reklamları (AdMob)", ads.Android), App("admobIos", "iPhone reklamları (AdMob)", ads.Ios),
                Row("analytics", "Google Analytics", a.MeasurementId != "" || a.TemporaryMeasurementId != "" || a.TestMeasurementId != "", a.Enabled && id != "", a.Enabled && id != "" ? stream switch { "permanent" => "Kalıcı mülke gönderiyor", "temporary" => "Geçici adres mülküne gönderiyor", _ => "Test mülküne gönderiyor" } : "Kapalı",
                    new[] { a.Enabled ? null : "Analytics kapalı.", id != "" ? null : stream switch { "permanent" => "Kalıcı ölçüm kimliği girilmedi.", "temporary" => "Geçici adresin ölçüm kimliği girilmedi.", _ => "Test ölçüm kimliği girilmedi." } }.OfType<string>()),
                Row("firebase", "Firebase", firebase.Length > 0, false, "Hiçbir uygulamada çalışmıyor", [firebase.Length > 0 && f.Enabled ? "Bilgiler hazır (" + string.Join(", ", firebase) + "). Mobil uygulamaya Firebase eklenip yeniden derlenmesi gerekir." : "Firebase kapalı veya bilgileri eksik."]),
                Row("consent", "Çerez onayı", ads.Web.ConsentReady, true, "Site bandı çalışıyor, sürüm " + site.ConsentVersion, ads.Web.ConsentReady ? null : ["Google sertifikalı izin aracı (CMP) hazır olarak işaretlenmedi; gerçek web reklamı için gerekli."]),
                Row("legal", "Hukuki metinler", site.Company != "" && site.Email != "", site.LegalReviewed, site.LegalReviewed ? "İncelendi" : "Taslak", site.LegalReviewed ? null : ["Şirket bilgileri girilip metinler yetkili biri tarafından incelenmeli."]),
                Row("indexing", "Google'da listelenme", seo.Indexing, closed.Count == 0, closed.Count > 0 ? "Kapalı (noindex)" : seo.Vehicles ? "Açık" : "Açık, araç sayfaları kapalı", closed),
                Seller("adsTxt", false), Seller("appAdsTxt", true),
            },
            versions,
        };
    }

    public async Task<object> History(CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        return await Database.Query(db, "SELECT a.id,a.action,a.reason,a.created_at,u.display_name AS actor_name FROM hotcollect.audit a LEFT JOIN hotcollect.users u ON u.id=a.admin_id WHERE a.action IN ('settings.ads','settings.analytics','settings.firebase','settings.site','settings.seo') ORDER BY a.created_at DESC,a.id LIMIT 50", ct);
    }
}
