using System.Security.Claims;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.RegularExpressions;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;

namespace HotCollect.Presentation;

public static partial class MembershipEndpoints
{
    static string User(ClaimsPrincipal user) => AccessService.User(user);

    public static void AddMembership(this WebApplicationBuilder b)
    {
        b.Services.AddMemoryCache();
        b.Services.AddSingleton<Deployment>(); b.Services.AddSingleton<SettingsService>(); b.Services.AddScoped<SiteService>(); b.Services.AddScoped<KeyOverview>(); b.Services.AddScoped<CreditService>(); b.Services.AddSingleton<Activity>(); b.Services.AddSingleton<Iyzico>(); b.Services.AddSingleton<GooglePlay>();
        b.Services.AddScoped<PaymentService>(); b.Services.AddScoped<MembershipService>(); b.Services.AddScoped<AdService>();
        b.Services.AddHttpClient(Iyzico.Client, c => c.Timeout = TimeSpan.FromSeconds(20));
        b.Services.AddHttpClient(GooglePlay.Client, c => c.Timeout = TimeSpan.FromSeconds(20));
        if (!b.Environment.IsEnvironment("Testing")) b.Services.AddHostedService<SubscriptionUpkeep>();
    }

    /// <summary>Requests that come from a payment provider, not from this site's own pages. They carry no session and only name a purchase.</summary>
    public static bool FromProvider(HttpRequest r) => HttpMethods.IsPost(r.Method) && (r.Path == PaymentService.CallbackPath || r.Path == "/webhooks/iyzico" || r.Path == "/webhooks/apple" || r.Path == "/webhooks/google");

    public static void MapMembership(this WebApplication app)
    {
        app.MapGet("/api/v1/pricing", async (SettingsService s, CancellationToken ct) => MembershipService.PriceView(await s.Pricing(ct)));
        // Asked by every visitor's browser, signed in or not; it holds public values only.
        app.MapGet("/api/v1/config", (SiteService s, HttpContext c, CancellationToken ct) => s.Public(c.Request.Host.Host, ct));
        var api = app.MapGroup("/api/v1").RequireAuthorization();
        api.MapGet("/membership", (ClaimsPrincipal u, MembershipService s, CancellationToken ct) => s.Read(User(u), ct));
        api.MapPut("/membership/renewal", (RenewInput i, ClaimsPrincipal u, MembershipService s, CancellationToken ct) => s.Renew(User(u), i.AutoRenew, ct)).RequireRateLimiting("scan");
        api.MapPost("/membership/checkout", (CheckoutInput i, ClaimsPrincipal u, PaymentService s, HttpContext c, CancellationToken ct) => s.StartWeb(u, i, $"{c.Request.Scheme}://{c.Request.Host}", ct)).RequireRateLimiting("scan");
        api.MapPost("/membership/store", async (StorePurchaseInput i, ClaimsPrincipal u, PaymentService p, MembershipService s, CancellationToken ct) => { await p.FromStore(User(u), i, ct); return await s.Read(User(u), ct); }).RequireRateLimiting("scan");
        api.MapPost("/ads/events", async (AdEventInput i, ClaimsPrincipal u, AdService s, HttpContext c, CancellationToken ct) => { await s.Count(i, c.Request.Host.Host, ct); return Results.NoContent(); }).RequireRateLimiting("community");
        api.MapGet("/access/summary", (ClaimsPrincipal u, MembershipService s, CancellationToken ct) => { AccessService.Require(u, "UsersRead"); return s.Summary(ct); });
        api.MapPut("/access/users/{id:guid}/plan", async (Guid id, PlanInput i, ClaimsPrincipal u, MembershipService s, AccessService a, CancellationToken ct) => { await s.SetPlan(u, id, i, a, ct); return Results.NoContent(); });
        api.MapPost("/hot-points/convert", async (ConvertInput i, ClaimsPrincipal u, CreditService s, MembershipService m, CancellationToken ct) => { await s.Exchange(User(u), i, ct); return await m.Read(User(u), ct); }).RequireRateLimiting("scan");
        api.MapGet("/access/users/{id:guid}/credits", (Guid id, int? page, ClaimsPrincipal u, CreditService s, CancellationToken ct) => s.Detail(u, id, page ?? 1, ct));
        api.MapPost("/access/users/{id:guid}/credits", async (Guid id, CreditInput i, ClaimsPrincipal u, CreditService s, AccessService a, CancellationToken ct) => { await s.Change(u, id, i, a, ct); return Results.NoContent(); });
        api.MapPut("/access/users/{id:guid}/scan-limit", async (Guid id, ScanLimitInput i, ClaimsPrincipal u, CreditService s, AccessService a, CancellationToken ct) => { await s.SetLimit(u, id, i, a, ct); return Results.NoContent(); });

        var admin = api.MapGroup("/admin").RequireAuthorization(p => p.RequireRole("Admin"));
        admin.MapGet("/ads", (AdService s, CancellationToken ct) => s.Admin(ct));
        admin.MapPut("/ads", async (SettingsInput<AdSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SaveAds(User(u), i, ct); return Results.NoContent(); });
        admin.MapGet("/analytics", (SettingsService s, CancellationToken ct) => s.Read<AnalyticsSettings>("analytics", ct));
        admin.MapPut("/analytics", async (SettingsInput<AnalyticsSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SaveAnalytics(User(u), i, ct); return Results.NoContent(); });
        admin.MapGet("/firebase", (SettingsService s, CancellationToken ct) => s.Read<FirebaseSettings>("firebase", ct));
        admin.MapPut("/firebase", async (SettingsInput<FirebaseSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SaveFirebase(User(u), i, ct); return Results.NoContent(); });
        admin.MapGet("/site", (SettingsService s, CancellationToken ct) => s.Read<SiteSettings>("site", ct));
        admin.MapPut("/site", async (SettingsInput<SiteSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SaveSite(User(u), i, ct); return Results.NoContent(); });
        admin.MapGet("/scan-rules", (SettingsService s, CancellationToken ct) => s.Read<ScanSettings>("scans", ct));
        admin.MapPut("/scan-rules", async (SettingsInput<ScanSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SaveScans(User(u), i, ct); return Results.NoContent(); });
        admin.MapGet("/diagnostics", (SiteService s, HttpContext c, CancellationToken ct) => s.Diagnostics(c.Request.Host.Host, ct));
        admin.MapGet("/keys", (KeyOverview s, ClaimsPrincipal u, CancellationToken ct) => s.List(u, ct));
        admin.MapGet("/settings-history", (SiteService s, CancellationToken ct) => s.History(ct));
        admin.MapGet("/pricing", (SettingsService s, CancellationToken ct) => s.Read<PricingSettings>("pricing", ct));
        admin.MapPut("/pricing", async (SettingsInput<PricingSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SavePricing(User(u), i, ct); return Results.NoContent(); });
        admin.MapGet("/payments", async (SettingsService s, PaymentService p, CancellationToken ct) => new { settings = await s.PaymentsForAdmin(ct), subscriptions = await p.Report(ct) });
        admin.MapPut("/payments", async (SettingsInput<PaymentSettings> i, ClaimsPrincipal u, SettingsService s, CancellationToken ct) => { await s.SavePayments(User(u), i, ct); return Results.NoContent(); });

        app.MapGet("/odeme/{id:guid}", (Guid id, ClaimsPrincipal u, PaymentService s, HttpContext c) =>
        {
            var page = s.Page(id, User(u));
            c.Response.Headers.ContentSecurityPolicy = PaymentService.CheckoutPolicy; c.Response.Headers.CacheControl = "no-store"; c.Response.Headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=(), usb=()";
            // The bank's confirmation window has to be able to report back to iyzico's form.
            c.Response.Headers["Cross-Origin-Opener-Policy"] = "same-origin-allow-popups"; c.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            return Results.Content(page, "text/html; charset=utf-8");
        }).RequireAuthorization();
        // iyzico returns the buyer with a cross-site form post, so there is no session here; the one-time token names the purchase.
        app.MapPost(PaymentService.CallbackPath, async (HttpContext c, PaymentService s, CancellationToken ct) =>
        {
            var done = false;
            try { done = c.Request.HasFormContentType && await s.CompleteWeb((await c.Request.ReadFormAsync(ct))["token"], ct); }
            // The hourly upkeep asks again, so a provider outage here loses nothing.
            catch (AppError) { }
            return Results.Redirect("/#pro?odeme=" + (done ? "tamam" : "bekliyor"));
        }).DisableAntiforgery();
        app.MapPost("/webhooks/iyzico", async (JsonElement body, PaymentService s, CancellationToken ct) => { await s.IyzicoNotice(body, ct); return Results.Ok(); });
        app.MapPost("/webhooks/apple", async (JsonElement body, PaymentService s, CancellationToken ct) => { await s.AppleNotice(body, ct); return Results.Ok(); });
        app.MapPost("/webhooks/google", async (JsonElement body, PaymentService s, CancellationToken ct) => { await s.GoogleNotice(body, ct); return Results.Ok(); });

        app.MapGet("/ads.txt", (AdService s, HttpContext c, CancellationToken ct) => s.SellerFile(false, c, ct));
        app.MapGet("/app-ads.txt", (AdService s, HttpContext c, CancellationToken ct) => s.SellerFile(true, c, ct));
    }

    [GeneratedRegex("<script|<link rel=\"modulepreload\"")] private static partial Regex Scripts();

    /// <summary>
    /// Decides which outside scripts a page may load at all. The normal policy allows none. Google Analytics is added only
    /// for a visitor who accepted it. AdSense supports only a nonce-based policy, because its script loads more scripts from
    /// changing addresses; that looser page is sent only when <see cref="AdPolicy"/> allows real ads on this host, the
    /// signed-in member is not exempt and accepted advertising. So a browser refuses Google's scripts everywhere else.
    /// </summary>
    public static async Task AdPage(HttpContext c, RequestDelegate next)
    {
        // Pages only: files have an extension, and the API answers no scripts.
        if (!HttpMethods.IsGet(c.Request.Method) || c.Request.Path.StartsWithSegments("/api") || c.Request.Path.Value is { } path && path != "/index.html" && Path.HasExtension(path)) { await next(c); return; }
        var services = c.RequestServices; var ct = c.RequestAborted; var settings = services.GetRequiredService<SettingsService>();
        if (c.Request.Path == "/" && SeoPolicy.Open(await settings.Seo(ct), await settings.Site(ct), services.GetRequiredService<Deployment>().Stage, c.Request.Host.Host)) c.Response.Headers.Remove("X-Robots-Tag");
        if (await services.GetRequiredService<SiteService>().MayMeasure(c, ct))
            c.Response.Headers.ContentSecurityPolicy = c.Response.Headers.ContentSecurityPolicy.ToString()
                .Replace("script-src 'self'", "script-src 'self' https://www.googletagmanager.com")
                .Replace("connect-src 'self'", "connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com")
                .Replace("img-src 'self'", "img-src 'self' https://*.google-analytics.com https://*.googletagmanager.com");
        if ((!LocaleEndpoints.IsAppPath(c.Request.Path) && c.Request.Path != "/" && c.Request.Path != "/index.html") || c.User.Identity?.IsAuthenticated != true) { await next(c); return; }
        var ads = await settings.Ads(ct);
        if (!AdPolicy.Web(ads, services.GetRequiredService<Deployment>().Stage, c.Request.Host.Host).Live || !Consent.Read(c.Request, (await settings.Site(ct)).ConsentVersion).Advertising) { await next(c); return; }
        var (staff, pro) = await services.GetRequiredService<MembershipService>().Standing(User(c.User), ct);
        if (AdPolicy.Exempt(ads, staff || c.User.IsInRole("Admin"), pro)) { await next(c); return; }
        var file = services.GetRequiredService<IWebHostEnvironment>().WebRootFileProvider.GetFileInfo("index.html");
        if (!file.Exists) { await next(c); return; }
        using var reader = new StreamReader(file.CreateReadStream());
        var nonce = Convert.ToBase64String(RandomNumberGenerator.GetBytes(18));
        var source=await reader.ReadToEndAsync(ct);
        if(LocaleEndpoints.IsAppPath(c.Request.Path))source=LocaleEndpoints.AppHtml(source,System.Globalization.CultureInfo.CurrentUICulture.Name);
        var html = Scripts().Replace(source, m => $"{m.Value} nonce=\"{nonce}\"").Replace("<head>", $"<head><meta property=\"csp-nonce\" nonce=\"{nonce}\">");
        c.Response.Headers.ContentSecurityPolicy = $"default-src 'self'; script-src 'nonce-{nonce}' 'strict-dynamic' 'unsafe-eval' https:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; media-src 'self' blob: https:; font-src 'self' data: https:; connect-src 'self' https:; frame-src https:; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
        c.Response.Headers.CacheControl = "no-store";
        // Google checks that an ad really runs on the site that registered it.
        c.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        c.Response.ContentType = "text/html; charset=utf-8";
        await c.Response.WriteAsync(html, ct);
    }
}
