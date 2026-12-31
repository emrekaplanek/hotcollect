using HotCollect.Application;
using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace HotCollect.Infrastructure;

// Ceilings for every dynamic request: per account when signed in, otherwise per address.
// The stricter "community" and "scan" endpoint policies still apply on top.
public static class RequestLimits
{
    public static void Configure(RateLimiterOptions options, IConfiguration config)
    {
        var user = config.GetValue("RateLimits:UserPerMinute", 1200);
        var guest = config.GetValue("RateLimits:AnonymousPerMinute", 300);
        // Crawlers read many public pages from one address; their own allowance keeps them away from the visitors' one.
        var pages = config.GetValue("RateLimits:PublicPerMinute", 600);
        var writes = config.GetValue("RateLimits:ConcurrentWrites", 8);
        options.GlobalLimiter = PartitionedRateLimiter.CreateChained(
            PartitionedRateLimiter.Create<HttpContext, string>(c => !Dynamic(c) ? RateLimitPartition.GetNoLimiter("")
                : RateLimitPartition.GetFixedWindowLimiter(Key(c), key => new FixedWindowRateLimiterOptions
                { PermitLimit = key.StartsWith("user:", StringComparison.Ordinal) ? user : key.StartsWith("page:", StringComparison.Ordinal) ? pages : guest, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })),
            // Each write holds a database connection, so one account may only run a few at a time.
            PartitionedRateLimiter.Create<HttpContext, string>(c => !Dynamic(c) || HttpMethods.IsGet(c.Request.Method) || HttpMethods.IsHead(c.Request.Method)
                ? RateLimitPartition.GetNoLimiter("")
                : RateLimitPartition.GetConcurrencyLimiter(Key(c), _ => new ConcurrencyLimiterOptions { PermitLimit = writes, QueueLimit = 32 })));
        options.OnRejected = async (context, ct) =>
        {
            context.HttpContext.Response.Headers.RetryAfter = "60";
            await context.HttpContext.Response.WriteAsJsonAsync(new { error = LocaleText.Message("Çok fazla istek gönderildi. Biraz sonra tekrar dene.",context.HttpContext.Features.Get<Microsoft.AspNetCore.Localization.IRequestCultureFeature>()?.RequestCulture.UICulture.Name),code="rate_limited" }, ct);
        };
    }
    static bool Dynamic(HttpContext c) => new[] { "/api", "/auth", "/u", "/garaj", "/odeme", "/webhooks" }.Any(p => c.Request.Path.StartsWithSegments(p)) || Public(c);
    static bool Public(HttpContext c) => new[] { "/tr", "/en", "/img", "/embed", "/sitemaps", "/og.png" }.Any(p => c.Request.Path.StartsWithSegments(p));
    static string Key(HttpContext c) => c.User.FindFirstValue(ClaimTypes.NameIdentifier) is { Length: > 0 } id
        ? "user:" + id : (Public(c) ? "page:" : "ip:") + (c.Connection.RemoteIpAddress?.ToString() ?? "unknown");
}
