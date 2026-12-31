using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.Extensions.Caching.Memory;

namespace HotCollect.Application;

public sealed record CheckoutInput(string Name, string Surname, string Phone, string IdentityNumber, string Address, string City, string ZipCode = "", bool AcceptTerms = false);
public sealed record StorePurchaseInput(string Store, string Token);

/// <summary>
/// Turns confirmed payments into Pro time. Nothing a browser, phone or webhook says is trusted: each only names a
/// purchase, and the paid period is read from iyzico, Google or a document signed by Apple.
/// </summary>
public sealed class PaymentService(Database database, SettingsService settings, Iyzico iyzico, GooglePlay google, IMemoryCache pages, ILogger<PaymentService> log)
{
    /// <summary>
    /// A web subscription renews only for members who asked for it after buying. For everyone else the provider is told
    /// to stop this many days before the period ends, so several failed attempts still leave time.
    /// </summary>
    public const int DecisionDays = 5;
    static bool Ready(IyzicoSettings s) => s.ApiKey != "" && s.SecretKey != "" && s.PlanCode != "";

    public async Task<object> StartWeb(ClaimsPrincipal principal, CheckoutInput input, string origin, CancellationToken ct)
    {
        var pay = (await settings.Payments(ct)).Iyzico; var user = AccessService.User(principal);
        if (!pay.Enabled || !Ready(pay)) throw new AppError(503, "Web üzerinden ödeme henüz açılmadı.");
        // Test cards must never buy a real member a year of Pro.
        if (pay.Sandbox && !principal.IsInRole("Admin")) throw new AppError(503, "Ödeme sistemi deneme aşamasında. Kısa süre sonra yeniden dene.");
        if (principal.FindFirstValue(ClaimTypes.Email) is not { Length: > 0 } email) throw new AppError(400, "Ödeme için e-posta adresi olan bir hesapla giriş yap.");
        if (!input.AcceptTerms) throw new AppError(400, "Devam etmek için sözleşmeyi onayla.");
        string Field(string? value, int max, string name) => value?.Trim() is { Length: > 0 } x && x.Length <= max && !x.Any(char.IsControl) ? x : throw new AppError(400, $"{name} alanını kontrol et.");
        var phone = Regex.Replace(input.Phone ?? "", @"[\s()-]", ""); phone = phone.StartsWith("+90") ? phone[3..] : phone.StartsWith('0') ? phone[1..] : phone;
        if (!Regex.IsMatch(phone, @"\A5[0-9]{9}\z")) throw new AppError(400, "Cep telefonunu 5 ile başlayan 10 hane olarak yaz.");
        if (!Regex.IsMatch(input.IdentityNumber ?? "", @"\A[1-9][0-9]{10}\z")) throw new AppError(400, "T.C. kimlik numarası 11 rakam olmalı.");
        var buyer = input with { Name = Field(input.Name, 60, "Ad"), Surname = Field(input.Surname, 60, "Soyad"), Phone = "+90" + phone, Address = Field(input.Address, 300, "Adres"), City = Field(input.City, 60, "Şehir"), ZipCode = Regex.IsMatch(input.ZipCode ?? "", @"\A[0-9]{5}\z") ? input.ZipCode! : "00000" };
        await using var db = await database.Open(ct);
        if (!pay.Sandbox && (await Database.Query(db, $"SELECT {MembershipService.Pro} AS pro FROM hotcollect.users u WHERE u.id=@u", ct, ("u", user)))[0]["pro"] is true) throw new AppError(409, "Hesabın zaten Pro.");
        var id = Guid.NewGuid();
        var form = await iyzico.Start(pay, id, origin + CallbackPath, email, buyer, ct);
        await Database.Execute(db, "INSERT INTO hotcollect.subscriptions(id,user_id,source,external_id,checkout_token,status,test) VALUES(@id,@u,'iyzico',@id::text,@t,'Pending',@test)", ct, ("id", id), ("u", user), ("t", form.Token), ("test", pay.Sandbox));
        pages.Set("checkout:" + id, (user, form.Html), TimeSpan.FromMinutes(25));
        return new { url = "/odeme/" + id };
    }
    public const string CallbackPath = "/odeme/sonuc";
    public const string CheckoutPolicy = "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://*.iyzipay.com https://*.iyzico.com; style-src 'unsafe-inline' https://*.iyzipay.com https://*.iyzico.com; font-src data: https://*.iyzipay.com https://*.iyzico.com; img-src data: https:; connect-src https://*.iyzipay.com https://*.iyzico.com; frame-src https:; form-action https:; base-uri 'none'; frame-ancestors 'none'";

    /// <summary>A page of its own for iyzico's form, so the rest of the site keeps its strict script rules.</summary>
    public string Page(Guid id, string user)
    {
        if (!pages.TryGetValue("checkout:" + id, out (string User, string Html) page) || page.User != user) throw new AppError(404, "Ödeme sayfasının süresi doldu. Fiyatlandırma sayfasından yeniden başlat.");
        return $"<!doctype html><html lang=\"tr\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>HotCollect Pro · Ödeme</title><style>body{{font-family:system-ui,sans-serif;margin:0;background:#f4f4f1;color:#1c1f24}}main{{max-width:560px;margin:0 auto;padding:24px 16px}}a{{color:inherit;display:inline-flex;min-height:44px;align-items:center}}</style></head><body><main><a href=\"/#pro\">Vazgeç ve geri dön</a><h1>HotCollect Pro</h1><p>Kart bilgilerin yalnız iyzico'nun formuna yazılır; HotCollect bu bilgileri görmez.</p><div id=\"iyzipay-checkout-form\" class=\"responsive\"></div></main>{page.Html}</body></html>";
    }

    public async Task<bool> CompleteWeb(string? token, CancellationToken ct)
    {
        if (token is not { Length: > 0 and <= 200 }) return false;
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT id,status,test FROM hotcollect.subscriptions WHERE checkout_token=@t", ct, ("t", token));
        if (rows.Count == 0) return false;
        if ((string)rows[0]["status"]! == "Active") return true;
        var pay = (await settings.Payments(ct)).Iyzico; var id = (Guid)rows[0]["id"]!;
        if (!Ready(pay) || (bool)rows[0]["test"]! != pay.Sandbox) return false;
        if (await iyzico.Result(pay, token, ct) is not { } reference) return false;
        await Database.Execute(db, "UPDATE hotcollect.subscriptions SET external_id=@r,updated_at=now() WHERE id=@id AND status='Pending'", ct, ("r", reference), ("id", id));
        pages.Remove("checkout:" + id);
        return await RefreshWeb(pay, reference, ct);
    }

    async Task<bool> RefreshWeb(IyzicoSettings pay, string reference, CancellationToken ct)
    {
        var s = await iyzico.Read(pay, reference, ct);
        await using var db = await database.Open(ct);
        if (s?.PaidUntil is null) { await Database.Execute(db, "UPDATE hotcollect.subscriptions SET checked_at=now() WHERE source='iyzico' AND external_id=@r", ct, ("r", reference)); return false; }
        // A subscription that is no longer active still covers the time already paid for.
        await Database.Execute(db, "UPDATE hotcollect.subscriptions SET status=CASE WHEN status='Ended' THEN status ELSE 'Active' END,paid_until=@until,amount=coalesce(@amount,amount),currency=coalesce(@currency,currency),auto_renew=auto_renew AND @active,stopped=stopped OR NOT @active,checked_at=now(),updated_at=now() WHERE source='iyzico' AND external_id=@r", ct,
            ("until", s.PaidUntil), ("amount", s.Amount), ("currency", s.Currency), ("active", s.Active), ("r", reference));
        return s.PaidUntil > DateTimeOffset.UtcNow;
    }

    public async Task FromStore(string user, StorePurchaseInput input, CancellationToken ct)
    {
        var pay = await settings.Payments(ct);
        var purchase = input.Store switch
        {
            "apple" when pay.Apple.Enabled => AppleStore.Purchase(input.Token, pay.Apple.BundleId, pay.Apple.ProductId),
            "google" when pay.Google.Enabled => await google.Purchase(input.Token, pay.Google, ct),
            "apple" or "google" => throw new AppError(503, "Mağaza ödemesi henüz açılmadı."),
            _ => throw new AppError(400, "Mağaza bilgisi geçersiz."),
        };
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@k,0))", ct, ("k", "store:" + purchase.Id));
        var known = await Database.Query(db, "SELECT user_id FROM hotcollect.subscriptions WHERE source=@s AND external_id=@e", ct, ("s", input.Store), ("e", purchase.Id));
        var me = (Guid)(await Database.Query(db, "SELECT public_id FROM hotcollect.users WHERE id=@u", ct, ("u", user)))[0]["public_id"]!;
        // One purchase belongs to one account: the one the store recorded, otherwise the first that presented it.
        if (known.Count > 0 ? (string)known[0]["user_id"]! != user : purchase.Account is { } owner && owner != me) throw new AppError(409, "Bu satın alma başka bir HotCollect hesabına bağlı. O hesapla giriş yap.");
        if (known.Count == 0 && !purchase.Active) throw new AppError(409, "Bu aboneliğin süresi dolmuş.");
        await Database.Execute(db, "INSERT INTO hotcollect.subscriptions(id,user_id,source,external_id,status,paid_until,auto_renew,amount,currency,test) VALUES(@id,@u,@s,@e,'Active',@until,@renew,@amount,@currency,@test) ON CONFLICT(source,external_id) DO NOTHING", ct,
            ("id", Guid.NewGuid()), ("u", user), ("s", input.Store), ("e", purchase.Id), ("until", purchase.Until.ToUniversalTime()), ("renew", purchase.AutoRenew), ("amount", purchase.Amount), ("currency", purchase.Currency), ("test", purchase.Test));
        // Apple's purchase document does not say whether renewal is still on; its notifications do.
        if (known.Count > 0) await Update(db, input.Store, input.Store == "apple" ? null : purchase.AutoRenew, purchase, ct);
        await tx.CommitAsync(ct);
    }

    static Task<int> Update(Npgsql.NpgsqlConnection db, string source, bool? renew, StorePurchase p, CancellationToken ct) =>
        // An older document that arrives late must not shorten a renewed period; a refund ends it at once.
        Database.Execute(db, "UPDATE hotcollect.subscriptions SET status=CASE WHEN @active THEN 'Active' WHEN @until>=paid_until THEN 'Ended' ELSE status END,paid_until=greatest(paid_until,@until),auto_renew=coalesce(@renew,auto_renew),amount=coalesce(@amount,amount),currency=coalesce(@currency,currency),checked_at=now(),updated_at=now() WHERE source=@s AND external_id=@e", ct,
            ("active", p.Active), ("until", p.Until.ToUniversalTime()), ("renew", renew is { } r ? r : DBNull.Value), ("amount", p.Amount), ("currency", p.Currency), ("s", source), ("e", p.Id));

    public async Task AppleNotice(JsonElement body, CancellationToken ct)
    {
        var pay = (await settings.Payments(ct)).Apple; if (!pay.Enabled) throw new AppError(503, "Kapalı.");
        var purchase = AppleStore.Notification(body.ValueKind == JsonValueKind.Object && body.TryGetProperty("signedPayload", out var s) ? s.GetString() : null, pay.BundleId, pay.ProductId);
        if (purchase is null) return;
        await using var db = await database.Open(ct); await Update(db, "apple", purchase.AutoRenew, purchase, ct);
    }

    /// <summary>Google and iyzico notices only name a purchase we already know; its state is then read from the provider.</summary>
    public async Task GoogleNotice(JsonElement body, CancellationToken ct)
    {
        string? token = null;
        try { token = JsonSerializer.Deserialize<JsonElement>(Convert.FromBase64String(body.GetProperty("message").GetProperty("data").GetString()!)).GetProperty("subscriptionNotification").GetProperty("purchaseToken").GetString(); }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or FormatException or InvalidOperationException or ArgumentNullException) { }
        if (token is not null) await Refresh("google", token, ct);
    }
    public Task IyzicoNotice(JsonElement body, CancellationToken ct) =>
        body.ValueKind == JsonValueKind.Object && body.TryGetProperty("subscriptionReferenceCode", out var x) && x.ValueKind == JsonValueKind.String ? Refresh("iyzico", x.GetString()!, ct) : Task.CompletedTask;

    async Task Refresh(string source, string id, CancellationToken ct)
    {
        if (id.Length is 0 or > 4000) return;
        await using (var check = await database.Open(ct))
            if (await Database.Execute(check, "UPDATE hotcollect.subscriptions SET checked_at=now() WHERE source=@s AND external_id=@e AND checked_at<now()-interval '10 seconds'", ct, ("s", source), ("e", id)) == 0) return;
        var pay = await settings.Payments(ct);
        if (source == "iyzico") { if (Ready(pay.Iyzico)) await RefreshWeb(pay.Iyzico, id, ct); return; }
        if (pay.Google.ServiceAccount == "") return;
        var p = await google.Purchase(id, pay.Google, ct);
        await using var db = await database.Open(ct); await Update(db, "google", p.AutoRenew, p, ct);
    }

    /// <summary>Stops the web subscription at the provider. Used before an account is erased or moved to Standard; without the provider's answer nothing changes.</summary>
    public async Task StopWeb(string user, bool end, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT external_id,test,stopped FROM hotcollect.subscriptions WHERE user_id=@u AND source='iyzico' AND status='Active'", ct, ("u", user));
        if (rows.Count == 0) return;
        var pay = (await settings.Payments(ct)).Iyzico;
        foreach (var row in rows)
        {
            if (row["stopped"] is not true)
            {
                if (!Ready(pay) || (bool)row["test"]! != pay.Sandbox) throw new AppError(503, "Web aboneliği şu anda iptal edilemiyor. Biraz sonra tekrar dene.");
                await iyzico.Cancel(pay, (string)row["external_id"]!, ct);
            }
            await Database.Execute(db, "UPDATE hotcollect.subscriptions SET stopped=true,auto_renew=false,status=CASE WHEN @end THEN 'Ended' ELSE status END,updated_at=now() WHERE source='iyzico' AND external_id=@e", ct, ("end", end), ("e", row["external_id"]));
        }
    }

    /// <summary>Hourly upkeep: stop renewals nobody asked for, re-read paid periods, remind before the end, close what is over.</summary>
    public async Task Maintain(CancellationToken ct)
    {
        var pay = await settings.Payments(ct);
        await using var db = await database.Open(ct);
        async Task Each(string sql, Func<Dictionary<string, object?>, Task> work)
        {
            foreach (var row in await Database.Query(db, sql, ct, ("days", DecisionDays), ("test", pay.Iyzico.Sandbox)))
                try { await work(row); }
                catch (Exception e) when (!ct.IsCancellationRequested) { log.LogWarning("Subscription upkeep failed type={Type}; trying again in an hour", e.GetType().Name); }
        }
        if (Ready(pay.Iyzico))
        {
            await Each("SELECT external_id FROM hotcollect.subscriptions WHERE source='iyzico' AND status='Active' AND test=@test AND NOT auto_renew AND NOT stopped AND paid_until<now()+make_interval(days=>@days) LIMIT 200", async r =>
            {
                await iyzico.Cancel(pay.Iyzico, (string)r["external_id"]!, ct);
                await Database.Execute(db, "UPDATE hotcollect.subscriptions SET stopped=true,updated_at=now() WHERE source='iyzico' AND external_id=@e", ct, ("e", r["external_id"]));
            });
            // The browser was closed before iyzico could send the buyer back.
            await Each("SELECT checkout_token FROM hotcollect.subscriptions WHERE source='iyzico' AND status='Pending' AND test=@test AND created_at BETWEEN now()-interval '2 days' AND now()-interval '2 minutes' LIMIT 200", r => CompleteWeb((string?)r["checkout_token"], ct));
        }
        await Each("SELECT source,external_id FROM hotcollect.subscriptions WHERE status='Active' AND (source='google' OR source='iyzico' AND test=@test) AND checked_at<now()-CASE WHEN paid_until<now()+interval '1 day' THEN interval '50 minutes' ELSE interval '1 day' END ORDER BY checked_at LIMIT 500", r => Refresh((string)r["source"]!, (string)r["external_id"]!, ct));
        await Database.Execute(db, "UPDATE hotcollect.subscriptions SET status='Ended',updated_at=now() WHERE status='Active' AND paid_until<now()-interval '10 days' OR status='Pending' AND created_at<now()-interval '2 days'", ct);
        await Each("SELECT s.id,s.user_id,s.auto_renew,to_char(s.paid_until AT TIME ZONE 'Europe/Istanbul','DD.MM.YYYY') AS day FROM hotcollect.subscriptions s WHERE s.status='Active' AND s.paid_until BETWEEN now() AND now()+interval '14 days' AND s.reminded_until IS DISTINCT FROM s.paid_until LIMIT 500", async r =>
        {
            // Claimed first, so two passes that overlap send one message. Both writes succeed or neither does.
            await using var tx = await db.BeginTransactionAsync(ct);
            if (await Database.Execute(db, "UPDATE hotcollect.subscriptions SET reminded_until=paid_until WHERE id=@id AND reminded_until IS DISTINCT FROM paid_until", ct, ("id", r["id"])) == 0) return;
            // A new id each time: a renewed subscription is reminded again next year.
            await CommunityRules.Notice(db, (string)r["user_id"]!, "account.plan", Guid.NewGuid(), r["auto_renew"] is true ? $"Pro üyeliğin {r["day"]} tarihinde yenilenecek. İstemiyorsan o tarihten önce yenilemeyi kapat." : $"Pro üyeliğin {r["day"]} tarihinde bitiyor.", ct);
            await tx.CommitAsync(ct);
        });
    }

    public async Task<object> Report(CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        return await Database.Query(db, "SELECT source,count(*) AS active,count(*) FILTER(WHERE auto_renew) AS renewing,count(*) FILTER(WHERE paid_until<now()+interval '30 days') AS ending_30,coalesce(sum(amount) FILTER(WHERE currency='TRY' AND NOT test),0) AS yearly FROM hotcollect.subscriptions WHERE status='Active' AND (paid_until IS NULL OR paid_until>now()) GROUP BY source ORDER BY source", ct);
    }
}

public sealed class SubscriptionUpkeep(IServiceScopeFactory scopes, ILogger<SubscriptionUpkeep> log) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1));
        do
        {
            try { using var scope = scopes.CreateScope(); await scope.ServiceProvider.GetRequiredService<PaymentService>().Maintain(ct); }
            catch (Exception e) when (!ct.IsCancellationRequested) { log.LogWarning("Subscription upkeep did not run ({Type}); trying again in an hour", e.GetType().Name); }
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
