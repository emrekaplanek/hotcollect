using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class AiUsage(Database database, IConfiguration config, SettingsService settings)
{
    /// <summary>
    /// Takes one right before Gemini is called. Order: the member's standard scans (lifetime of the account), then bonus
    /// scans, then one Hot Point if the member agreed to it. Pro has no count, only the per-minute limit.
    /// </summary>
    public async Task<Guid> Reserve(string user, bool useHotPoint, CancellationToken ct, Guid? analysis = null)
    {
        var rules = await settings.Scans(ct);
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await CreditService.Lock(db, user, ct);
        var row = (await Database.Query(db, $"SELECT {MembershipService.Pro} AS pro,{MembershipService.AiUsed} AS used,{MembershipService.BonusScans} AS bonus,u.scan_limit,{MembershipService.HotPoints} AS points,(SELECT count(*) FROM hotcollect.ai_usage a WHERE a.user_id=u.id AND a.created_at>now()-interval '24 hours') AS today FROM hotcollect.users u WHERE u.id=@u", ct, ("u", user)))[0];
        var rights = MembershipService.Rights(row, rules); bool bonus = false, pay = false;
        if (row["pro"] is not true)
        {
            bonus = rights.StandardLeft == 0 && rights.Bonus > 0;
            // A point is only taken when the member chose to pay with it; an older app never does so by accident.
            pay = rights.Total == 0;
            if (pay && useHotPoint && Convert.ToInt64(row["points"]) < 1) throw new AppError(402, "Hot Point'in kalmadı. Pro ile sınırsız tarayabilirsin.", "pro_required");
            if (pay && !useHotPoint) throw new AppError(402, "Standart plandaki yapay zekâ tarama haklarını kullandın. Pro ile sınırsız tarayabilirsin.", "pro_required");
            // Failed attempts give the right back, so they need their own ceiling.
            if ((long)row["today"]! >= config.GetValue("Gemini:DailyUserLimit", 30)) throw new AppError(429, "Günlük görsel analiz limitin doldu.");
        }
        var id = Guid.NewGuid();
        await Database.Execute(db, "INSERT INTO hotcollect.ai_usage(id,user_id,analysis_id) VALUES(@id,@u,@analysis::uuid)", ct, ("id", id), ("u", user), ("analysis", analysis));
        if (bonus) await CreditService.Add(db, user, CreditService.Scan, "ScanConsumption", -1, "Yapay zekâ taraması", id.ToString(), null, "scan:" + id, ct);
        if (pay) await Database.Execute(db, "INSERT INTO hotcollect.ai_point_spends(usage_id) VALUES(@id)", ct, ("id", id));
        await tx.CommitAsync(ct);
        return id;
    }
    /// <summary>Gives back exactly what the scan had taken. Calling it again changes nothing.</summary>
    public async Task Refund(Guid usage)
    {
        var ct = CancellationToken.None;
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT user_id FROM hotcollect.ai_usage WHERE id=@id", ct, ("id", usage)); if (rows.Count == 0) return;
        var user = (string)rows[0]["user_id"]!; await CreditService.Lock(db, user, ct);
        if (await Database.Execute(db, "INSERT INTO hotcollect.ai_refunds(usage_id) VALUES(@id) ON CONFLICT DO NOTHING", ct, ("id", usage)) == 0) return;
        if ((await Database.Query(db, "SELECT 1 FROM hotcollect.balance_entries WHERE idempotency_key=@k", ct, ("k", "scan:" + usage))).Count > 0)
            await CreditService.Add(db, user, CreditService.Scan, "ScanRefund", 1, "Başarısız tarama iade edildi", usage.ToString(), null, "refund:" + usage, ct);
        await tx.CommitAsync(ct);
    }
    /// <summary>A restart in the middle of a scan leaves its right taken without a result. Those are given back here.</summary>
    public async Task<int> Release(CancellationToken ct)
    {
        List<Dictionary<string, object?>> open;
        await using (var db = await database.Open(ct))
            open = await Database.Query(db, """
                SELECT m.id FROM hotcollect.ai_usage m JOIN hotcollect.analyses a ON a.id=m.analysis_id
                WHERE m.created_at<now()-interval '15 minutes' AND NOT EXISTS(SELECT 1 FROM hotcollect.ai_refunds f WHERE f.usage_id=m.id)
                 AND (a.status<>'Complete' OR EXISTS(SELECT 1 FROM hotcollect.ai_usage later WHERE later.analysis_id=m.analysis_id AND later.created_at>m.created_at AND NOT EXISTS(SELECT 1 FROM hotcollect.ai_refunds f WHERE f.usage_id=later.id)))
                LIMIT 200
                """, ct);
        foreach (var row in open) await Refund((Guid)row["id"]!);
        return open.Count;
    }
}
public sealed class RecognitionService(Database database, IVehicleAnalyzer analyzer, CatalogMatcher matcher, AiUsage usage)
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    public async Task<object> Analyze(string user, RecognitionInput input, CancellationToken ct)
    {
        if (!input.AiConsent) throw new AppError(400, "Fotoğrafların Google Gemini'ye gönderilmesi için onayın gerekir.");
        if (input.ScanType is not ("Carded" or "Loose") || input.Images is null || input.Images.Length is < 1 or > 4) throw new AppError(400, "Tarama türü ve 1–4 fotoğraf seç.");
        var clean = new List<ScanImage>();
        foreach (var image in input.Images) clean.Add(new("image/jpeg", Convert.ToBase64String(await ImageProcessor.Clean(image, ct))));
        var photos = JsonSerializer.Serialize(clean, Json);
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(input.ScanType + photos)));
        var id = Guid.NewGuid();
        await using var db = await database.Open(ct);
        await using (var tx = await db.BeginTransactionAsync(ct))
        {
            await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", user + hash));
            var old = await Database.Query(db, "SELECT id,status,result,created_at FROM hotcollect.analyses WHERE user_id=@u AND request_hash=@hash FOR UPDATE", ct, ("u", user), ("hash", hash));
            if (old.Count > 0)
            {
                id = (Guid)old[0]["id"]!;
                if ((string)old[0]["status"]! == "Complete") return new { id, result = old[0]["result"], cached = true };
                if ((string)old[0]["status"]! == "Processing" && (DateTime)old[0]["created_at"]! > DateTime.UtcNow.AddMinutes(-3)) throw new AppError(409, "Bu fotoğraflar zaten analiz ediliyor.");
                await Database.Execute(db, "UPDATE hotcollect.analyses SET status='Processing',created_at=now(),admin_visible=true,photos=@photos::jsonb WHERE id=@id", ct, ("id", id), ("photos", photos));
            }
            else await Database.Execute(db, "INSERT INTO hotcollect.analyses(id,user_id,request_hash,scan_type,photos) VALUES(@id,@u,@hash,@type,@photos::jsonb)", ct, ("id", id), ("u", user), ("hash", hash), ("type", input.ScanType), ("photos", photos));
            await tx.CommitAsync(ct);
        }
        Guid? right = null;
        try
        {
            right = await usage.Reserve(user, input.UseHotPoint, ct, id);
            var ai = await analyzer.Analyze(clean.ToArray(), input.ScanType, null, ct);
            var matches = ai.IsMock ? [] : await matcher.Match(ai.Features, ct);
            var result = new { ai, matches, catalogVerified = false, requiresUserConfirmation = true };
            await Database.Execute(db, "UPDATE hotcollect.analyses SET result=@r::jsonb,status='Complete' WHERE id=@id", ct, ("id", id), ("r", JsonSerializer.Serialize(result, Json)));
            return new { id, result, cached = false };
        }
        // A failed or over-limit scan keeps no photos; otherwise repeated failures could fill the database.
        catch
        {
            if (right is { } used) await usage.Refund(used);
            await Database.Execute(db, "UPDATE hotcollect.analyses SET status='Failed',photos='[]'::jsonb WHERE id=@id", CancellationToken.None, ("id", id)); throw;
        }
    }
}
