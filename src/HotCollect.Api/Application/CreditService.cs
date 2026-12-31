using System.Security.Claims;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;

namespace HotCollect.Application;

public sealed record CreditInput(string Account, string Type, int Amount, string Reason, Guid Key);
public sealed record ScanLimitInput(int? Limit, string Reason, int Version);
public sealed record ConvertInput(int Scans, Guid Key);

/// <summary>
/// Bonus scans and Hot Points that are added, taken back or converted. Every change is one new row of an append-only
/// ledger, written while the member's own lock is held; a balance can therefore neither be spent twice nor go below zero.
/// </summary>
public sealed class CreditService(Database database, SettingsService settings)
{
    public const string Scan = "scan", Point = "point";
    /// <summary>The same lock as for taking a scan right, so both can never read the same balance at once.</summary>
    public static Task Lock(NpgsqlConnection db, string user, CancellationToken ct) => Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@u,0))", ct, ("u", "ai:" + user));

    static async Task<int> Balance(NpgsqlConnection db, string user, string account, CancellationToken ct) =>
        Convert.ToInt32((await Database.Query(db, $"SELECT {(account == Scan ? MembershipService.BonusScans : MembershipService.HotPoints)} AS n FROM hotcollect.users u WHERE u.id=@u", ct, ("u", user)))[0]["n"]);

    /// <summary>
    /// Adds one ledger row. The caller holds <see cref="Lock"/> in an open transaction. A repeated key changes nothing and
    /// returns false. Later sources of rights (campaigns, verified rewarded ads) use this too, with the provider's
    /// transaction number as the key.
    /// </summary>
    public static async Task<bool> Add(NpgsqlConnection db, string user, string account, string type, int amount, string reason, string? reference, string? by, string key, CancellationToken ct)
    {
        var old = await Database.Query(db, "SELECT user_id,account,type,amount FROM hotcollect.balance_entries WHERE idempotency_key=@k", ct, ("k", key));
        if (old.Count > 0)
            return (string)old[0]["user_id"]! == user && (string)old[0]["account"]! == account && (string)old[0]["type"]! == type && (int)old[0]["amount"]! == amount
                ? false : throw new AppError(409, "Bu işlem numarası başka bir işlemde kullanıldı.");
        var before = await Balance(db, user, account, ct);
        if (before + (long)amount is < 0 or > 1_000_000_000) throw new AppError(409, amount < 0 ? $"Bakiye yetersiz: en fazla {before} düşülebilir." : "Bakiye üst sınırı aşılıyor.");
        await Database.Execute(db, "INSERT INTO hotcollect.balance_entries(id,user_id,account,type,amount,balance_before,balance_after,reason,reference,performed_by,idempotency_key) VALUES(@id,@u,@a,@t,@n,@b,@b+@n,@r,@ref,@by,@k)", ct,
            ("id", Guid.NewGuid()), ("u", user), ("a", account), ("t", type), ("n", amount), ("b", before), ("r", reason), ("ref", reference), ("by", by), ("k", key));
        return true;
    }

    public async Task Change(ClaimsPrincipal actor, Guid id, CreditInput input, AccessService access, CancellationToken ct)
    {
        AccessService.Require(actor, "CreditsManage"); var reason = AccessService.Reason(input.Reason);
        if (input.Account is not (Scan or Point) || input.Key == Guid.Empty || input.Amount is 0 or < -1_000_000 or > 1_000_000
            || !(input.Type == "AdminGrant" && input.Amount > 0 || input.Type == "AdminDeduction" && input.Amount < 0 || input.Type == "AdminAdjustment"))
            throw new AppError(400, "İşlem türünü ve miktarı kontrol et.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var target = await access.Manageable(db, actor, id, ct); var user = (string)target["id"]!;
        if ((string)target["account_status"]! == "Deleted") throw new AppError(409, "Silinmiş hesaba işlem yapılamaz.");
        await Lock(db, user, ct);
        var before = await Balance(db, user, input.Account, ct); var by = AccessService.User(actor);
        if (!await Add(db, user, input.Account, input.Type, input.Amount, reason, null, by, "admin:" + input.Key, ct)) return;
        await AccessService.Audit(db, by, user, "credits." + input.Account, reason, new { balance = before }, new { input.Type, input.Amount, balance = before + input.Amount }, ct);
        var what = input.Account == Scan ? "yapay zekâ tarama hakkı" : "Hot Point";
        await CommunityRules.Notice(db, user, "account.credits", input.Key, input.Amount > 0 ? $"Hesabına {input.Amount} {what} eklendi." : $"Hesabından {-input.Amount} {what} düşüldü. Açıklama: {reason}", ct);
        await tx.CommitAsync(ct);
    }

    public async Task SetLimit(ClaimsPrincipal actor, Guid id, ScanLimitInput input, AccessService access, CancellationToken ct)
    {
        AccessService.Require(actor, "CreditsManage"); var reason = AccessService.Reason(input.Reason);
        if (input.Limit is < 0 or > 100000) throw new AppError(400, "Kişisel limit 0 ile 100.000 arasında olmalı.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var target = await access.Manageable(db, actor, id, ct); var user = (string)target["id"]!;
        await Lock(db, user, ct);
        var before = (await Database.Query(db, "SELECT scan_limit FROM hotcollect.users WHERE id=@u", ct, ("u", user)))[0]["scan_limit"];
        if (await Database.Execute(db, "UPDATE hotcollect.users SET scan_limit=@l::integer,access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'", ct, ("l", input.Limit), ("u", user), ("v", input.Version)) == 0) throw new AppError(409, "Kullanıcı değişti veya silinmiş; yenile.");
        await AccessService.Audit(db, AccessService.User(actor), user, input.Limit is null ? "scan-limit.removed" : "scan-limit.set", reason, new { limit = before }, new { limit = input.Limit }, ct);
        await tx.CommitAsync(ct);
    }

    /// <summary>Takes the points and gives the scans in one transaction. Closed until an administrator has set a rate.</summary>
    public async Task Exchange(string user, ConvertInput input, CancellationToken ct)
    {
        if ((await settings.Scans(ct)).PointsPerScan is not { } rate) throw new AppError(409, "Hot Point dönüşümü henüz açılmadı.");
        if (input.Scans is < 1 or > 100 || input.Key == Guid.Empty) throw new AppError(400, "1 ile 100 arasında tarama hakkı seç.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await Lock(db, user, ct);
        var cost = checked(rate * input.Scans); var reference = input.Key.ToString();
        // The key is looked up first: a repeated request succeeds even if the rate or the balance has changed since.
        if ((await Database.Query(db, "SELECT 1 FROM hotcollect.balance_entries WHERE idempotency_key=@k AND user_id=@u", ct, ("k", "convert:" + reference + ":scan"), ("u", user))).Count > 0) return;
        if (await Balance(db, user, Point, ct) < cost) throw new AppError(409, $"Bu dönüşüm için {cost} Hot Point gerekli.");
        await Add(db, user, Point, "HotPointConversion", -cost, $"{input.Scans} tarama hakkına dönüştürüldü.", reference, null, "convert:" + reference + ":point", ct);
        await Add(db, user, Scan, "HotPointConversion", input.Scans, $"{cost} Hot Point karşılığı.", reference, null, "convert:" + reference + ":scan", ct);
        await tx.CommitAsync(ct);
    }

    /// <summary>One member's rights and points for the administrator, with the latest movements from all ledgers.</summary>
    public async Task<object> Detail(ClaimsPrincipal actor, Guid id, int page, CancellationToken ct)
    {
        if (!actor.IsInRole("Owner") && !actor.HasClaim("hc:permission", "CreditsManage")) AccessService.Require(actor, "UsersRead");
        if (page is < 1 or > 100000) throw new AppError(400, "Geçersiz sayfa.");
        var rules = await settings.Scans(ct);
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, $"SELECT u.id,u.access_version,u.scan_limit,{MembershipService.Pro} AS pro,{MembershipService.AiUsed} AS used,{MembershipService.BonusScans} AS bonus,{MembershipService.HotPoints} AS points FROM hotcollect.users u WHERE u.public_id=@id", ct, ("id", id));
        if (rows.Count == 0) throw new AppError(404, "Kullanıcı bulunamadı.");
        var r = rows[0]; var rights = MembershipService.Rights(r, rules);
        var entries = await Database.Query(db, $"""
            SELECT e.*,p.display_name AS performed_by FROM (
              SELECT id,account,type,amount,balance_before,balance_after,reason,reference,performed_by AS actor,created_at FROM hotcollect.balance_entries WHERE user_id=@u
              UNION ALL SELECT r.photo_id,'point','PhotoReward',r.points,NULL,NULL,'Onaylanan fotoğraf',r.variant_id::text,NULL,r.created_at FROM hotcollect.photo_rewards r WHERE r.user_id=@u
              UNION ALL SELECT a.id,'point','ScanConsumption',-s.points,NULL,NULL,'Hot Point ile tarama',a.analysis_id::text,NULL,s.created_at FROM hotcollect.ai_point_spends s JOIN hotcollect.ai_usage a ON a.id=s.usage_id WHERE a.user_id=@u
              UNION ALL SELECT a.id,'point','ScanRefund',s.points,NULL,NULL,'Başarısız tarama iade edildi',a.analysis_id::text,NULL,f.created_at FROM hotcollect.ai_point_spends s JOIN hotcollect.ai_usage a ON a.id=s.usage_id JOIN hotcollect.ai_refunds f ON f.usage_id=a.id WHERE a.user_id=@u
              UNION ALL SELECT a.id,'standard','ScanConsumption',-1,NULL,NULL,'Tarama',a.analysis_id::text,NULL,a.created_at FROM hotcollect.ai_usage a WHERE a.user_id=@u AND {Standard}
              UNION ALL SELECT a.id,'standard','ScanRefund',1,NULL,NULL,'Başarısız tarama iade edildi',a.analysis_id::text,NULL,f.created_at FROM hotcollect.ai_usage a JOIN hotcollect.ai_refunds f ON f.usage_id=a.id WHERE a.user_id=@u AND {Standard}
            ) e LEFT JOIN hotcollect.users p ON p.id=e.actor ORDER BY e.created_at DESC,e.id,e.amount LIMIT 21 OFFSET @offset
            """, ct, ("u", r["id"]), ("offset", (page - 1) * 20));
        foreach (var e in entries) e.Remove("actor");
        return new { version = r["access_version"], pro = r["pro"], rights, hotPoints = r["points"], pointsPerScan = rules.PointsPerScan, entries = entries.Take(20), hasMore = entries.Count > 20, page };
    }
    const string Standard = "NOT EXISTS(SELECT 1 FROM hotcollect.ai_point_spends s WHERE s.usage_id=a.id) AND NOT EXISTS(SELECT 1 FROM hotcollect.balance_entries b WHERE b.user_id=a.user_id AND b.type='ScanConsumption' AND b.reference=a.id::text)";
}
