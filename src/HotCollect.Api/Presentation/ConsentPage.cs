using System.Security.Cryptography;
using HotCollect.Application;

namespace HotCollect.Presentation;

public static class ConsentPage
{
    public static async Task Apply(HttpContext context, RequestDelegate next)
    {
        var request = context.Request;
        var home = request.Path == "/" || request.Path == "/index.html";
        var appPage = LocaleEndpoints.IsAppPath(request.Path);
        if ((!home && !appPage) || !HttpMethods.IsGet(request.Method) ||
            !request.Host.Host.Equals("hotcollect.app", StringComparison.OrdinalIgnoreCase))
        {
            await next(context);
            return;
        }

        var services = context.RequestServices;
        var ct = context.RequestAborted;
        var settings = services.GetRequiredService<SettingsService>();
        var stage = services.GetRequiredService<Deployment>().Stage;
        var ads = await settings.Ads(ct);
        if (AdPolicy.Web(ads, stage, request.Host.Host).Live)
        {
            // The existing ad page supplies its own script after consent.
            await next(context);
            return;
        }

        var file = services.GetRequiredService<IWebHostEnvironment>().WebRootFileProvider.GetFileInfo("index.html");
        if (!file.Exists) { await next(context); return; }
        using var reader = new StreamReader(file.CreateReadStream());
        var html = await reader.ReadToEndAsync(ct);
        if (appPage) html = LocaleEndpoints.AppHtml(html, System.Globalization.CultureInfo.CurrentUICulture.Name);
        var nonce = Convert.ToBase64String(RandomNumberGenerator.GetBytes(18));
        html = html.Replace("<script", $"<script nonce=\"{nonce}\"", StringComparison.Ordinal);
        const string publisher = "ca-pub-8760890204321897";
        var tags = $"<meta property=\"csp-nonce\" nonce=\"{nonce}\"><script nonce=\"{nonce}\" async crossorigin=\"anonymous\" src=\"https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={publisher}\"></script>";
        if (home) tags += $"<meta name=\"google-adsense-account\" content=\"{publisher}\">";
        html = html.Replace("</head>", tags + "</head>", StringComparison.Ordinal);

        // Auto ads are disabled in AdSense. No ad units are rendered while AdPolicy is off.
        // Restrict frames to Google's consent service, so advertising frames cannot load here.
        context.Response.Headers.ContentSecurityPolicy = $"default-src 'self'; script-src 'nonce-{nonce}' 'strict-dynamic' 'self'; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; media-src 'self' blob:; font-src 'self' data: https:; connect-src 'self' https:; frame-src https://fundingchoicesmessages.google.com; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'self'; base-uri 'self'; form-action 'self'";
        context.Response.Headers.CacheControl = "no-store";
        context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.WriteAsync(html, ct);
    }
}
