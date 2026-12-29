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

public sealed record AdUnits { public string AppId { get; init; } = ""; public string Banner { get; init; } = ""; public string Interstitial { get; init; } = ""; }
public sealed record WebAds { public string ClientId { get; init; } = ""; public string Slot { get; init; } = ""; }
public sealed record AdSettings
{
    public bool Enabled { get; init; }
    /// <summary>Google's public sample units on phones and a labelled empty box on the web. Real units must never be used while testing.</summary>
    public bool TestMode { get; init; } = true;
    public WebAds Web { get; init; } = new();
    public AdUnits Android { get; init; } = new();
    public AdUnits Ios { get; init; } = new();
    public bool Catalog { get; init; } = true;
    public bool Detail { get; init; } = true;
    public bool Collection { get; init; } = true;
    public bool Scan { get; init; } = true;
    /// <summary>One full-screen ad after this many finished scans; 0 turns it off.</summary>
    public int EveryScans { get; init; } = 3;
    public int MinMinutes { get; init; } = 10;
    public int PerDay { get; init; } = 4;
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
        var n = version == 0
            ? await Database.Execute(db, "INSERT INTO hotcollect.app_settings(key,value,updated_by) VALUES(@k,@v::jsonb,@a) ON CONFLICT DO NOTHING", ct, ("k", key), ("v", JsonSerializer.Serialize(value, Json)), ("a", actor))
            : await Database.Execute(db, "UPDATE hotcollect.app_settings SET value=@v::jsonb,version=version+1,updated_by=@a,updated_at=now() WHERE key=@k AND version=@version", ct, ("k", key), ("v", JsonSerializer.Serialize(value, Json)), ("a", actor), ("version", version));
        if (n == 0) throw new AppError(409, "Ayarlar başka bir yerde değişti; yenile.");
        // The record says who changed which page, never the values: some of them are secrets.
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason) VALUES(@id,@a,@action,@id,'Yönetim panelinden değiştirildi.')", ct, ("id", Guid.NewGuid()), ("a", actor), ("action", action));
        await tx.CommitAsync(ct);
        cache.TryRemove(key, out _);
    }

    public async Task<PricingSettings> Pricing(CancellationToken ct) => (await Read<PricingSettings>("pricing", ct)).Value;
    public async Task<AdSettings> Ads(CancellationToken ct) => (await Read<AdSettings>("ads", ct)).Value;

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

    public Task SaveAds(string actor, SettingsInput<AdSettings> input, CancellationToken ct)
    {
        var a = input.Value; Check(a?.Web is not null && a.Android is not null && a.Ios is not null, "Reklam ayarlarını kontrol et.");
        Check(Matches(a!.Web.ClientId, "ca-pub-[0-9]{16}") && Matches(a.Web.Slot, "[0-9]{6,20}"), "AdSense yayıncı kimliği ca-pub- ile başlayıp 16 rakam, reklam birimi yalnız rakam olmalı.");
        foreach (var units in new[] { a.Android, a.Ios })
            Check(Matches(units.AppId, "ca-app-pub-[0-9]{16}~[0-9]{6,20}") && Matches(units.Banner, "ca-app-pub-[0-9]{16}/[0-9]{6,20}") && Matches(units.Interstitial, "ca-app-pub-[0-9]{16}/[0-9]{6,20}"), "AdMob uygulama kimliğinde ~, reklam birimi kimliğinde / bulunmalı.");
        Check(a.EveryScans is >= 0 and <= 100 && a.MinMinutes is >= 1 and <= 1440 && a.PerDay is >= 0 and <= 50, "Reklam sıklığını kontrol et: en az 1 dakika ara, günde en çok 50.");
        return Write("ads", a, input.Version, actor, "settings.ads", ct);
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
