using System.Collections.Concurrent;
using System.Security.Claims;
using HotCollect.Domain;
using HotCollect.Infrastructure;

namespace HotCollect.Application;

public sealed record PlanInput(string Plan, string Reason, int Version, DateTimeOffset? Until = null);
public sealed record RenewInput(bool AutoRenew);
/// <summary>Total is null for Pro (no count); ResetsAt is null because the standard scans are given once.</summary>
public sealed record ScanRights(int Base, int? Override, int Limit, long Used, long StandardLeft, long Bonus, long? Total, DateTime? ResetsAt);

/// <summary>Standard and Pro. The plan is always worked out from the database; nothing a client sends can change it.</summary>
public sealed class MembershipService(Database database, SettingsService settings, PaymentService payments)
{
    /// <summary>The general limit until an administrator changes it. Lifetime of the account; there is no reset.</summary>
    public const int StandardAiScans = 5;
    /// <summary>SQL conditions for a row <c>u</c> of hotcollect.users. Administrators and the founder are always Pro.</summary>
    public const string Paid = "EXISTS(SELECT 1 FROM hotcollect.subscriptions ms WHERE ms.user_id=u.id AND ms.status='Active' AND (ms.paid_until IS NULL OR ms.paid_until>now()))";
    public const string Staff = "(EXISTS(SELECT 1 FROM hotcollect.owner_identity mo WHERE mo.user_id=u.id) OR EXISTS(SELECT 1 FROM hotcollect.admin_grants mg WHERE mg.user_id=u.id AND mg.active AND mg.role='Admin'))";
    public const string Pro = "(" + Staff + " OR " + Paid + ")";
    public const string AiUsed = "((SELECT count(*) FROM hotcollect.ai_usage ma WHERE ma.user_id=u.id)-(SELECT count(*) FROM hotcollect.ai_refunds mr JOIN hotcollect.ai_usage ma ON ma.id=mr.usage_id WHERE ma.user_id=u.id)-" + PointScans + "-" + BonusUsed + ")";
    /// <summary>Extra scans that were granted, converted or won and are still unused.</summary>
    public const string BonusScans = "(SELECT COALESCE(sum(mb.amount),0) FROM hotcollect.balance_entries mb WHERE mb.user_id=u.id AND mb.account='scan')";
    const string BonusUsed = "(SELECT COALESCE(-sum(mb.amount),0) FROM hotcollect.balance_entries mb WHERE mb.user_id=u.id AND mb.account='scan' AND mb.type IN ('ScanConsumption','ScanRefund'))";
    /// <summary>Hot Points earned with photos, plus or minus ledger entries, minus those paid for scans that succeeded.</summary>
    public const string HotPoints = "(COALESCE((SELECT sum(mp.points) FROM hotcollect.photo_rewards mp WHERE mp.user_id=u.id),0)+(SELECT COALESCE(sum(mb.amount),0) FROM hotcollect.balance_entries mb WHERE mb.user_id=u.id AND mb.account='point')-(SELECT COALESCE(sum(ps.points),0) " + Spent + "))";
    // A failed scan is in ai_refunds, so it took neither a right nor a point.
    const string Spent = "FROM hotcollect.ai_point_spends ps JOIN hotcollect.ai_usage ma ON ma.id=ps.usage_id WHERE ma.user_id=u.id AND NOT EXISTS(SELECT 1 FROM hotcollect.ai_refunds mr WHERE mr.usage_id=ps.usage_id)";
    const string PointScans = "(SELECT count(*) " + Spent + ")";

    /// <summary>A member's scan rights from one row with <c>pro, used, bonus, scan_limit</c>. Used up in this order: standard, bonus, then Hot Points if the member agrees.</summary>
    public static ScanRights Rights(Dictionary<string, object?> row, ScanSettings rules)
    {
        var own = row["scan_limit"] as int?; var used = Convert.ToInt64(row["used"]); var bonus = Convert.ToInt64(row["bonus"]); var limit = own ?? rules.BaseLimit;
        var left = Math.Max(0, limit - used);
        return new(rules.BaseLimit, own, limit, used, left, bonus, row["pro"] is true ? null : left + bonus, null);
    }

    /// <summary>For pages, which are not passed through the API's access check. An unknown account counts as exempt from ads.</summary>
    public async Task<(bool Staff, bool Pro)> Standing(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, $"SELECT {Staff} AS staff,{Pro} AS pro FROM hotcollect.users u WHERE u.id=@u", ct, ("u", user));
        return rows.Count == 0 ? (true, true) : (rows[0]["staff"] is true, rows[0]["pro"] is true);
    }

    public async Task<object> Read(string user, CancellationToken ct)
    {
        var price = await settings.Pricing(ct); var pay = await settings.Payments(ct); var rules = await settings.Scans(ct);
        await using var db = await database.Open(ct);
        var row = (await Database.Query(db, $"SELECT {Pro} AS pro,{Paid} AS paid,{AiUsed} AS used,{HotPoints} AS points,{BonusScans} AS bonus,u.scan_limit,u.public_id FROM hotcollect.users u WHERE u.id=@u", ct, ("u", user)))[0];
        var subscription = (await Database.Query(db, "SELECT source,paid_until,auto_renew,amount,currency,test FROM hotcollect.subscriptions WHERE user_id=@u AND status='Active' AND (paid_until IS NULL OR paid_until>now()) ORDER BY paid_until DESC NULLS FIRST LIMIT 1", ct, ("u", user))).FirstOrDefault();
        var pro = row["pro"] is true; var rights = Rights(row, rules);
        return new
        {
            plan = pro ? "Pro" : "Standard",
            // Staff are Pro without a subscription, so there is nothing to renew or cancel.
            staff = pro && row["paid"] is not true,
            subscription,
            // Bonus scans count in both numbers, so older apps show the right remainder without knowing about them.
            aiLimit = rights.Limit + rights.Bonus, aiUsed = rights.Used, aiLeft = rights.Total, scans = rights,
            // Without scans left, one scan costs one Hot Point.
            hotPoints = row["points"],
            // Null until an administrator has decided how many points one extra scan costs.
            pointsPerScan = rules.PointsPerScan,
            price = PriceView(price),
            // Lets the app stores tie a purchase to this account without learning who it is.
            accountToken = row["public_id"],
            stores = new { web = pay.Iyzico.Enabled, ios = pay.Apple.Enabled ? pay.Apple.ProductId : null, android = pay.Google.Enabled ? pay.Google.ProductId : null },
        };
    }
    public static object PriceView(PricingSettings p) => new { p.Amount, p.ListAmount, currency = "TRY", percent = p.Percent(), p.ShowOldPrice, p.TermsUrl, p.PrivacyUrl };

    public async Task SetPlan(ClaimsPrincipal actor, Guid id, PlanInput input, AccessService access, CancellationToken ct)
    {
        AccessService.Require(actor, "PlansManage"); var reason = AccessService.Reason(input.Reason);
        if (input.Plan is not ("Pro" or "Standard") || input.Until is not null && (input.Plan != "Pro" || input.Until <= DateTimeOffset.UtcNow)) throw new AppError(400, "Plan veya bitiş tarihi geçersiz.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var target = await access.Manageable(db, actor, id, ct); var user = (string)target["id"]!;
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "access:" + user));
        if (await Database.Execute(db, "UPDATE hotcollect.users SET access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'", ct, ("u", user), ("v", input.Version)) == 0) throw new AppError(409, "Kullanıcı değişti veya silinmiş; yenile.");
        var before = (await Database.Query(db, $"SELECT {Pro} AS pro FROM hotcollect.users u WHERE u.id=@u", ct, ("u", user)))[0]["pro"] is true;
        if (input.Plan == "Standard")
        {
            if ((await Database.Query(db, "SELECT 1 FROM hotcollect.subscriptions WHERE user_id=@u AND source IN ('apple','google') AND status='Active' AND paid_until>now()", ct, ("u", user))).Count > 0)
                throw new AppError(409, "Bu üyenin App Store veya Google Play aboneliği sürüyor. İptal ve iade yalnız mağazadan yapılabilir.");
            // Ends the web subscription so the card is not charged again. A refund is a separate step in iyzico's own panel.
            await payments.StopWeb(user, true, ct);
        }
        await Database.Execute(db, "UPDATE hotcollect.subscriptions SET status='Ended',updated_at=now() WHERE user_id=@u AND source='admin' AND status='Active'", ct, ("u", user));
        var grant = Guid.NewGuid();
        if (input.Plan == "Pro")
            await Database.Execute(db, "INSERT INTO hotcollect.subscriptions(id,user_id,source,external_id,status,paid_until,granted_by) VALUES(@id,@u,'admin',@id::text,'Active',@until,@a)", ct, ("id", grant), ("u", user), ("until", input.Until?.ToUniversalTime()), ("a", AccessService.User(actor)));
        await AccessService.Audit(db, AccessService.User(actor), user, "plan." + input.Plan, reason, new { plan = before ? "Pro" : "Standard" }, new { input.Plan, input.Until }, ct);
        await CommunityRules.Notice(db, user, "account.plan", grant, input.Plan == "Pro" ? "Hesabın Pro plana geçirildi. Sınırsız yapay zekâ taraması ve reklamsız kullanım açıldı." : "Hesabın Standart plana geçirildi. Koleksiyonundaki araçların aynen duruyor.", ct);
        await tx.CommitAsync(ct);
    }

    /// <summary>Only for the web subscription: phones manage theirs in the store's own settings.</summary>
    public async Task<object> Renew(string user, bool renew, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        // Close to the end the provider may already have been told to stop, so the choice is final by then.
        var n = await Database.Execute(db, "UPDATE hotcollect.subscriptions SET auto_renew=@r,updated_at=now() WHERE user_id=@u AND source='iyzico' AND status='Active' AND paid_until>now()+make_interval(days=>@days)", ct, ("r", renew), ("u", user), ("days", PaymentService.DecisionDays));
        if (n == 0) throw new AppError(409, "Yenileme seçimi bu abonelik için değiştirilemiyor. Süre dolduğunda yeniden Pro olabilirsin.");
        return await Read(user, ct);
    }

    public async Task<object> Summary(CancellationToken ct)
    {
        var rules = await settings.Scans(ct);
        await using var db = await database.Open(ct);
        return (await Database.Query(db, $"""
            WITH m AS MATERIALIZED (SELECT u.id,{Pro} AS pro,{AiUsed} AS used,{BonusScans} AS bonus,u.scan_limit,u.created_at FROM hotcollect.users u WHERE u.account_status<>'Deleted')
            SELECT count(*) AS members,count(*) FILTER(WHERE pro) AS pro,count(*) FILTER(WHERE NOT pro) AS standard,
             count(*) FILTER(WHERE NOT pro AND used>=coalesce(scan_limit,@limit) AND bonus=0) AS used_up,coalesce(sum(used),0)::bigint AS ai_scans,
             count(*) FILTER(WHERE created_at>now()-interval '30 days') AS joined_30,
             (SELECT count(DISTINCT user_id) FROM hotcollect.usage_days WHERE day>{Activity.Today}-7) AS active_7,
             (SELECT count(DISTINCT user_id) FROM hotcollect.usage_days WHERE day>{Activity.Today}-30) AS active_30
            FROM m
            """, ct, ("limit", rules.BaseLimit)))[0];
    }
}

/// <summary>Remembers on which days an account used the app. One small write per account and day.</summary>
public sealed class Activity(Database database)
{
    public const string Today = "(now() AT TIME ZONE 'Europe/Istanbul')::date";
    readonly ConcurrentDictionary<string, DateOnly> seen = new();
    static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Istanbul");

    public async Task Seen(string user, CancellationToken ct)
    {
        var today = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, Zone));
        if (seen.TryGetValue(user, out var last) && last == today) return;
        if (seen.Count > 50_000) seen.Clear();
        await using var db = await database.Open(ct);
        await Database.Execute(db, $"INSERT INTO hotcollect.usage_days(user_id,day) SELECT id,{Today} FROM hotcollect.users WHERE id=@u AND account_status<>'Deleted' ON CONFLICT DO NOTHING", ct, ("u", user));
        seen[user] = today;
    }
    public async Task Scanned(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        await Database.Execute(db, $"INSERT INTO hotcollect.usage_days(user_id,day,scans) SELECT id,{Today},1 FROM hotcollect.users WHERE id=@u AND account_status<>'Deleted' ON CONFLICT(user_id,day) DO UPDATE SET scans=hotcollect.usage_days.scans+1", ct, ("u", user));
    }
}
