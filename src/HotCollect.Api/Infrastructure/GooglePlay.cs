using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HotCollect.Application;
using HotCollect.Domain;
using Microsoft.AspNetCore.WebUtilities;

namespace HotCollect.Infrastructure;

/// <summary>Asks the Google Play Developer API about a purchase. The purchase token from the phone proves nothing by itself.</summary>
public sealed class GooglePlay(IHttpClientFactory http, ILogger<GooglePlay> log)
{
    public const string Client = "google-play";
    const string TokenUrl = "https://oauth2.googleapis.com/token";

    public static bool ValidAccount(string json)
    {
        try { var x = JsonSerializer.Deserialize<JsonElement>(json); using var key = RSA.Create(); key.ImportFromPem(x.GetProperty("private_key").GetString()); return x.GetProperty("client_email").GetString() is { Length: > 0 }; }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException or ArgumentException or CryptographicException) { return false; }
    }

    async Task<string> AccessToken(HttpClient client, string account, CancellationToken ct)
    {
        static string Part(object value) => WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(value));
        var x = JsonSerializer.Deserialize<JsonElement>(account); using var key = RSA.Create(); key.ImportFromPem(x.GetProperty("private_key").GetString());
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        // The token address is fixed here; the one inside the pasted file is not followed.
        var body = Part(new { alg = "RS256", typ = "JWT" }) + "." + Part(new { iss = x.GetProperty("client_email").GetString(), scope = "https://www.googleapis.com/auth/androidpublisher", aud = TokenUrl, iat = now, exp = now + 600 });
        var assertion = body + "." + WebEncoders.Base64UrlEncode(key.SignData(Encoding.ASCII.GetBytes(body), HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1));
        using var response = await client.PostAsync(TokenUrl, new FormUrlEncodedContent(new Dictionary<string, string> { ["grant_type"] = "urn:ietf:params:oauth:grant-type:jwt-bearer", ["assertion"] = assertion }), ct);
        if (!response.IsSuccessStatusCode) { log.LogWarning("Google Play sign-in refused status={Status}", (int)response.StatusCode); throw new AppError(503, "Google Play doğrulaması şu anda yapılamıyor."); }
        return (await response.Content.ReadFromJsonAsync<JsonElement>(ct)).GetProperty("access_token").GetString()!;
    }

    public async Task<StorePurchase> Purchase(string? token, GooglePlaySettings settings, CancellationToken ct)
    {
        if (token is not { Length: > 0 and <= 4000 }) throw new AppError(400, "Satın alma bilgisi geçersiz.");
        try
        {
            using var client = http.CreateClient(Client);
            using var request = new HttpRequestMessage(HttpMethod.Get, $"https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{Uri.EscapeDataString(settings.PackageName)}/purchases/subscriptionsv2/tokens/{Uri.EscapeDataString(token)}");
            request.Headers.Authorization = new("Bearer", await AccessToken(client, settings.ServiceAccount, ct));
            using var response = await client.SendAsync(request, ct);
            if (response.StatusCode is HttpStatusCode.BadRequest or HttpStatusCode.NotFound or HttpStatusCode.Gone) throw new AppError(400, "Satın alma Google Play ile doğrulanamadı.");
            if (!response.IsSuccessStatusCode) { log.LogWarning("Google Play lookup refused status={Status}", (int)response.StatusCode); throw new AppError(503, "Google Play doğrulaması şu anda yapılamıyor."); }
            return Parse(token, await response.Content.ReadFromJsonAsync<JsonElement>(ct), settings.ProductId);
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or KeyNotFoundException or InvalidOperationException or CryptographicException || ex is TaskCanceledException && !ct.IsCancellationRequested) { throw new AppError(503, "Google Play doğrulaması şu anda yapılamıyor."); }
    }

    public static StorePurchase Parse(string token, JsonElement x, string productId)
    {
        var line = x.GetProperty("lineItems").EnumerateArray().FirstOrDefault(l => l.GetProperty("productId").GetString() == productId);
        if (line.ValueKind == JsonValueKind.Undefined) throw new AppError(400, "Satın alma Google Play ile doğrulanamadı.");
        var until = line.TryGetProperty("expiryTime", out var e) && e.TryGetDateTimeOffset(out var end) ? end : DateTimeOffset.UnixEpoch;
        // Cancelled means "will not renew": the paid time still belongs to the member.
        var active = x.GetProperty("subscriptionState").GetString() is "SUBSCRIPTION_STATE_ACTIVE" or "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" or "SUBSCRIPTION_STATE_CANCELED" && until > DateTimeOffset.UtcNow;
        var plan = line.TryGetProperty("autoRenewingPlan", out var p) ? p : default;
        decimal? amount = null; string? currency = null;
        if (plan.ValueKind == JsonValueKind.Object && plan.TryGetProperty("recurringPrice", out var price))
        {
            currency = price.TryGetProperty("currencyCode", out var c) ? c.GetString() : null;
            amount = (price.TryGetProperty("units", out var u) && long.TryParse(u.GetString(), out var units) ? units : 0) + (price.TryGetProperty("nanos", out var n) ? n.GetInt32() / 1_000_000_000m : 0);
        }
        var account = x.TryGetProperty("externalAccountIdentifiers", out var ids) && ids.TryGetProperty("obfuscatedExternalAccountId", out var a) && Guid.TryParse(a.GetString(), out var id) ? id : (Guid?)null;
        return new(token, productId, account, until, plan.ValueKind == JsonValueKind.Object && plan.TryGetProperty("autoRenewEnabled", out var r) && r.ValueKind == JsonValueKind.True, active, x.TryGetProperty("testPurchase", out _), amount, currency);
    }
}
