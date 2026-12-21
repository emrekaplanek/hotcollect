using System.Security.Claims;
using System.Text.Json;
using HotCollect.Application;

namespace HotCollect.Infrastructure;

public static class GoogleAdminAuthorization
{
    // Called only from Google's authenticated backchannel user-info event.
    public static void Apply(ClaimsIdentity identity, JsonElement providerUser, IConfiguration configuration)
    {
        foreach (var claim in identity.FindAll(identity.RoleClaimType).Where(c => c.Value == "Admin").ToArray())
            identity.RemoveClaim(claim);

        foreach (var claim in identity.FindAll(DevelopmentProfiles.VerifiedOwner).ToArray())
            identity.RemoveClaim(claim);

        foreach(var claim in identity.FindAll(AccessService.VerifiedEmail).Concat(identity.FindAll("hc:auth-time")).ToArray()) identity.RemoveClaim(claim);

        string? Field(string name) => providerUser.ValueKind == JsonValueKind.Object &&
            providerUser.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString() : null;
        bool Verified(string name) => providerUser.ValueKind == JsonValueKind.Object &&
            providerUser.TryGetProperty(name, out var value) &&
            (value.ValueKind == JsonValueKind.True || (value.ValueKind == JsonValueKind.String && value.GetString() == "true"));
        string[] Setting(string key) => configuration[key]?.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries) ?? [];

        var subject = identity.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        var providerSubject = Field("id") ?? Field("sub");
        if (string.IsNullOrWhiteSpace(subject) || subject != providerSubject) return;

        foreach(var old in identity.FindAll("hc:auth-time").ToArray()) identity.RemoveClaim(old);
        identity.AddClaim(new Claim("hc:auth-time",DateTimeOffset.UtcNow.ToUnixTimeSeconds().ToString(),ClaimValueTypes.Integer64,"Google"));
        var bySubject = Setting("Authentication:AdminUserIds").Contains(subject, StringComparer.Ordinal);
        var email = Field("email");
        var verifiedEmail = !string.IsNullOrWhiteSpace(email) &&
            string.Equals(identity.FindFirst(ClaimTypes.Email)?.Value, email, StringComparison.OrdinalIgnoreCase) &&
            (Verified("verified_email") || Verified("email_verified"));
        if (verifiedEmail) identity.AddClaim(new Claim(AccessService.VerifiedEmail, "true", ClaimValueTypes.String, "Google"));
        var byVerifiedEmail = verifiedEmail &&
            Setting("Authentication:AdminEmails").Contains(email, StringComparer.OrdinalIgnoreCase);
        if (byVerifiedEmail && DevelopmentProfiles.MatchesOwner(email, configuration))
            identity.AddClaim(new Claim(DevelopmentProfiles.VerifiedOwner, subject, ClaimValueTypes.String, "Google"));
        if (bySubject || byVerifiedEmail)
            identity.AddClaim(new Claim(identity.RoleClaimType, "Admin", ClaimValueTypes.String, "Google"));
    }
}
