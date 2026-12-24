using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;

namespace HotCollect.Infrastructure;

public static class DevelopmentProfiles
{
    internal const string VerifiedOwner = "hotcollect:verified-profile-owner";
    const string Mode = "hotcollect:local-mode";
    static readonly object OwnerTicket = new();

    public static bool MatchesOwner(string? email, IConfiguration config) =>
        !string.IsNullOrWhiteSpace(email) &&
        string.Equals(email, config["Development:ProfileOwnerEmail"]?.Trim(), StringComparison.OrdinalIgnoreCase) &&
        (config["Authentication:AdminEmails"] ?? "").Split(',', StringSplitOptions.TrimEntries)
            .Contains(email, StringComparer.OrdinalIgnoreCase);

    public static bool CanSwitch(HttpContext context) => context.Items.ContainsKey(OwnerTicket);
    public static string? Current(HttpContext context) =>
        context.Items[OwnerTicket] is AuthenticationTicket ticket && ticket.Properties.Items.TryGetValue(Mode, out var value) ? value : null;

    // Keep the Google identity in the protected ticket. Only the request sees the selected profile.
    public static async Task Apply(HttpContext context, RequestDelegate next)
    {
        // Profile switching rewrites the web cookie, so it does not exist for mobile sessions.
        if (MobileAuth.Bearer(context) is not null) { await next(context); return; }
        var config = context.RequestServices.GetRequiredService<IConfiguration>();
        var ticket = (await context.AuthenticateAsync(CookieAuthenticationDefaults.AuthenticationScheme)).Ticket;
        if (ticket?.Principal.Identity is ClaimsIdentity { IsAuthenticated: true } identity &&
            identity.FindFirst(ClaimTypes.NameIdentifier)?.Value is { Length: > 0 } subject &&
            identity.HasClaim(c => c.Type == VerifiedOwner && c.Issuer == "Google" && c.Value == subject) &&
            identity.HasClaim(c => c.Type == identity.RoleClaimType && c.Issuer == "Google" && c.Value == "Admin") &&
            MatchesOwner(identity.FindFirst(ClaimTypes.Email)?.Value, config))
        {
            context.Items[OwnerTicket] = ticket;
            var mode = Current(context);
            if (mode is "collector" or "second" or "admin")
            {
                var local = new ClaimsIdentity("LocalDevelopment");
                local.AddClaim(new Claim(ClaimTypes.NameIdentifier, "local-" + mode));
                local.AddClaim(new Claim(ClaimTypes.Name, mode switch {
                    "admin" => "Yerel Yönetici", "second" => "İkinci Kullanıcı", _ => "Yerel Koleksiyoncu"
                }));
                if (mode == "admin") local.AddClaim(new Claim(ClaimTypes.Role, "Admin"));
                context.User = new ClaimsPrincipal(local);
            }
        }
        await next(context);
    }

    public static async Task<IResult> Switch(string profile, HttpContext context)
    {
        if (context.Items[OwnerTicket] is not AuthenticationTicket ticket) return Results.Forbid();
        if (profile == "owner") ticket.Properties.Items.Remove(Mode);
        else if (profile is "collector" or "second" or "admin") ticket.Properties.Items[Mode] = profile;
        else return Results.BadRequest();
        await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, ticket.Principal, ticket.Properties);
        return Results.NoContent();
    }
}
