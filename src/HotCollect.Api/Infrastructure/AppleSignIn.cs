using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HotCollect.Domain;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;

namespace HotCollect.Infrastructure;

public record AppleSignInInput(string? Code, string? Nonce, string? Name);

/// <summary>
/// Sign in with Apple for the iOS app. The app sends Apple's one-time code; the identity comes only from Apple's
/// own answer to this server. Apple accounts are separate accounts and are never joined to Google ones by e-mail.
/// </summary>
public sealed class AppleSignIn(IConfiguration config, IHttpClientFactory http, Database database, IDataProtectionProvider protection, MobileAuth mobile, ILogger<AppleSignIn> logger)
{
    public const string Client = "apple", Issuer = "https://appleid.apple.com";
    readonly IDataProtector protector = protection.CreateProtector("HotCollect.AppleToken.v1");
    string Setting(string name) => config["Authentication:Apple:" + name] ?? "";

    public static bool IsConfigured(IConfiguration config) => config.GetValue<bool>("Authentication:Apple:Enabled") &&
        new[] { "ClientId", "TeamId", "KeyId", "PrivateKey" }.All(x => !string.IsNullOrWhiteSpace(config["Authentication:Apple:" + x]));

    /// <summary>Apple's client secret is a short-lived token signed with the private key (.p8 file, base64 in the setting).</summary>
    string ClientSecret()
    {
        static string Part(object value) => WebEncoders.Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(value));
        using var key = ECDsa.Create();
        key.ImportFromPem(Encoding.ASCII.GetString(Convert.FromBase64String(Setting("PrivateKey"))));
        var now = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
        var body = Part(new { alg = "ES256", kid = Setting("KeyId") }) + "." + Part(new { iss = Setting("TeamId"), iat = now, exp = now + 300, aud = Issuer, sub = Setting("ClientId") });
        return body + "." + WebEncoders.Base64UrlEncode(key.SignData(Encoding.ASCII.GetBytes(body), HashAlgorithmName.SHA256));
    }

    Task<HttpResponseMessage> Send(string path, CancellationToken ct, params (string, string)[] fields) =>
        http.CreateClient(Client).PostAsync(Issuer + path, new FormUrlEncodedContent(fields.Append(("client_id", Setting("ClientId"))).Append(("client_secret", ClientSecret())).Select(x => KeyValuePair.Create(x.Item1, x.Item2))), ct);

    public async Task<IResult> Exchange(AppleSignInInput input, HttpContext context, CancellationToken ct)
    {
        context.Response.Headers.CacheControl = "no-store";
        if (input.Code is not { Length: > 0 and <= 1024 } || input.Nonce is not { Length: >= 32 and <= 128 }) throw new AppError(400, "Giriş isteği geçersiz.");
        JsonElement answer;
        try
        {
            using var response = await Send("/auth/token", ct, ("grant_type", "authorization_code"), ("code", input.Code));
            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning("Apple sign-in refused status={Status}", (int)response.StatusCode);
                throw new AppError(400, "Apple girişi tamamlanamadı. Tekrar dene.");
            }
            answer = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException && !ct.IsCancellationRequested) { throw new AppError(503, "Apple'a şu anda ulaşılamıyor. Biraz sonra tekrar dene."); }
        var claims = Identity(Text(answer, "id_token"), input.Nonce);
        var user = "apple:" + Text(claims, "sub");
        // Apple gives the name only to the app and only once, so it is a display name and proves nothing.
        var name = new string((input.Name ?? "").Where(c => !char.IsControl(c)).ToArray()).Trim();
        await database.EnsureUser(user, ct, name);
        await using var db = await database.Open(ct);
        if (Text(answer, "refresh_token") is { } refresh)
            await Database.Execute(db, "INSERT INTO hotcollect.apple_tokens(user_id,token) SELECT id,@t FROM hotcollect.users WHERE id=@u AND account_status<>'Deleted' ON CONFLICT(user_id) DO UPDATE SET token=@t,updated_at=now()", ct, ("u", user), ("t", protector.Protect(Encoding.UTF8.GetBytes(refresh))));
        var shown = (await Database.Query(db, "SELECT display_name FROM hotcollect.users WHERE id=@u", ct, ("u", user)))[0]["display_name"] as string;
        var identity = new ClaimsIdentity("Apple");
        identity.AddClaim(new(ClaimTypes.NameIdentifier, user, ClaimValueTypes.String, "Apple"));
        identity.AddClaim(new(ClaimTypes.Name, string.IsNullOrWhiteSpace(shown) ? "Koleksiyoncu" : shown, ClaimValueTypes.String, "Apple"));
        if (Text(claims, "email") is { } email) identity.AddClaim(new(ClaimTypes.Email, email, ClaimValueTypes.String, "Apple"));
        return Results.Ok(new { token = await mobile.StartSession(new AuthenticationTicket(new ClaimsPrincipal(identity), MobileAuth.Scheme), context, ct) });
    }

    static string? Text(JsonElement value, string name) => value.ValueKind == JsonValueKind.Object && value.TryGetProperty(name, out var x) && x.ValueKind == JsonValueKind.String && x.GetString() is { Length: > 0 } text ? text : null;

    /// <summary>The token arrived straight from Apple over TLS, which OpenID Connect accepts in place of a signature check.</summary>
    JsonElement Identity(string? token, string nonce)
    {
        var invalid = new AppError(400, "Apple girişi doğrulanamadı. Tekrar dene.");
        JsonElement claims;
        try { claims = JsonSerializer.Deserialize<JsonElement>(WebEncoders.Base64UrlDecode(token!.Split('.')[1])); }
        catch (Exception ex) when (ex is NullReferenceException or IndexOutOfRangeException or FormatException or JsonException) { throw invalid; }
        if (Text(claims, "iss") != Issuer || Text(claims, "aud") != Setting("ClientId") || Text(claims, "sub") is null ||
            !claims.TryGetProperty("exp", out var exp) || !exp.TryGetInt64(out var until) || until < DateTimeOffset.UtcNow.ToUnixTimeSeconds()) throw invalid;
        // The code itself works once; the nonce additionally ties it to the app that asked, when Apple repeats it.
        if (Text(claims, "nonce") is { } seen && seen != Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(nonce)))) throw invalid;
        return claims;
    }

    public async Task Revoke(string user, CancellationToken ct)
    {
        if (!IsConfigured(config)) return;
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT token FROM hotcollect.apple_tokens WHERE user_id=@u", ct, ("u", user));
        if (rows.Count == 0) return;
        try
        {
            using var response = await Send("/auth/revoke", ct, ("token", Encoding.UTF8.GetString(protector.Unprotect((byte[])rows[0]["token"]!))), ("token_type_hint", "refresh_token"));
            if (!response.IsSuccessStatusCode) logger.LogWarning("Apple token was not revoked status={Status}", (int)response.StatusCode);
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or CryptographicException && !ct.IsCancellationRequested) { logger.LogWarning("Apple token was not revoked type={Type}", ex.GetType().Name); }
    }
}
