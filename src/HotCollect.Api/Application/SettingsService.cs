using System.Security.Cryptography;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.DataProtection;

namespace HotCollect.Application;

/// <summary>What the pricing page shows. The old price is crossed out only when ShowOldPrice says it really was the previous price.</summary>
public sealed record PricingSettings
{
    public decimal Amount { get; init; } = 250;
    public decimal ListAmount { get; init; } = 350;
    public bool ShowOldPrice { get; init; }
    public string TermsUrl { get; init; } = "";
    public string PrivacyUrl { get; init; } = "";
    /// <summary>Rounded down, so the page never promises more than the real difference.</summary>
    public int Percent() => ListAmount > Amount ? (int)Math.Floor((ListAmount - Amount) / ListAmount * 100) : 0;
}

/// <summary>AdMob settings of one phone platform. The app ID is also built into the app, so changing it here needs a new build.</summary>
public sealed record AdUnits
{
    public bool Enabled { get; init; } = true;
    /// <summary>An administrator confirms that the app is published and approved in AdMob; Google offers no reliable check.</summary>
    public bool StoreReady { get; init; }
    public string AppId { get; init; } = "";
    public string Banner { get; init; } = "";
    public string Native { get; init; } = "";
    public string Interstitial { get; init; } = "";
    /// <summary>Stored for later. No app requests a rewarded ad yet.</summary>
    public string Rewarded { get; init; } = "";
}
public sealed record WebAds
{
    public bool Enabled { get; init; } = true;
    public string ClientId { get; init; } = "";
    public string Slot { get; init; } = "";
    public bool ManualAds { get; init; } = true;
    /// <summary>Always false: Google places automatic ads itself, so the page and member exclusions could not be guaranteed.</summary>
    public bool AutoAds { get; init; }
    /// <summary>An administrator confirms that a Google-certified consent tool is set up for the regions that need one.</summary>
    public bool ConsentReady { get; init; }
}
public sealed record AdDomain { public string Host { get; init; } = ""; public bool Approved { get; init; } }
/// <summary>Rules of one placement. An empty slot means the general web unit.</summary>
public sealed record AdPlace { public string Slot { get; init; } = ""; public int MinItems { get; init; } public string Device { get; init; } = "all"; }
public sealed record AdSettings
{
    public bool Enabled { get; init; }
    /// <summary>Stops every ad on every platform without touching the other settings.</summary>
    public bool KillSwitch { get; init; }
    public bool HideForAdmins { get; init; } = true;
    public bool HideForPro { get; init; } = true;
    /// <summary>Google's public sample units on phones and a labelled empty box on the web. Real units must never be used while testing.</summary>
    public bool TestMode { get; init; } = true;
    public WebAds Web { get; init; } = new();
    public AdUnits Android { get; init; } = new();
    public AdUnits Ios { get; init; } = new();
    /// <summary>The only hosts where real web ads may run. Empty until the permanent domain exists.</summary>
    public AdDomain[] Domains { get; init; } = [];
    public bool Home { get; init; }
    public bool Catalog { get; init; } = true;
    /// <summary>Between the cars of the catalog list.</summary>
    public bool Feed { get; init; }
    public bool Detail { get; init; } = true;
    public bool Collection { get; init; } = true;
    public bool Scan { get; init; } = true;
    public Dictionary<string, AdPlace> Places { get; init; } = [];
    /// <summary>One full-screen ad after this many finished scans; 0 turns it off.</summary>
    public int EveryScans { get; init; } = 3;
    public int MinMinutes { get; init; } = 10;
    public int PerDay { get; init; } = 4;
}

/// <summary>Three separate Google Analytics properties, so test and temporary-address visits never reach the permanent numbers.</summary>
public sealed record AnalyticsSettings
{
    public bool Enabled { get; init; }
    public bool Debug { get; init; }
    /// <summary>Off: only page views are sent.</summary>
    public bool Events { get; init; } = true;
    public string MeasurementId { get; init; } = "";
    public string TemporaryMeasurementId { get; init; } = "";
    public string TestMeasurementId { get; init; } = "";
}
/// <summary>Public Firebase identifiers only. A service account belongs to the deployment's secrets, never here.</summary>
public sealed record FirebaseApp
{
    public bool Enabled { get; init; }
    public string ProjectId { get; init; } = "";
    public string AppId { get; init; } = "";
    public string ApiKey { get; init; } = "";
    public string AuthDomain { get; init; } = "";
    public string StorageBucket { get; init; } = "";
    public string SenderId { get; init; } = "";
    public string MeasurementId { get; init; } = "";
}
public sealed record FirebaseSettings { public bool Enabled { get; init; } public FirebaseApp Web { get; init; } = new(); public FirebaseApp Android { get; init; } = new(); public FirebaseApp Ios { get; init; } = new(); }
/// <summary>Who runs the product and where. The legal pages, analytics and later the search settings read it from here.</summary>
public sealed record SiteSettings
{
    public string Brand { get; init; } = "HotCollect";
    public string Company { get; init; } = "";
    public string Address { get; init; } = "";
    public string Email { get; init; } = "";
    /// <summary>The permanent address, without https. Empty until it has been bought.</summary>
    public string Domain { get; init; } = "";
    /// <summary>A higher number asks every visitor for their cookie choice again.</summary>
    public int ConsentVersion { get; init; } = 1;
    /// <summary>The legal texts have been checked by an authorised person. Until then the pages say that they are drafts.</summary>
    public bool LegalReviewed { get; init; }
}
/// <summary>For later: nothing grants a reward until the server can verify Google's signed callback.</summary>
public sealed record RewardSettings { public string Type { get; init; } = "scan"; public int Amount { get; init; } = 1; public int DailyLimit { get; init; } = 3; public int CooldownMinutes { get; init; } = 30; public bool Android { get; init; } public bool Ios { get; init; } }
public sealed record ScanSettings
{
    /// <summary>AI scans a Standard member gets once, for the lifetime of the account.</summary>
    public int BaseLimit { get; init; } = MembershipService.StandardAiScans;
    /// <summary>Hot Points for one bonus scan. Null: not decided yet, so conversion stays closed.</summary>
    public int? PointsPerScan { get; init; }
    public RewardSettings Reward { get; init; } = new();
}

public sealed record IyzicoSettings { public bool Enabled { get; init; } public bool Sandbox { get; init; } = true; public string PlanCode { get; init; } = ""; public string ApiKey { get; init; } = ""; public string SecretKey { get; init; } = ""; }
public sealed record AppleStoreSettings { public bool Enabled { get; init; } public string BundleId { get; init; } = ""; public string ProductId { get; init; } = ""; }
public sealed record GooglePlaySettings { public bool Enabled { get; init; } public string PackageName { get; init; } = ""; public string ProductId { get; init; } = ""; public string ServiceAccount { get; init; } = ""; }
public sealed record PaymentSettings { public IyzicoSettings Iyzico { get; init; } = new(); public AppleStoreSettings Apple { get; init; } = new(); public GooglePlaySettings Google { get; init; } = new(); }

public sealed record SettingsInput<T>(T Value, int Version);
public sealed record Stored<T>(T Value, int Version, DateTime? UpdatedAt);

/// <summary>Settings an administrator changes at run time. Secrets are encrypted at rest and never sent back.</summary>
public sealed class SettingsService(Database database, IDataProtectionProvider protection, ILogger<SettingsService> log)
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    readonly IDataProtector protector = protection.CreateProtector("HotCollect.Settings.v1");
    // Every page load asks for the ads and the price; a change is visible at once here and within this time on other instances.
    static readonly TimeSpan Fresh = TimeSpan.FromSeconds(30);
    readonly System.Collections.Concurrent.ConcurrentDictionary<string, (DateTime At, object Value)> cache = new();

    public async Task<Stored<T>> Read<T>(string key, CancellationToken ct) where T : new()
    {
        if (cache.TryGetValue(key, out var hit) && hit.At > DateTime.UtcNow - Fresh) return (Stored<T>)hit.Value;
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT value,version,updated_at FROM hotcollect.app_settings WHERE key=@k", ct, ("k", key));
        var stored = rows.Count == 0 ? new Stored<T>(new(), 0, null) : new Stored<T>(((JsonElement)rows[0]["value"]!).Deserialize<T>(Json) ?? new(), (int)rows[0]["version"]!, (DateTime)rows[0]["updated_at"]!);
        cache[key] = (DateTime.UtcNow, stored);
        return stored;
    }

    async Task Write<T>(string key, T value, int version, string actor, string action, CancellationToken ct) where T : new()
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var old = await Database.Query(db, "SELECT value FROM hotcollect.app_settings WHERE key=@k", ct, ("k", key));
        var changed = Changed(old.Count == 0 ? JsonSerializer.SerializeToElement(new T(), Json) : (JsonElement)old[0]["value"]!, JsonSerializer.SerializeToElement(value, Json)).Take(30).ToArray();
        var n = version == 0
            ? await Database.Execute(db, "INSERT INTO hotcollect.app_settings(key,value,updated_by) VALUES(@k,@v::jsonb,@a) ON CONFLICT DO NOTHING", ct, ("k", key), ("v", JsonSerializer.Serialize(value, Json)), ("a", actor))
            : await Database.Execute(db, "UPDATE hotcollect.app_settings SET value=@v::jsonb,version=version+1,updated_by=@a,updated_at=now() WHERE key=@k AND version=@version", ct, ("k", key), ("v", JsonSerializer.Serialize(value, Json)), ("a", actor), ("version", version));
        if (n == 0) throw new AppError(409, "Ayarlar başka bir yerde değişti; yenile.");
        // The record says who changed which fields, never the values: some of them are secrets.
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason) VALUES(@id,@a,@action,@id,@reason)", ct, ("id", Guid.NewGuid()), ("a", actor), ("action", action), ("reason", "Yönetim panelinden değiştirildi" + (changed.Length == 0 ? "." : ": " + string.Join(", ", changed) + ".")));
        await tx.CommitAsync(ct);
        cache.TryRemove(key, out _);
    }

    static IEnumerable<string> Changed(JsonElement before, JsonElement after, string path = "")
    {
        if (before.ValueKind != JsonValueKind.Object || after.ValueKind != JsonValueKind.Object) { if (before.GetRawText() != after.GetRawText()) yield return path; yield break; }
        foreach (var p in after.EnumerateObject())
            // A field an older version did not store yet counts as changed only when its value matters.
            if (before.TryGetProperty(p.Name, out var b)) foreach (var name in Changed(b, p.Value, path + (path == "" ? "" : ".") + p.Name)) yield return name;
            else if (p.Value.ValueKind is JsonValueKind.True) yield return path + (path == "" ? "" : ".") + p.Name;
    }

    /// <summary>For settings that must fail closed: an unreadable record counts as the defaults, which switch everything off.</summary>
    async Task<T> Safe<T>(string key, CancellationToken ct) where T : new()
    {
        try { return (await Read<T>(key, ct)).Value; }
        catch (JsonException) { log.LogError("The stored {Key} settings cannot be read; safe defaults are used", key); return new(); }
    }
    public Task<AnalyticsSettings> Analytics(CancellationToken ct) => Safe<AnalyticsSettings>("analytics", ct);
    public Task<FirebaseSettings> Firebase(CancellationToken ct) => Safe<FirebaseSettings>("firebase", ct);
    public Task<SiteSettings> Site(CancellationToken ct) => Safe<SiteSettings>("site", ct);
    public Task<SeoSettings> Seo(CancellationToken ct) => Safe<SeoSettings>("seo", ct);
    public Task SaveSeo(string actor, SettingsInput<SeoSettings> input, CancellationToken ct)
    {
        var s = input.Value; Check(s is { Templates: not null, Overrides: not null, Aliases: not null, Verification: not null }, "SEO ayarlarını kontrol et.");
        Check(Matches(s!.Verification, "[A-Za-z0-9_-]{20,100}"), "Search Console doğrulama kodunu kontrol et; yalnız content değerini yaz.");
        Check(s.Templates.Count <= 60 && s.Overrides.Length <= 500 && s.Aliases.Length <= 1000, "Çok fazla kayıt var.");
        foreach (var (key, text) in s.Templates)
        {
            Check(PublicTexts.Templates.ContainsKey(key) && text is { Title.Length: <= 200, Description.Length: <= 400 }, "Bilinmeyen veya çok uzun şablon: " + key);
            var unknown = PublicTexts.Unknown(key, text!.Title + text.Description); Check(unknown is null, $"{key} şablonunda bilinmeyen alan: {unknown}");
        }
        Check(s.Overrides.All(o => o is { Title.Length: <= 200, Description.Length: <= 400, Path.Length: <= 300 } && System.Text.RegularExpressions.Regex.IsMatch(o.Path, "\\A/(tr|en)(/[a-z0-9/-]*)?\\z")), "Sayfa adresi /tr/ veya /en/ ile başlamalı.");
        Check(s.Overrides.Select(o => o.Path).Distinct().Count() == s.Overrides.Length, "Aynı sayfa iki kez yazılmış.");
        Check(s.Aliases.All(a => a is { Kind: "car" or "brand" or "series" } && a.From != a.To && a.From.Length <= 90 && a.To.Length <= 90 && Slugs.Of(a.From) == a.From && Slugs.Of(a.To) == a.To && a.From != "" && a.To != ""), "Eşleştirmede adres adlarını küçük harf ve tireyle yaz.");
        // One step only: a chain or a loop would send visitors in circles.
        Check(!s.Aliases.Any(a => s.Aliases.Any(b => b.Kind == a.Kind && b.From == a.To)), "Bir eşleştirmenin hedefi başka bir eşleştirmede değiştirilemez.");
        Check(s.Aliases.Select(a => a.Kind + ":" + a.From).Distinct().Count() == s.Aliases.Length, "Aynı ad iki kez eşleştirilmiş.");
        return Write("seo", s with { Templates = s.Templates.Where(t => t.Value.Title != "" || t.Value.Description != "").ToDictionary() }, input.Version, actor, "settings.seo", ct);
    }
    public async Task<ScanSettings> Scans(CancellationToken ct) => (await Read<ScanSettings>("scans", ct)).Value;

    public async Task<PricingSettings> Pricing(CancellationToken ct) => (await Read<PricingSettings>("pricing", ct)).Value;
    public Task<AdSettings> Ads(CancellationToken ct) => Safe<AdSettings>("ads", ct);

    static void Check([System.Diagnostics.CodeAnalysis.DoesNotReturnIf(false)] bool valid, string message) { if (!valid) throw new AppError(400, message); }
    static bool Matches(string? value, string pattern) => value is not null && (value == "" || System.Text.RegularExpressions.Regex.IsMatch(value, "\\A(?:" + pattern + ")\\z"));
    static bool Link(string? value) => value == "" || value is { Length: <= 300 } && Uri.TryCreate(value, UriKind.Absolute, out var u) && u.Scheme == "https";

    public Task SavePricing(string actor, SettingsInput<PricingSettings> input, CancellationToken ct)
    {
        var p = input.Value; Check(p is not null, "Fiyat bilgilerini kontrol et.");
        Check(p!.Amount is > 0 and <= 100000 && p.ListAmount >= p.Amount && p.ListAmount <= 100000 && decimal.Round(p.Amount, 2) == p.Amount && decimal.Round(p.ListAmount, 2) == p.ListAmount, "Fiyat 0'dan büyük olmalı; normal fiyat indirimli fiyattan küçük olamaz.");
        Check(Link(p.TermsUrl) && Link(p.PrivacyUrl), "Sözleşme ve gizlilik adresleri https ile başlamalı.");
        return Write("pricing", p, input.Version, actor, "settings.pricing", ct);
    }

    const string Client = "ca-pub-[0-9]{16}", Slot = "[0-9]{6,20}", App = "ca-app-pub-[0-9]{16}~[0-9]{6,20}", Unit = "ca-app-pub-[0-9]{16}/[0-9]{6,20}";
    // Google's own sample publisher; its units earn nothing and must not count as a real configuration.
    const string Sample = "3940256099942544";
    static bool Real(string? value, string pattern) => value is { Length: > 0 } && Matches(value, pattern) && !value.Contains(Sample, StringComparison.Ordinal);
    public static bool ValidPublisher(WebAds w) => Real(w.ClientId, Client);
    public static bool ValidWebUnit(WebAds w) => ValidPublisher(w) && Real(w.Slot, Slot);
    public static bool ValidAppUnits(AdUnits u) => Real(u.AppId, App) && Real(u.Banner, Unit);

    public Task SaveAds(string actor, SettingsInput<AdSettings> input, CancellationToken ct)
    {
        var a = input.Value; Check(a?.Web is not null && a.Android is not null && a.Ios is not null && a.Domains is not null && a.Places is not null, "Reklam ayarlarını kontrol et.");
        Check(Matches(a!.Web.ClientId, Client) && Matches(a.Web.Slot, Slot), "AdSense yayıncı kimliği ca-pub- ile başlayıp 16 rakam, reklam birimi yalnız rakam olmalı.");
        Check(!a.Web.AutoAds, "Otomatik reklamlar açılamaz: yönetici, Pro üye ve sayfa istisnaları garanti edilemiyor.");
        foreach (var units in new[] { a.Android, a.Ios })
            Check(Matches(units.AppId, App) && new[] { units.Banner, units.Native, units.Interstitial, units.Rewarded }.All(x => Matches(x, Unit)), "AdMob uygulama kimliğinde ~, reklam birimi kimliğinde / bulunmalı.");
        Check(a.EveryScans is >= 0 and <= 100 && a.MinMinutes is >= 1 and <= 1440 && a.PerDay is >= 0 and <= 50, "Reklam sıklığını kontrol et: en az 1 dakika ara, günde en çok 50.");
        Check(a.Domains.Length <= 20 && a.Domains.All(d => Deployment.Host(d?.Host) is not null), "Alan adını https:// ve / olmadan yaz: ornek.com");
        Check(!a.Domains.Any(d => Deployment.TemporaryHosts.Contains(Deployment.Host(d.Host))), "Geçici adreslerde gerçek reklam gösterilemez; bu alan adı eklenemez.");
        Check(a.Places.All(p => AdPolicy.Placements.Contains(p.Key) && p.Value is { MinItems: >= 0 and <= 100, Device: "all" or "desktop" or "mobile" } && Matches(p.Value.Slot, Slot)), "Reklam yerlerinin kurallarını kontrol et.");
        a = a with { Domains = a.Domains.Select(d => d with { Host = Deployment.Host(d.Host)! }).GroupBy(d => d.Host).Select(g => g.Last()).ToArray() };
        return Write("ads", a, input.Version, actor, "settings.ads", ct);
    }

    public Task SaveAnalytics(string actor, SettingsInput<AnalyticsSettings> input, CancellationToken ct)
    {
        var a = input.Value; Check(a is not null, "Analytics ayarlarını kontrol et.");
        var ids = new[] { a!.MeasurementId, a.TemporaryMeasurementId, a.TestMeasurementId };
        Check(ids.All(x => Matches(x, "G-[A-Z0-9]{4,20}")), "Ölçüm kimliği G- ile başlamalı; büyük harf ve rakam içermeli.");
        Check(ids.Where(x => x != "").Distinct().Count() == ids.Count(x => x != ""), "Kalıcı, geçici ve test ölçüm kimlikleri birbirinden farklı olmalı; yoksa veriler karışır.");
        return Write("analytics", a, input.Version, actor, "settings.analytics", ct);
    }

    public static bool ValidFirebase(FirebaseApp a) => a is { ProjectId.Length: > 0, AppId.Length: > 0, ApiKey.Length: > 0, SenderId.Length: > 0 };
    public Task SaveFirebase(string actor, SettingsInput<FirebaseSettings> input, CancellationToken ct)
    {
        var f = input.Value; Check(f?.Web is not null && f.Android is not null && f.Ios is not null, "Firebase ayarlarını kontrol et.");
        foreach (var (a, kind) in new[] { (f!.Web, "web"), (f.Android, "android"), (f.Ios, "ios") })
        {
            // The strict shapes also refuse a pasted service account or private key.
            Check(Matches(a.ProjectId, "[a-z][a-z0-9-]{4,29}") && Matches(a.AppId, "[0-9]+:[0-9]+:" + kind + ":[0-9a-f]+") && Matches(a.ApiKey, "AIza[0-9A-Za-z_-]{35}") && Matches(a.SenderId, "[0-9]{6,20}"), "Firebase proje kimliği, uygulama kimliği, API anahtarı veya gönderen numarası geçersiz. Özel anahtar ya da hizmet hesabı buraya yazılmaz.");
            Check(new[] { a.AuthDomain, a.StorageBucket }.All(x => x == "" || Deployment.Host(x) is not null) && Matches(a.MeasurementId, "G-[A-Z0-9]{4,20}"), "Firebase alan adlarını https:// olmadan yaz; ölçüm kimliği G- ile başlamalı.");
            Check(!a.Enabled || ValidFirebase(a), "Bir platformu açmak için proje kimliği, uygulama kimliği, API anahtarı ve gönderen numarası gerekli.");
        }
        return Write("firebase", f, input.Version, actor, "settings.firebase", ct);
    }

    public Task SaveSite(string actor, SettingsInput<SiteSettings> input, CancellationToken ct)
    {
        var s = input.Value; Check(s is not null, "Marka ve iletişim bilgilerini kontrol et.");
        Check(s!.Brand is { Length: > 0 and <= 80 } && s.Company is { Length: <= 200 } && s.Address is { Length: <= 500 } && s.Email is { Length: <= 200 }, "Marka adı gerekli; metinler çok uzun olmamalı.");
        Check(Matches(s.Email, "[^@\\s]+@[^@\\s]+\\.[^@\\s]+"), "İletişim e-postasını kontrol et.");
        Check(s.Domain == "" || Deployment.Host(s.Domain) is { } host && !Deployment.TemporaryHosts.Contains(host), "Kalıcı alan adını https:// olmadan yaz; geçici adresler kalıcı alan adı olamaz.");
        Check(s.ConsentVersion is >= 1 and <= 10000, "Onay sürümü 1 veya daha büyük olmalı.");
        Check(!s.LegalReviewed || s.Company != "" && s.Email != "" && s.Address != "", "Metinleri onaylamadan önce şirket adı, adres ve iletişim e-postasını doldur.");
        return Write("site", s with { Domain = Deployment.Host(s.Domain) ?? "" }, input.Version, actor, "settings.site", ct);
    }

    public Task SaveScans(string actor, SettingsInput<ScanSettings> input, CancellationToken ct)
    {
        var s = input.Value; Check(s?.Reward is not null, "Tarama ayarlarını kontrol et.");
        Check(s!.BaseLimit is >= 0 and <= 1000, "Genel tarama hakkı 0 ile 1000 arasında olmalı.");
        Check(s.PointsPerScan is null or >= 1 and <= 100000, "Dönüşüm oranı en az 1 Hot Point olmalı; kapatmak için boş bırak.");
        Check(s.Reward is { Type: "scan" or "point", Amount: >= 1 and <= 100, DailyLimit: >= 1 and <= 50, CooldownMinutes: >= 1 and <= 1440 }, "Ödül kurallarını kontrol et.");
        Check(!s.Reward.Android && !s.Reward.Ios, "Ödüllü reklamlar, Google'ın sunucu doğrulaması eklenene kadar açılamaz.");
        return Write("scans", s, input.Version, actor, "settings.scans", ct);
    }

    public async Task SavePayments(string actor, SettingsInput<PaymentSettings> input, CancellationToken ct)
    {
        var p = input.Value; Check(p?.Iyzico is not null && p.Apple is not null && p.Google is not null, "Ödeme ayarlarını kontrol et.");
        var old = (await Read<PaymentSettings>("payments", ct)).Value;
        // An empty secret field means "keep the stored one": the page never receives the current value.
        string Secret(string? value, string stored)
        {
            if (string.IsNullOrWhiteSpace(value)) return stored;
            Check(value.Length <= 8000, "Anahtar beklenenden uzun."); return protector.Protect(value.Trim());
        }
        if (!string.IsNullOrWhiteSpace(p!.Google.ServiceAccount)) Check(GooglePlay.ValidAccount(p.Google.ServiceAccount), "Google hizmet hesabı dosyası geçersiz. JSON dosyasının tamamını yapıştır.");
        Check(Matches(p.Iyzico.PlanCode, "[0-9a-fA-F-]{20,60}"), "iyzico ödeme planı kodunu kontrol et.");
        Check(new[] { p.Apple.BundleId, p.Apple.ProductId, p.Google.PackageName, p.Google.ProductId }.All(x => Matches(x, "[A-Za-z0-9._-]{1,150}")), "Mağaza kimliklerinde yalnız harf, rakam, nokta, tire ve alt çizgi olabilir.");
        var next = new PaymentSettings
        {
            Iyzico = p.Iyzico with { ApiKey = Secret(p.Iyzico.ApiKey, old.Iyzico.ApiKey), SecretKey = Secret(p.Iyzico.SecretKey, old.Iyzico.SecretKey) },
            Apple = p.Apple, Google = p.Google with { ServiceAccount = Secret(p.Google.ServiceAccount, old.Google.ServiceAccount) },
        };
        Check(!next.Iyzico.Enabled || next.Iyzico is { PlanCode.Length: > 0, ApiKey.Length: > 0, SecretKey.Length: > 0 }, "Web ödemesini açmak için API anahtarı, gizli anahtar ve ödeme planı kodu gerekli.");
        Check(!next.Iyzico.Enabled || (await Pricing(ct)).TermsUrl != "", "Web ödemesini açmadan önce fiyat ayarlarına sözleşme sayfasının adresini yaz.");
        Check(!next.Apple.Enabled || next.Apple is { BundleId.Length: > 0, ProductId.Length: > 0 }, "App Store ödemesi için paket ve ürün kimliği gerekli.");
        Check(!next.Google.Enabled || next.Google is { PackageName.Length: > 0, ProductId.Length: > 0, ServiceAccount.Length: > 0 }, "Google Play ödemesi için paket adı, ürün kimliği ve hizmet hesabı gerekli.");
        await Write("payments", next, input.Version, actor, "settings.payments", ct);
    }

    /// <summary>For the server's own calls. A secret that can no longer be read counts as missing, so payments stop instead of failing oddly.</summary>
    public async Task<PaymentSettings> Payments(CancellationToken ct)
    {
        var p = (await Read<PaymentSettings>("payments", ct)).Value;
        string Open(string value)
        {
            if (value == "") return "";
            try { return protector.Unprotect(value); }
            catch (CryptographicException) { log.LogError("A payment secret cannot be decrypted; it must be entered again"); return ""; }
        }
        string api = Open(p.Iyzico.ApiKey), secret = Open(p.Iyzico.SecretKey), account = Open(p.Google.ServiceAccount);
        return p with
        {
            Iyzico = p.Iyzico with { ApiKey = api, SecretKey = secret, Enabled = p.Iyzico.Enabled && api != "" && secret != "" },
            Google = p.Google with { ServiceAccount = account, Enabled = p.Google.Enabled && account != "" },
        };
    }

    /// <summary>For the admin page: says which secrets exist, without the secrets.</summary>
    public async Task<object> PaymentsForAdmin(CancellationToken ct)
    {
        var s = await Read<PaymentSettings>("payments", ct); var p = s.Value;
        return new
        {
            value = new PaymentSettings { Iyzico = p.Iyzico with { ApiKey = "", SecretKey = "" }, Apple = p.Apple, Google = p.Google with { ServiceAccount = "" } },
            saved = new { apiKey = p.Iyzico.ApiKey != "", secretKey = p.Iyzico.SecretKey != "", serviceAccount = p.Google.ServiceAccount != "" },
            s.Version, s.UpdatedAt,
        };
    }
}
