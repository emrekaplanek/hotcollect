using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public record ProblemReportInput(string? Message, string? Client = null, string? AppVersion = null);
public record ProblemResolutionInput(string? Resolution = null);

// Technical problems people report from the help page; administrators read and close them in the admin panel.
public sealed class ProblemReportService(Database database)
{
    const int HourlyLimit = 5;

    public async Task<object> Submit(string user, ProblemReportInput input, CancellationToken ct)
    {
        var message = input.Message?.Trim() ?? "";
        if (message.Length is < 10 or > 2000) throw new AppError(400, "Sorunu 10 ile 2000 karakter arasında anlat.");
        var client = input.Client ?? "web";
        if (client is not ("web" or "ios" or "android")) throw new AppError(400, "Geçersiz uygulama bilgisi.");
        var version = input.AppVersion?.Trim() ?? "";
        if (version.Length > 40 || version.Any(char.IsControl)) throw new AppError(400, "Geçersiz sürüm bilgisi.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        // One report at a time per account, so parallel requests cannot pass the hourly limit.
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "problem:" + user));
        var recent = await Database.Query(db, "SELECT count(*) AS n FROM hotcollect.problem_reports WHERE user_id=@u AND created_at>now()-interval '1 hour'", ct, ("u", user));
        if ((long)recent[0]["n"]! >= HourlyLimit) throw new AppError(429, "Kısa sürede çok sayıda bildirim gönderdin. Biraz sonra tekrar dene.");
        var id = Guid.NewGuid();
        await Database.Execute(db, "INSERT INTO hotcollect.problem_reports(id,user_id,message,client,app_version) VALUES(@id,@u,@m,@c,@v)", ct,
            ("id", id), ("u", user), ("m", message), ("c", client), ("v", version));
        await tx.CommitAsync(ct);
        return new { id, status = "Open" };
    }

    public async Task<object> List(string? status, int? page, CancellationToken ct)
    {
        const int size = 20; var current = Math.Clamp(page ?? 1, 1, 100000); status ??= "Open";
        if (status is not ("Open" or "Resolved")) throw new AppError(400, "Geçersiz durum.");
        await using var db = await database.Open(ct);
        // Oldest open report first; the latest result first once closed.
        var order = status == "Open" ? "r.created_at,r.id" : "r.reviewed_at DESC,r.id";
        var items = await Database.Query(db, $"SELECT r.id,r.message,r.client,r.app_version,r.status,r.created_at,r.reviewed_at,r.resolution,u.display_name AS reporter_name,a.display_name AS reviewer_name FROM hotcollect.problem_reports r JOIN hotcollect.users u ON u.id=r.user_id LEFT JOIN hotcollect.users a ON a.id=r.reviewed_by WHERE r.status=@s ORDER BY {order} LIMIT @size OFFSET @offset", ct,
            ("s", status), ("size", size), ("offset", (current - 1) * size));
        var total = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.problem_reports WHERE status=@s", ct, ("s", status));
        return new { items, total = total[0]["total"], page = current, pageSize = size };
    }

    public async Task Resolve(string admin, Guid id, ProblemResolutionInput input, CancellationToken ct)
    {
        var resolution = input.Resolution?.Trim() ?? "";
        if (resolution.Length > 1000) throw new AppError(400, "Yanıt en fazla 1000 karakter olabilir.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "UPDATE hotcollect.problem_reports SET status='Resolved',reviewed_by=@a,reviewed_at=now(),resolution=@r WHERE id=@id AND status='Open' RETURNING user_id", ct, ("a", admin), ("r", resolution), ("id", id));
        if (rows.Count == 0) throw new AppError(409, "Bildirim bulunamadı ya da zaten sonuçlandı.");
        // The audit entry outlives the account, so it never repeats what the person wrote.
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'problem.resolve',@id,@r,'{\"status\":\"Open\"}'::jsonb,'{\"status\":\"Resolved\"}'::jsonb)", ct,
            ("key", Guid.NewGuid()), ("a", admin), ("id", id), ("r", resolution.Length == 0 ? "Yanıt yazılmadan sonuçlandırıldı." : resolution));
        await Database.Execute(db, "INSERT INTO hotcollect.notifications(id,user_id,message) VALUES(@id,@u,@m)", ct,
            ("id", Guid.NewGuid()), ("u", (string)rows[0]["user_id"]!), ("m", "Bildirdiğin teknik sorun incelendi." + (resolution.Length == 0 ? "" : " Yanıt: " + resolution)));
        await tx.CommitAsync(ct);
    }
}
