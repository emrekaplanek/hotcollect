using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Threading.RateLimiting;
using HotCollect;
using HotCollect.Domain;
using HotCollect.Application;
using HotCollect.Infrastructure;
using HotCollect.Presentation;
using Npgsql;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;

if (args.Contains("--healthcheck"))
{
    try { using var http = new HttpClient { Timeout = TimeSpan.FromSeconds(3) }; var response = await http.GetAsync("http://127.0.0.1:8080/health"); Environment.Exit(response.IsSuccessStatusCode ? 0 : 1); }
    catch { Environment.Exit(1); }
    return;
}
// Separate step with the owner connection; see DatabaseSetup.
if (args.Contains("--migrate")) { await DatabaseSetup.Run(new ConfigurationBuilder().AddEnvironmentVariables().Build(), CancellationToken.None); return; }
var builder = WebApplication.CreateBuilder(args);
var root = builder.Configuration["DataDirectory"] ?? Path.Combine(builder.Environment.ContentRootPath, "App_Data");
var keys = Directory.CreateDirectory(Path.Combine(root, "keys"));
builder.Services.AddDataProtection().PersistKeysToFileSystem(keys).SetApplicationName("HotCollect");
KeyProtection.Configure(builder, keys);
var authenticationEnabled = builder.Configuration.GetValue<bool>("Authentication:Google:Enabled");
var googleReady = GoogleSettings.IsConfigured(builder.Configuration);
var mvpEnabled = !string.IsNullOrWhiteSpace(builder.Configuration.GetConnectionString("Catalog"));
var auth = builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(o =>
{
    o.Cookie.Name = "hotcollect.session"; o.Cookie.HttpOnly = true; o.Cookie.SameSite = SameSiteMode.Lax;
    o.Cookie.SecurePolicy = builder.Environment.IsDevelopment() ? CookieSecurePolicy.SameAsRequest : CookieSecurePolicy.Always;
    o.ExpireTimeSpan = TimeSpan.FromDays(7); o.SlidingExpiration = true;
    // Every session also has a server-side row: it can be ended remotely and never outlives 30 days.
    // Sign-in asks for a persistent cookie (IsPersistent below); otherwise closing the browser would sign the member out.
    if (mvpEnabled) UserSessions.Configure(o.Events);
    o.Events.OnRedirectToLogin = c => { c.Response.StatusCode = 401; return Task.CompletedTask; };
    o.Events.OnRedirectToAccessDenied = c => { c.Response.StatusCode = 403; return Task.CompletedTask; };
    // The mobile app sends its own session token; browsers keep using the cookie.
    if (mvpEnabled) o.ForwardDefaultSelector = c => MobileAuth.Bearer(c) is null ? null : MobileAuth.Scheme;
});
if (mvpEnabled)
{
    builder.Services.AddSingleton<UserSessions>();
    builder.Services.AddSingleton<MobileAuth>();
    builder.Services.AddSingleton<AppleSignIn>();
    builder.Services.AddScoped<AccountDeletion>();
    builder.Services.AddHttpClient(AppleSignIn.Client, c => c.Timeout = TimeSpan.FromSeconds(15));
    auth.AddScheme<AuthenticationSchemeOptions, MobileAuthHandler>(MobileAuth.Scheme, null);
}
if (googleReady) auth.AddGoogle(o =>
{
    o.ClientId = builder.Configuration["Authentication:Google:ClientId"]!; o.ClientSecret = builder.Configuration["Authentication:Google:ClientSecret"]!;
    o.SaveTokens = false;
    // Safari, and so the iOS simulator, drops Secure cookies on http://localhost. Google returns with a top-level GET, so Lax is enough there.
    if (builder.Environment.IsDevelopment()) { o.CorrelationCookie.SecurePolicy = CookieSecurePolicy.SameAsRequest; o.CorrelationCookie.SameSite = SameSiteMode.Lax; }
    // Google's profile photo URL, shown as the avatar in the top bar.
    o.ClaimActions.MapJsonKey("picture", "picture");
    o.Events.OnCreatingTicket = context =>
    {
        if (context.Identity is not null)
        {
            GoogleAdminAuthorization.Apply(context.Identity, context.User, builder.Configuration);
            if (context.Properties.RedirectUri is "/" or "/tr/app" or "/en/app" && context.Identity.HasClaim(context.Identity.RoleClaimType, "Admin"))
                context.Properties.RedirectUri += "#admin";
        }
        return Task.CompletedTask;
    };
    o.Events.OnTicketReceived = c => MobileAuth.Complete(c);
    o.Events.OnRemoteFailure = c => { c.HandleResponse(); if (!MobileAuth.Fail(c)) c.Response.Redirect("/?authError=google"); return Task.CompletedTask; };
});
builder.Services.AddAuthorization();
builder.Services.AddResponseCompression(o => { o.EnableForHttps = true; o.MimeTypes = ["text/html", "text/css", "text/javascript", "application/javascript", "application/xml", "image/svg+xml", "text/plain"]; });

builder.Services.AddHttpClient("gemini", c => c.Timeout = TimeSpan.FromSeconds(50));
builder.Services.AddRateLimiter(o => { o.RejectionStatusCode = 429; RequestLimits.Configure(o, builder.Configuration); o.AddPolicy("community", c => RateLimitPartition.GetFixedWindowLimiter(c.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous", _ => new FixedWindowRateLimiterOptions { PermitLimit = builder.Configuration.GetValue("Community:RequestsPerMinute", 60), Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })); o.AddPolicy("scan", c => RateLimitPartition.GetFixedWindowLimiter(c.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous", _ => new FixedWindowRateLimiterOptions { PermitLimit = builder.Configuration.GetValue("Gemini:MinuteUserLimit", 10), Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })); });
builder.Services.Configure<Microsoft.AspNetCore.RateLimiting.RateLimiterOptions>(o => o.AddPolicy("ocr-diagnostics", c => RateLimitPartition.GetFixedWindowLimiter(c.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous", _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 })));
builder.WebHost.ConfigureKestrel(o => { o.Limits.MaxRequestBodySize = 14_000_000; o.AddServerHeader = false; });
if (mvpEnabled) { builder.AddMvp(); builder.AddMembership(); builder.AddPublicSite(); }
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting.Diagnostics",LogLevel.Warning);
builder.Logging.AddJsonConsole();
builder.Services.AddLocalization();
builder.Services.Configure<Microsoft.AspNetCore.Builder.RequestLocalizationOptions>(o=>{
 o.SetDefaultCulture("en-US").AddSupportedCultures(LocaleService.Supported).AddSupportedUICultures(LocaleService.Supported);
 o.RequestCultureProviders.Clear();o.RequestCultureProviders.Add(new RequestLanguage());o.RequestCultureProviders.Add(new Microsoft.AspNetCore.Localization.AcceptLanguageHeaderRequestCultureProvider());
 o.ApplyCurrentCultureToResponseHeaders=true;
});
var app = builder.Build();
if (string.IsNullOrWhiteSpace(builder.Configuration["DataProtection:KeySecret"]))
    app.Logger.LogWarning("Session keys are stored unencrypted because DataProtection__KeySecret is not set.");
if (mvpEnabled && builder.Configuration.GetValue<bool>("Database:AutoMigrate"))
    await app.Services.GetRequiredService<Database>().Migrate(CancellationToken.None);
app.Use(async (context, next) =>
{
    try { await next(); }
    catch (Exception ex) when (!context.Response.HasStarted)
    {
        var (status, message) = ex switch
        {
            AppError e => (e.Status, e.Message),
            BadHttpRequestException => (400, "İstek verisi geçersiz."),
            PostgresException { SqlState: "23503" } => (409, "İlişkili kayıt bulunamadı veya bu kayıt kullanımda."),
            PostgresException { SqlState: "23505" } => (409, "Bu kayıt zaten mevcut."),
            // 22021 / 22P05: the text holds a NUL character, which PostgreSQL cannot store.
            PostgresException { SqlState: "22021" or "22P05" } => (400, "Metinde geçersiz bir karakter var."),
            PostgresException { SqlState: "23514" or "23502" } => (400, "Alanları kontrol et."),
            OperationCanceledException => (408, "İstek iptal edildi veya zaman aşımına uğradı."),
            _ => (500, "İşlem tamamlanamadı. Tekrar dene.")
        };
        if (status >= 500) app.Logger.LogError("Request failed type={Type} sqlState={SqlState} trace={Trace}", ex.GetType().Name, (ex as PostgresException)?.SqlState, context.TraceIdentifier);
        context.Response.StatusCode = status;
        var code=(ex as AppError)?.Code??LocaleText.Code(message,status);
        await context.Response.WriteAsJsonAsync(new { error=LocaleText.Error(message,status,context.Features.Get<Microsoft.AspNetCore.Localization.IRequestCultureFeature>()?.RequestCulture.UICulture.Name),code,traceId=context.TraceIdentifier });
    }
});
var trusted = builder.Configuration["TrustedProxies"]?.Split(',', StringSplitOptions.RemoveEmptyEntries) ?? [];
if (trusted.Length > 0)
{
    var options = new ForwardedHeadersOptions { ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto };
    foreach (var ip in trusted) options.KnownProxies.Add(System.Net.IPAddress.Parse(ip.Trim()));
    app.UseForwardedHeaders(options);
}
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "same-origin";
    ctx.Response.Headers["X-Frame-Options"] = "SAMEORIGIN";
    ctx.Response.Headers["Cross-Origin-Opener-Policy"] = "same-origin";
    // Closed to search engines unless a page is opened below; an error or an unknown environment therefore stays closed.
    ctx.Response.Headers["X-Robots-Tag"] = "noindex";
    // The scan screen needs the camera; nothing else on the device is ever requested.
    ctx.Response.Headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=(), payment=(), usb=()";
    // Only the self-hosted OCR worker needs WebAssembly compilation. Keep page scripts strict.
    var ocrWasm = ctx.Request.Path.StartsWithSegments("/ocr") ? " 'wasm-unsafe-eval'" : "";
    ctx.Response.Headers["Content-Security-Policy"] = $"default-src 'self'; img-src 'self' data: blob: https://lh3.googleusercontent.com; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; script-src 'self'{ocrWasm}; connect-src 'self'; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";
    if (ctx.Request.Path.StartsWithSegments("/api")) ctx.Response.Headers.CacheControl = "no-store";
    if (!HttpMethods.IsGet(ctx.Request.Method) && !HttpMethods.IsHead(ctx.Request.Method) && !MembershipEndpoints.FromProvider(ctx.Request))
    {
        if (ctx.Request.Headers["X-HotCollect"] != "1" || (ctx.Request.Headers.Origin.Count > 0 && ctx.Request.Headers.Origin.ToString() != $"{ctx.Request.Scheme}://{ctx.Request.Host}")) { ctx.Response.StatusCode = 403; return; }
    }
    await next();
});
if (!app.Environment.IsDevelopment()) app.UseHsts();
app.UseAuthentication();
app.UseRequestLocalization();
if (app.Environment.IsDevelopment() && app.Configuration.GetValue<bool>("Development:LoginEnabled"))
    app.Use(DevelopmentProfiles.Apply);
// Before Guard: a rejected request must not reserve a database connection.
app.UseRateLimiter();
if (mvpEnabled) app.Use((HttpContext ctx, RequestDelegate next) => ctx.RequestServices.GetRequiredService<AccessService>().Guard(ctx, next));
app.UseAuthorization(); if (mvpEnabled) app.Use(MembershipEndpoints.AdPage);
// Text files and pages only. Answers that can hold a secret next to text from outside stay uncompressed.
app.UseWhen(c => !new[] { "/api", "/auth", "/odeme", "/webhooks" }.Any(p => c.Request.Path.StartsWithSegments(p)), b => b.UseResponseCompression());
// The CMP is served only on the permanent production host. The ad policy remains unchanged.
if (mvpEnabled && app.Services.GetRequiredService<Deployment>().Stage == Deployment.ProductionStage)
    app.Use(ConsentPage.Apply);
// Ownership verification only. Keep the shared SPA file unchanged for test and other hosts.
if (mvpEnabled && app.Services.GetRequiredService<Deployment>().Stage == Deployment.ProductionStage)
{
    var index = app.Environment.WebRootFileProvider.GetFileInfo("index.html");
    if (index.Exists)
    {
        using var reader = new StreamReader(index.CreateReadStream());
        const string tag = """<meta name="google-adsense-account" content="ca-pub-8760890204321897">""";
        var verifiedHome = reader.ReadToEnd().Replace("</head>", tag + "</head>", StringComparison.Ordinal);
        app.Use(async (ctx, next) =>
        {
            var req = ctx.Request;
            if ((req.Path == "/" || req.Path == "/index.html") &&
                req.Host.Host.Equals("hotcollect.app", StringComparison.OrdinalIgnoreCase) &&
                (HttpMethods.IsGet(req.Method) || HttpMethods.IsHead(req.Method)))
            {
                ctx.Response.ContentType = "text/html; charset=utf-8";
                ctx.Response.Headers.CacheControl = "no-cache";
                if (HttpMethods.IsGet(req.Method)) await ctx.Response.WriteAsync(verifiedHome, ctx.RequestAborted);
                return;
            }
            await next();
        });
    }
}
var files = new StaticFileOptions
{
    // Vite puts a fingerprint in the names under /assets; every other file is asked for again and usually answered with 304.
    OnPrepareResponse = f => { if (f.Context.Response.Headers.CacheControl.Count == 0) f.Context.Response.Headers.CacheControl = f.Context.Request.Path.StartsWithSegments("/assets") ? "public, max-age=31536000, immutable" : "no-cache"; }
};
app.UseDefaultFiles(); app.UseStaticFiles(files);
app.MapGet("/api/session", (ClaimsPrincipal user) => new { authenticationEnabled, authenticated = authenticationEnabled && (user.Identity?.IsAuthenticated ?? false), name = user.FindFirstValue(ClaimTypes.Name), picture = MvpEndpoints.GooglePicture(user.FindFirstValue("picture")), googleConfigured = googleReady, recognitionConfigured = !string.IsNullOrWhiteSpace(builder.Configuration["Gemini:ApiKey"]) });
app.MapGet("/auth/google", (string? returnUrl) => googleReady ? Results.Challenge(new GoogleChallengeProperties { IsPersistent = true, RedirectUri = !string.IsNullOrEmpty(returnUrl) && returnUrl.StartsWith("/") && !returnUrl.StartsWith("//") && !returnUrl.Contains('\\') && !returnUrl.Any(char.IsControl) ? returnUrl : "/", Prompt = "select_account" }, [GoogleDefaults.AuthenticationScheme]) : Results.Problem(LocaleText.Message("Google OAuth ayarları henüz yapılandırılmadı."), statusCode: 503));
var api = app.MapGroup("/api").RequireAuthorization();

api.MapPost("/logout", async (HttpContext ctx) => { await ctx.SignOutAsync(); return Results.NoContent(); });
app.Map("/api/{**path}", () => Results.NotFound());
if (mvpEnabled)
{
    app.MapGet("/auth/mobile", (string? state, string? code_challenge) => googleReady ? MobileAuth.Start(state, code_challenge) : throw new AppError(503, "Google girişi henüz yapılandırılmadı."));
    app.MapPost("/auth/mobile/token", (MobileTokenInput input, MobileAuth mobile, HttpContext ctx, CancellationToken ct) => mobile.Exchange(input, ctx, ct));
    app.MapPost("/auth/mobile/apple", (AppleSignInInput input, AppleSignIn apple, IConfiguration config, HttpContext ctx, CancellationToken ct) => AppleSignIn.IsConfigured(config) ? apple.Exchange(input, ctx, ct) : throw new AppError(503, "Apple ile giriş henüz yapılandırılmadı."));
}
if (mvpEnabled) { app.MapMvp(); app.MapCommunity(); app.MapMembership(); app.MapLocalePages();
app.MapPublicSite(); }
// Every screen of the app lives behind "/#…", so any other address does not exist and says so.
app.MapFallbackToFile("/", "index.html", files);
if (mvpEnabled) app.MapFallback((HttpContext c, SettingsService s, CancellationToken ct) => HttpMethods.IsGet(c.Request.Method) || HttpMethods.IsHead(c.Request.Method) ? PublicEndpoints.NotFound(c, "tr", s, ct) : Task.FromResult(Results.NotFound()));
else app.MapFallbackToFile("index.html", files);
app.Run();
public partial class Program { }

