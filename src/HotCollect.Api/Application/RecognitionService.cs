using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class AiUsage(Database database, IConfiguration config)
{
    public async Task Reserve(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@u,0))", ct, ("u", "ai:" + user));
        var count = await Database.Query(db, "SELECT count(*) AS count FROM hotcollect.ai_usage WHERE user_id=@u AND created_at>now()-interval '24 hours'", ct, ("u", user));
        if ((long)count[0]["count"]! >= config.GetValue("Gemini:DailyUserLimit", 30)) throw new AppError(429, "Günlük görsel analiz limitin doldu.");
        await Database.Execute(db, "INSERT INTO hotcollect.ai_usage(id,user_id) VALUES(@id,@u)", ct, ("id", Guid.NewGuid()), ("u", user)); await tx.CommitAsync(ct);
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
        try
        {
            await usage.Reserve(user, ct);
            var ai = await analyzer.Analyze(clean.ToArray(), input.ScanType, null, ct);
            var matches = ai.IsMock ? [] : await matcher.Match(ai.Features, ct);
            var result = new { ai, matches, catalogVerified = false, requiresUserConfirmation = true };
            await Database.Execute(db, "UPDATE hotcollect.analyses SET result=@r::jsonb,status='Complete' WHERE id=@id", ct, ("id", id), ("r", JsonSerializer.Serialize(result, Json)));
            return new { id, result, cached = false };
        }
        // A failed or over-limit scan keeps no photos; otherwise repeated failures could fill the database.
        catch { await Database.Execute(db, "UPDATE hotcollect.analyses SET status='Failed',photos='[]'::jsonb WHERE id=@id", CancellationToken.None, ("id", id)); throw; }
    }
}
