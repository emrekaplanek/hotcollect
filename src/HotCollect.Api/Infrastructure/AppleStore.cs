using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using HotCollect.Domain;
using Microsoft.AspNetCore.WebUtilities;

namespace HotCollect.Infrastructure;

/// <summary>One purchase as the store itself describes it.</summary>
public sealed record StorePurchase(string Id, string ProductId, Guid? Account, DateTimeOffset Until, bool AutoRenew, bool Active, bool Test, decimal? Amount, string? Currency);

/// <summary>
/// App Store purchases and server notifications are signed by Apple. The signature is checked here against Apple's
/// own root certificate, so no App Store key is needed and a changed or invented purchase is refused.
/// </summary>
public static class AppleStore
{
    static readonly X509Certificate2 AppleRoot = Root();
    static X509Certificate2 Root()
    {
        using var stream = typeof(AppleStore).Assembly.GetManifestResourceStream("HotCollect.AppleRootCA-G3.cer")!;
        using var copy = new MemoryStream(); stream.CopyTo(copy);
        return X509CertificateLoader.LoadCertificate(copy.ToArray());
    }
    static AppError Invalid => new(400, "Satın alma App Store ile doğrulanamadı.");

    public static StorePurchase Purchase(string? signed, string bundleId, string productId, X509Certificate2? root = null)
    {
        var x = Verify(signed, root ?? AppleRoot);
        if (Text(x, "bundleId") != bundleId || Text(x, "productId") != productId || Text(x, "originalTransactionId") is not { } id || Number(x, "expiresDate") is not { } expires) throw Invalid;
        var until = DateTimeOffset.FromUnixTimeMilliseconds(expires);
        return new(id, productId, Guid.TryParse(Text(x, "appAccountToken"), out var account) ? account : null, until, true,
            Number(x, "revocationDate") is null && until > DateTimeOffset.UtcNow, Text(x, "environment") != "Production",
            Number(x, "price") is { } price ? price / 1000m : null, Text(x, "currency"));
    }

    /// <summary>A server notification carries the purchase and its renewal state, each signed again on its own. Null means there is nothing to update.</summary>
    public static StorePurchase? Notification(string? signed, string bundleId, string productId, X509Certificate2? root = null)
    {
        var x = Verify(signed, root ?? AppleRoot);
        if (!x.TryGetProperty("data", out var data) || Text(data, "signedTransactionInfo") is not { } transaction) return null;
        var purchase = Purchase(transaction, bundleId, productId, root);
        var renewal = Text(data, "signedRenewalInfo") is { } info ? Verify(info, root ?? AppleRoot) : (JsonElement?)null;
        // Apple retries a failed card for some days; access continues during the grace period it announces.
        var grace = renewal is { } r && Number(r, "gracePeriodExpiresDate") is { } g ? DateTimeOffset.FromUnixTimeMilliseconds(g) : (DateTimeOffset?)null;
        return purchase with
        {
            AutoRenew = renewal is not { } state || Number(state, "autoRenewStatus") != 0,
            Until = grace > purchase.Until ? grace.Value : purchase.Until,
            Active = purchase.Active || grace > DateTimeOffset.UtcNow && Text(x, "notificationType") is not ("REFUND" or "REVOKE"),
        };
    }

    static JsonElement Verify(string? signed, X509Certificate2 root)
    {
        try
        {
            if (signed is not { Length: > 0 and <= 40_000 }) throw Invalid;
            var parts = signed.Split('.'); if (parts.Length != 3) throw Invalid;
            var header = JsonSerializer.Deserialize<JsonElement>(WebEncoders.Base64UrlDecode(parts[0]));
            var payload = JsonSerializer.Deserialize<JsonElement>(WebEncoders.Base64UrlDecode(parts[1]));
            if (Text(header, "alg") != "ES256" || !header.TryGetProperty("x5c", out var chainData) || chainData.GetArrayLength() != 3) throw Invalid;
            var certificates = chainData.EnumerateArray().Select(c => X509CertificateLoader.LoadCertificate(Convert.FromBase64String(c.GetString()!))).ToArray();
            using var chain = new X509Chain();
            chain.ChainPolicy.TrustMode = X509ChainTrustMode.CustomRootTrust; chain.ChainPolicy.CustomTrustStore.Add(root);
            chain.ChainPolicy.ExtraStore.Add(certificates[1]); chain.ChainPolicy.RevocationMode = X509RevocationMode.NoCheck;
            // A certificate only has to be valid when Apple signed; older purchases stay readable after it expires.
            var signedAt = Number(payload, "signedDate") is { } ms ? DateTimeOffset.FromUnixTimeMilliseconds(ms).UtcDateTime : DateTime.UtcNow;
            chain.ChainPolicy.VerificationTime = signedAt > DateTime.UtcNow ? DateTime.UtcNow : signedAt;
            // Apple's own markers: the leaf signs store receipts, the intermediate belongs to Apple's developer services.
            if (!chain.Build(certificates[0]) || chain.ChainElements.Count != 3
                || !certificates[0].Extensions.Any(e => e.Oid?.Value == "1.2.840.113635.100.6.11.1") || !chain.ChainElements[1].Certificate.Extensions.Any(e => e.Oid?.Value == "1.2.840.113635.100.6.2.1")) throw Invalid;
            using var key = certificates[0].GetECDsaPublicKey() ?? throw Invalid;
            if (!key.VerifyData(Encoding.ASCII.GetBytes(parts[0] + "." + parts[1]), WebEncoders.Base64UrlDecode(parts[2]), HashAlgorithmName.SHA256)) throw Invalid;
            return payload;
        }
        catch (Exception ex) when (ex is FormatException or JsonException or CryptographicException or InvalidOperationException or ArgumentException) { throw Invalid; }
    }
    static string? Text(JsonElement x, string name) => x.ValueKind == JsonValueKind.Object && x.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;
    static long? Number(JsonElement x, string name) => x.ValueKind == JsonValueKind.Object && x.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out var n) ? n : null;
}
