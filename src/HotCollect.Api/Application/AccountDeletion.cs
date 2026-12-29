using System.Security.Claims;
using HotCollect.Domain;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

public record AccountDeletionInput(string? Confirmation);

/// <summary>Lets a person erase their own account. The erasing itself is one SQL function; see migration 020.</summary>
public sealed class AccountDeletion(Database database, AppleSignIn apple, PaymentService payments)
{
    public const string Path = "/api/v1/account/delete";
    public const string Phrase = "HESABIMI SİL";
    public static bool IsRequest(HttpRequest request) =>
        HttpMethods.IsPost(request.Method) && string.Equals(request.Path.Value?.TrimEnd('/'), Path, StringComparison.OrdinalIgnoreCase);

    public async Task Delete(ClaimsPrincipal principal, string? confirmation, CancellationToken ct)
    {
        if (confirmation?.Trim() != Phrase) throw new AppError(400, $"Onaylamak için {Phrase} yaz.");
        if (principal.IsInRole("Owner")) throw new AppError(403, "Kurucu Admin hesabı korunuyor; bu işlem uygulanamaz.");
        var user = AccessService.User(principal);
        // A deleted account must never be charged again, so this step has to succeed first.
        await payments.StopWeb(user, false, ct);
        // The stored token is needed for this, so it comes first. A failure at Apple never keeps the account alive.
        await apple.Revoke(user, ct);
        await using var db = await database.Open(ct);
        await Database.Execute(db, "SELECT hotcollect.erase_account(@u)", ct, ("u", user));
    }
}
