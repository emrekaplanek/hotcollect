using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

// Scans sent for image analysis. Card text read on the device never reaches the server, so it is not listed here.
public sealed class ScanService(Database database)
{
    // The scan screens and docs/PRIVACY.md tell people this number; change them together.
    public const int RetentionDays = 30;
    const int Size = 20;
    // An open verification request still needs its photos.
    const string Requested = "EXISTS(SELECT 1 FROM hotcollect.verifications r LEFT JOIN hotcollect.verification_analyses va ON va.request_id=r.id WHERE (r.analysis_id=a.id OR va.analysis_id=a.id) AND r.status IN ('Pending','InReview','AdditionalInformationRequired'))";
    const string Linked = "EXISTS(SELECT 1 FROM hotcollect.verifications r WHERE r.analysis_id=a.id) OR EXISTS(SELECT 1 FROM hotcollect.verification_analyses va WHERE va.analysis_id=a.id)";
    const string Expired = "a.created_at<now()-make_interval(days=>@days)";
    const string Stored = $"a.status='Complete' AND a.photo_count>0 AND (NOT ({Expired}) OR {Requested})";
    const string Fields = $"a.id,a.scan_type,a.created_at,a.photo_count,a.result->'ai'->'features'->>'modelName' AS model_name,CASE WHEN NOT {Requested} THEN a.created_at+make_interval(days=>@days) END AS expires_at";

    static int Page(int? page) => page is null or >= 1 and <= 100000 ? page ?? 1 : throw new AppError(400, "Geçersiz sayfa.");

    public async Task<object> Mine(string user, int? page, CancellationToken ct)
    {
        var current = Page(page);
        await using var db = await database.Open(ct);
        var items = await Database.Query(db, $"SELECT {Fields} FROM hotcollect.analyses a WHERE a.user_id=@u AND {Stored} ORDER BY a.created_at DESC,a.id LIMIT @size OFFSET @offset", ct,
            ("u", user), ("days", RetentionDays), ("size", Size), ("offset", (current - 1) * Size));
        var total = await Database.Query(db, $"SELECT count(*) AS total FROM hotcollect.analyses a WHERE a.user_id=@u AND {Stored}", ct, ("u", user), ("days", RetentionDays));
        return new { items, total = total[0]["total"], page = current, pageSize = Size };
    }

    public async Task<object> All(string? q, int? page, CancellationToken ct)
    {
        var current = Page(page); q = q?.Trim() ?? "";
        if (q.Length > 100) throw new AppError(400, "Arama çok uzun.");
        const string from = $"FROM hotcollect.analyses a JOIN hotcollect.users u ON u.id=a.user_id LEFT JOIN hotcollect.garages g ON g.user_id=u.id WHERE a.admin_visible AND {Stored} AND (@q='' OR u.display_name ILIKE '%'||@q||'%' OR g.username ILIKE '%'||@q||'%')";
        await using var db = await database.Open(ct);
        var items = await Database.Query(db, $"SELECT {Fields},u.display_name AS member_name,g.username {from} ORDER BY a.created_at DESC,a.id LIMIT @size OFFSET @offset", ct,
            ("q", Database.Like(q)), ("days", RetentionDays), ("size", Size), ("offset", (current - 1) * Size));
        var total = await Database.Query(db, $"SELECT count(*) AS total {from}", ct, ("q", Database.Like(q)), ("days", RetentionDays));
        return new { items, total = total[0]["total"], page = current, pageSize = Size };
    }

    // Opening someone's photos is recorded before they are returned; without the record nothing is shown.
    public async Task<object> Review(string admin, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, $"SELECT {Fields},a.photos,a.result,u.display_name AS member_name,g.username FROM hotcollect.analyses a JOIN hotcollect.users u ON u.id=a.user_id LEFT JOIN hotcollect.garages g ON g.user_id=u.id WHERE a.id=@id AND a.admin_visible AND {Stored}", ct, ("id", id), ("days", RetentionDays));
        if (rows.Count == 0) throw new AppError(404, "Tarama bulunamadı veya süresi doldu.");
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason) VALUES(@key,@a,'scan.view',@id,'Üyenin tarama fotoğrafları açıldı.')", ct, ("key", Guid.NewGuid()), ("a", admin), ("id", id));
        await tx.CommitAsync(ct);
        return rows[0];
    }

    /// <summary>Deletes expired scans. One that belongs to a closed request stays as text, because the request refers to it.</summary>
    public async Task<int> Purge(CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        return await Database.Execute(db, $"DELETE FROM hotcollect.analyses a WHERE {Expired} AND NOT ({Linked})", ct, ("days", RetentionDays))
            + await Database.Execute(db, $"UPDATE hotcollect.analyses a SET photos='[]'::jsonb WHERE {Expired} AND a.photo_count>0 AND NOT {Requested}", ct, ("days", RetentionDays));
    }
}

public sealed class ScanCleanup(IServiceScopeFactory scopes, ILogger<ScanCleanup> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            try
            {
                using var scope = scopes.CreateScope();
                var count = await scope.ServiceProvider.GetRequiredService<ScanService>().Purge(ct);
                var released = await scope.ServiceProvider.GetRequiredService<AiUsage>().Release(ct);
                if (released > 0) log.LogInformation("Interrupted scans given back: {Count}", released);
                if (count > 0) log.LogInformation("Expired scans removed: {Count}", count);
            }
            catch (Exception e) when (!ct.IsCancellationRequested) { log.LogWarning("Expired scans could not be removed ({Type}); trying again in an hour", e.GetType().Name); }
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
