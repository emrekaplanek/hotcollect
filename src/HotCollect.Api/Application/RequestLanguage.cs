using System.Globalization;
using System.Security.Claims;
using Microsoft.AspNetCore.Localization;
namespace HotCollect.Application;

public sealed class RequestLanguage : RequestCultureProvider
{
    public override async Task<ProviderCultureResult?> DetermineProviderCultureResult(HttpContext context)
    {
        var path=context.Request.Path.Value?.Split('/',StringSplitOptions.RemoveEmptyEntries);
        var locale=path is {Length:>0}?LocaleService.Normalize(path[0]):null;
        locale ??= LocaleService.Normalize(context.Request.Headers["X-HotCollect-Locale"].ToString());
        if(locale is null && context.User.Identity?.IsAuthenticated==true && context.Request.Path.StartsWithSegments("/api"))
            { var service=context.RequestServices.GetService<LocaleService>(); if(service is not null)locale=(await service.Read(context.User.FindFirstValue(ClaimTypes.NameIdentifier),context.RequestAborted)).Locale; }
        locale ??= LocaleService.Normalize(context.Request.Cookies["hc.locale"]);
        return locale is null?null:new ProviderCultureResult(locale);
    }
}
