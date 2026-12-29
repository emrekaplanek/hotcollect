using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.RegularExpressions;
using HotCollect.Domain;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.Options;

namespace HotCollect.Infrastructure;

public record MobileTokenInput(string? Code, string? Verifier);

/// <summary>
/// Sign-in for the mobile app. It reuses the server-side Google flow, but the verified identity becomes a
/// one-time code bound to the app's PKCE challenge, then a revocable bearer session. No web cookie is written.
/// </summary>
public sealed partial class MobileAuth(Database database, IDataProtectionProvider protection)
{
    public const string Scheme = "HotCollect.Mobile";
    const string StateKey = "hotcollect:mobile-state", ChallengeKey = "hotcollect:mobile-challenge";
    readonly IDataProtector protector = protection.CreateProtector("HotCollect.MobileSession.v1");

    [GeneratedRegex(@"\A[A-Za-z0-9_-]{43}\z")] private static partial Regex Token43();
    [GeneratedRegex(@"\A[A-Za-z0-9_-]{16,128}\z")] private static partial Regex StateFormat();

    public static string? Bearer(HttpContext context)
    {
        var value = context.Request.Headers.Authorization.ToString();
        return value.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? value[7..].Trim() : null;
    }

    public static IResult Start(string? state, string? code_challenge)
    {
        if (state is null || code_challenge is null || !StateFormat().IsMatch(state) || !Token43().IsMatch(code_challenge))
            throw new AppError(400, "Giriş isteği geçersiz.");
        var properties = new GoogleChallengeProperties { RedirectUri = "/", Prompt = "select_account" };
        // Travels inside Google's encrypted state value, so it cannot be changed on the way back.
        properties.Items[StateKey] = state; properties.Items[ChallengeKey] = code_challenge;
        return Results.Challenge(properties, [GoogleDefaults.AuthenticationScheme]);
    }

    static string Callback(HttpContext context, string key, string value, string state) =>
        QueryHelpers.AddQueryString(context.RequestServices.GetRequiredService<IConfiguration>()["Mobile:CallbackUri"] ?? "hotcollect://auth",
            new Dictionary<string, string?> { [key] = value, ["state"] = state });

    /// <summary>Hands the verified Google identity to the app. False when the sign-in started on the web.</summary>
    public static async Task<bool> Complete(TicketReceivedContext context)
    {
        if (context.Properties is not { } properties || context.Principal is not { } principal ||
            !properties.Items.TryGetValue(StateKey, out var state) || state is null ||
            !properties.Items.TryGetValue(ChallengeKey, out var challenge) || challenge is null) return false;
        var code = await context.HttpContext.RequestServices.GetRequiredService<MobileAuth>().IssueCode(principal, challenge, context.HttpContext.RequestAborted);
        context.HandleResponse();
        context.Response.Headers.CacheControl = "no-store";
        context.Response.Redirect(Callback(context.HttpContext, "code", code, state));
        return true;
    }

    public static bool Fail(RemoteFailureContext context)
    {
        if (context.Properties?.Items.TryGetValue(StateKey, out var state) is not true || state is null) return false;
        context.Response.Redirect(Callback(context.HttpContext, "error", "google", state));
        return true;
    }

    async Task<string> IssueCode(ClaimsPrincipal principal, string challenge, CancellationToken ct)
    {
        var code = UserSessions.NewToken();
        var ticket = protector.Protect(TicketSerializer.Default.Serialize(new AuthenticationTicket(principal, Scheme)));
        await using var db = await database.Open(ct);
        await Database.Execute(db, "DELETE FROM hotcollect.mobile_auth_codes WHERE expires_at<now()", ct);
        await Database.Execute(db, "INSERT INTO hotcollect.mobile_auth_codes(code_hash,challenge,ticket,expires_at) VALUES(@h,@c,@t,now()+interval '2 minutes')", ct,
            ("h", UserSessions.Hash(code)), ("c", challenge), ("t", ticket));
        return code;
    }

    public async Task<IResult> Exchange(MobileTokenInput input, HttpContext context, CancellationToken ct)
    {
        context.Response.Headers.CacheControl = "no-store";
        var invalid = new AppError(400, "Giriş kodu geçersiz veya süresi dolmuş. Tekrar giriş yap.");
        if (input.Code is null || input.Verifier is null || !Token43().IsMatch(input.Code) || input.Verifier.Length is < 43 or > 128) throw invalid;
        await using var db = await database.Open(ct);
        // Deleting first makes the code single-use, even when the verifier turns out to be wrong.
        var rows = await Database.Query(db, "DELETE FROM hotcollect.mobile_auth_codes WHERE code_hash=@h RETURNING challenge,ticket,expires_at>now() AS valid", ct, ("h", UserSessions.Hash(input.Code)));
        if (rows.Count == 0 || rows[0]["valid"] is not true ||
            !CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes((string)rows[0]["challenge"]!), Encoding.ASCII.GetBytes(WebEncoders.Base64UrlEncode(UserSessions.Hash(input.Verifier))))) throw invalid;
        if (Read((byte[])rows[0]["ticket"]!) is not { } ticket) throw invalid;
        return Results.Ok(new { token = await StartSession(ticket, context, ct) });
    }

    /// <summary>Creates the app's bearer session for an identity the server has already verified.</summary>
    public async Task<string> StartSession(AuthenticationTicket ticket, HttpContext context, CancellationToken ct)
    {
        if (ticket.Principal.FindFirstValue(ClaimTypes.NameIdentifier) is not { Length: > 0 } user) throw new AppError(400, "Giriş doğrulanamadı. Tekrar dene.");
        var token = UserSessions.NewToken();
        await using var db = await database.Open(ct);
        await Database.Execute(db, $"DELETE FROM hotcollect.mobile_sessions WHERE user_id=@u AND NOT ({UserSessions.Alive})", ct, ("u", user));
        await Database.Execute(db, "INSERT INTO hotcollect.mobile_sessions(token_hash,user_id,ticket,device) VALUES(@h,@u,@t,@d)", ct,
            ("h", UserSessions.Hash(token)), ("u", user), ("t", protector.Protect(TicketSerializer.Default.Serialize(ticket))), ("d", UserSessions.Device(context.Request.Headers.UserAgent.ToString())));
        return token;
    }

    AuthenticationTicket? Read(byte[] value)
    {
        try { return TicketSerializer.Default.Deserialize(protector.Unprotect(value)); }
        catch (CryptographicException) { return null; }
    }

    public async Task<AuthenticationTicket?> Find(string token, CancellationToken ct)
    {
        if (!Token43().IsMatch(token)) return null;
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, $"SELECT ticket,last_used_at<now()-interval '1 hour' AS stale FROM hotcollect.mobile_sessions WHERE token_hash=@h AND {UserSessions.Alive}", ct, ("h", UserSessions.Hash(token)));
        if (rows.Count == 0) return null;
        if (rows[0]["stale"] is true)
            await Database.Execute(db, "UPDATE hotcollect.mobile_sessions SET last_used_at=now() WHERE token_hash=@h", ct, ("h", UserSessions.Hash(token)));
        return Read((byte[])rows[0]["ticket"]!);
    }

    public async Task Revoke(string token, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        await Database.Execute(db, "DELETE FROM hotcollect.mobile_sessions WHERE token_hash=@h", ct, ("h", UserSessions.Hash(token)));
    }
}

public sealed class MobileAuthHandler(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder, MobileAuth mobile)
    : SignOutAuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (MobileAuth.Bearer(Context) is not { } token) return AuthenticateResult.NoResult();
        return await mobile.Find(token, Context.RequestAborted) is { } ticket ? AuthenticateResult.Success(ticket) : AuthenticateResult.Fail("Oturum geçersiz.");
    }
    protected override Task HandleSignOutAsync(AuthenticationProperties? properties) =>
        MobileAuth.Bearer(Context) is { } token ? mobile.Revoke(token, Context.RequestAborted) : Task.CompletedTask;
}
