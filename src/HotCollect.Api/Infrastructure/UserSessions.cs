using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using HotCollect.Domain;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.WebUtilities;

namespace HotCollect.Infrastructure;

/// <summary>
/// Server-side sessions. The web cookie carries a random key that must match a row here, and the mobile app's
/// bearer token has its own row, so either kind can be listed and ended from any signed-in device.
/// </summary>
public sealed class UserSessions(Database database)
{
    // Both kinds end after 7 idle days, and 30 days after sign-in in any case.
    public const string Alive = "last_used_at>now()-interval '7 days' AND created_at>now()-interval '30 days'";
    const string Key = "hotcollect:session";
    static readonly object Current = new();

    public static string NewToken() => WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
    public static byte[] Hash(string value) => SHA256.HashData(Encoding.ASCII.GetBytes(value));
    static UserSessions From(HttpContext context) => context.RequestServices.GetRequiredService<UserSessions>();
    static byte[]? CurrentHash(HttpContext context) => MobileAuth.Bearer(context) is { } token ? Hash(token) : context.Items[Current] as byte[];

    public static void Configure(CookieAuthenticationEvents events)
    {
        events.OnSigningIn = async c =>
        {
            // Switching the local development profile rewrites the cookie but stays the same session.
            if (c.Properties.Items.ContainsKey(Key) || c.Principal?.FindFirstValue(ClaimTypes.NameIdentifier) is not { Length: > 0 } user) return;
            // Signing in again in the same browser replaces its previous session.
            await c.HttpContext.AuthenticateAsync(CookieAuthenticationDefaults.AuthenticationScheme);
            var token = NewToken(); c.Properties.Items[Key] = token;
            await From(c.HttpContext).Start(user, token, c.HttpContext.Items[Current] as byte[], Device(c.Request.Headers.UserAgent.ToString()), c.HttpContext.RequestAborted);
        };
        events.OnValidatePrincipal = async c =>
        {
            var hash = c.Properties.Items.TryGetValue(Key, out var token) && token is not null ? Hash(token) : null;
            c.HttpContext.Items[Current] = hash;
            // Pages and static files never use the identity, so they skip the lookup and stay anonymous.
            if (!c.Request.Path.StartsWithSegments("/api")) { c.RejectPrincipal(); return; }
            if (hash is not null && await From(c.HttpContext).Touch(hash, c.HttpContext.RequestAborted)) return;
            c.RejectPrincipal(); await c.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
        };
        events.OnSigningOut = async c =>
        {
            if (c.HttpContext.Items[Current] is byte[] hash) await From(c.HttpContext).End(hash, c.HttpContext.RequestAborted);
        };
    }

    async Task Start(string user, string token, byte[]? replaced, string device, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        await Database.Execute(db, $"DELETE FROM hotcollect.web_sessions WHERE token_hash=@old OR (user_id=@u AND NOT ({Alive}))", ct, ("old", replaced ?? []), ("u", user));
        await Database.Execute(db, "INSERT INTO hotcollect.web_sessions(token_hash,user_id,device) VALUES(@h,@u,@d)", ct, ("h", Hash(token)), ("u", user), ("d", device));
    }
    async Task<bool> Touch(byte[] hash, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, $"SELECT last_used_at<now()-interval '1 hour' AS stale FROM hotcollect.web_sessions WHERE token_hash=@h AND {Alive}", ct, ("h", hash));
        if (rows.Count == 0) return false;
        if (rows[0]["stale"] is true) await Database.Execute(db, "UPDATE hotcollect.web_sessions SET last_used_at=now() WHERE token_hash=@h", ct, ("h", hash));
        return true;
    }
    async Task End(byte[] hash, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        await Database.Execute(db, "DELETE FROM hotcollect.web_sessions WHERE token_hash=@h", ct, ("h", hash));
    }

    public async Task<object> Read(string user, HttpContext context, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        return await Database.Query(db, $"""
            SELECT id,kind,device,created_at,last_used_at,coalesce(token_hash=@h,false) AS current FROM (
              SELECT id,'web' AS kind,device,created_at,last_used_at,token_hash FROM hotcollect.web_sessions WHERE user_id=@u AND {Alive}
              UNION ALL SELECT id,'mobile',device,created_at,last_used_at,token_hash FROM hotcollect.mobile_sessions WHERE user_id=@u AND {Alive}) s
            ORDER BY current DESC,last_used_at DESC,id
            """, ct, ("u", user), ("h", CurrentHash(context) ?? []));
    }
    public async Task Revoke(string user, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var ended = await Database.Query(db, "WITH w AS (DELETE FROM hotcollect.web_sessions WHERE id=@id AND user_id=@u RETURNING 1),m AS (DELETE FROM hotcollect.mobile_sessions WHERE id=@id AND user_id=@u RETURNING 1) SELECT (SELECT count(*) FROM w)+(SELECT count(*) FROM m) AS n", ct, ("id", id), ("u", user));
        if ((long)ended[0]["n"]! == 0) throw new AppError(404, "Oturum bulunamadı veya zaten kapatılmış.");
    }
    public async Task<object> RevokeOthers(string user, HttpContext context, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var ended = await Database.Query(db, "WITH w AS (DELETE FROM hotcollect.web_sessions WHERE user_id=@u AND token_hash<>@h RETURNING 1),m AS (DELETE FROM hotcollect.mobile_sessions WHERE user_id=@u AND token_hash<>@h RETURNING 1) SELECT (SELECT count(*) FROM w)+(SELECT count(*) FROM m) AS n", ct, ("u", user), ("h", CurrentHash(context) ?? []));
        return new { ended = ended[0]["n"] };
    }

    /// <summary>A short label such as "Chrome · macOS"; the full user agent is never stored.</summary>
    public static string Device(string agent)
    {
        bool Has(string text) => agent.Contains(text, StringComparison.OrdinalIgnoreCase);
        // Networking libraries of the mobile app.
        if (Has("okhttp")) return "Android uygulaması";
        if (Has("CFNetwork")) return "iOS uygulaması";
        var system = Has("iPhone") ? "iPhone" : Has("iPad") ? "iPad" : Has("Android") ? "Android" : Has("Windows") ? "Windows" : Has("Mac OS X") ? "macOS" : Has("CrOS") ? "ChromeOS" : Has("Linux") ? "Linux" : "";
        // Order matters: most browsers also claim to be Chrome and Safari.
        var browser = Has("Edg") ? "Edge" : Has("OPR/") ? "Opera" : Has("SamsungBrowser") ? "Samsung Internet" : Has("Firefox") || Has("FxiOS") ? "Firefox" : Has("Chrome") || Has("CriOS") ? "Chrome" : Has("Safari") ? "Safari" : "";
        return string.Join(" · ", new[] { browser, system }.Where(x => x.Length > 0));
    }
}
