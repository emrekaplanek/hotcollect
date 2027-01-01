using System.Security.Claims;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;

namespace HotCollect.Application;

public sealed class AccessService(Database database, IConfiguration config, IWebHostEnvironment environment, SettingsService settings)
{
    public const string VerifiedEmail = "hotcollect:verified-email";
    public static readonly string[] Permissions = ["UsersRead", "UsersRestrict", "UsersDelete", "AdminsRead", "CatalogManage", "CommunityManage", "ModerationReview", "AuditRead", "ScansRead", "PlansManage", "AdsManage", "PaymentsManage", "CreditsManage", "SettingsManage"];
    public bool OwnerConfigured => !string.IsNullOrWhiteSpace(config["Authentication:OwnerAdminEmail"]);
    public static string User(ClaimsPrincipal p) => p.FindFirstValue(ClaimTypes.NameIdentifier) ?? throw new AppError(401,"Giriş yap.");
    bool TrustedOwner(ClaimsPrincipal p) => OwnerConfigured &&
        string.Equals(p.FindFirstValue(ClaimTypes.Email), config["Authentication:OwnerAdminEmail"], StringComparison.OrdinalIgnoreCase) &&
        (p.HasClaim(c=>c.Type==VerifiedEmail&&c.Value=="true"&&c.Issuer=="Google") || p.HasClaim(c=>c.Type==DevelopmentProfiles.VerifiedOwner&&c.Value==User(p)&&c.Issuer=="Google"));
    public bool TestIdentity(ClaimsPrincipal p) => environment.IsEnvironment("Testing") && p.Identity?.AuthenticationType == "Test";

    public async Task Refresh(ClaimsPrincipal principal, CancellationToken ct)
    {
        if (principal.Identity?.IsAuthenticated != true) return;
        var user = User(principal);
        await database.EnsureUser(user, ct, principal.FindFirstValue(ClaimTypes.Name));
        await using var db = await database.Open(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        if (principal.HasClaim(c=>c.Type==VerifiedEmail&&c.Value=="true"&&c.Issuer=="Google") || principal.HasClaim(c=>c.Type==DevelopmentProfiles.VerifiedOwner&&c.Value==user&&c.Issuer=="Google"))
            await Database.Execute(db,"UPDATE hotcollect.users SET verified_email=@e WHERE id=@u AND account_status<>'Deleted' AND verified_email IS DISTINCT FROM @e",ct,("e",principal.FindFirstValue(ClaimTypes.Email)),("u",user));
        if (TrustedOwner(principal))
            await Database.Execute(db,"INSERT INTO hotcollect.owner_identity(singleton,user_id) SELECT true,@u WHERE EXISTS(SELECT 1 FROM hotcollect.users WHERE id=@u AND account_status<>'Deleted') ON CONFLICT DO NOTHING",ct,("u",user));
        // One-time compatibility import for explicitly configured, verified Google admins.
        // Revocation retains the grant row; a later login cannot recreate or reactivate it.
        if((config["Authentication:AdminEmails"]??"").Split(',',StringSplitOptions.TrimEntries).Contains(principal.FindFirstValue(ClaimTypes.Email),StringComparer.OrdinalIgnoreCase) && principal.HasClaim(c=>c.Type==ClaimTypes.Role&&c.Value=="Admin"&&c.Issuer=="Google") && principal.HasClaim(c=>c.Type==VerifiedEmail&&c.Value=="true"&&c.Issuer=="Google"))
            await Database.Execute(db,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,added_by,changed_by,reason) SELECT @u,'Admin',@p,'bootstrap','bootstrap','Verified legacy configuration bootstrap' WHERE NOT EXISTS(SELECT 1 FROM hotcollect.erased_admins WHERE user_hash=sha256(convert_to(@u,'UTF8'))) ON CONFLICT DO NOTHING",ct,("u",user),("p",Permissions));
        // Expiry is enforced on reads, without a background job or stale cookie dependency.
        await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Active',restricted_until=NULL,access_version=access_version+1 WHERE id=@u AND account_status='Suspended' AND restricted_until<=now()",ct,("u",user));
        await Database.Execute(db,"UPDATE hotcollect.users SET community_restricted=false,community_until=NULL,access_version=access_version+1 WHERE id=@u AND community_restricted AND community_until<=now()",ct,("u",user));
        var row=(await Database.Query(db,"SELECT u.public_id,u.account_status,u.community_restricted,EXISTS(SELECT 1 FROM hotcollect.owner_identity o WHERE o.user_id=u.id) AS owner,g.role,g.permissions,g.active,"+MembershipService.Pro+" AS pro FROM hotcollect.users u LEFT JOIN hotcollect.admin_grants g ON g.user_id=u.id WHERE u.id=@u",ct,("u",user)))[0];
        var identity=(ClaimsIdentity)principal.Identity;
        var testAdmin=TestIdentity(principal)&&principal.IsInRole("Admin");
        var testOwner=TestIdentity(principal)&&principal.IsInRole("Owner");
        foreach(var claim in identity.Claims.Where(c => c.Type==identity.RoleClaimType && c.Value is "Admin" or "Owner" or "Moderator" || c.Type is "hc:permission" or "hc:status" or "hc:community-restricted" or "hc:public-id" or "hc:plan").ToArray()) identity.RemoveClaim(claim);
        var owner=(bool)row["owner"]! || testOwner;
        var status=owner ? "Active" : (string)row["account_status"]!;
        identity.AddClaim(new("hc:status",status));
        identity.AddClaim(new("hc:public-id",row["public_id"]!.ToString()!));
        identity.AddClaim(new("hc:plan",row["pro"] is true?"Pro":"Standard"));
        if((bool)row["community_restricted"]!&&!owner) identity.AddClaim(new("hc:community-restricted","true"));
        if(owner) { identity.AddClaim(new(identity.RoleClaimType,"Owner")); identity.AddClaim(new(identity.RoleClaimType,"Admin")); }
        else if(status=="Active" && row["active"] is true) identity.AddClaim(new(identity.RoleClaimType,(string)row["role"]!));
        else if(testAdmin && row["role"] is null && status=="Active") identity.AddClaim(new(identity.RoleClaimType,"Admin"));
        var permissions=owner||(testAdmin && row["role"] is null) ? Permissions : status=="Active" && row["active"] is true ? (string[])row["permissions"]! : [];
        foreach(var permission in permissions) identity.AddClaim(new("hc:permission",permission));
        await tx.CommitAsync(ct);
    }
    public async Task Guard(HttpContext ctx, RequestDelegate next)
    {
        if(!ctx.Request.Path.StartsWithSegments("/api") || ctx.User.Identity?.IsAuthenticated!=true) { await next(ctx); return; }
        // Serialize writes against access changes. Revocation completes after older writes,
        // and no previously authorized write can commit after a successful revoke response.
        var write=!HttpMethods.IsGet(ctx.Request.Method)&&!HttpMethods.IsHead(ctx.Request.Method);
        await using var lease=write ? await database.Open(ctx.RequestAborted) : null;
        await using var tx=lease is null ? null : await lease.BeginTransactionAsync(ctx.RequestAborted);
        // Deleting the account waits for the account's other writes and blocks new ones until it has finished.
        if(lease is not null) await Database.Execute(lease,$"SELECT {(AccountDeletion.IsRequest(ctx.Request)?"pg_advisory_xact_lock":"pg_advisory_xact_lock_shared")}(hashtextextended(@key,0))",ctx.RequestAborted,("key","access:"+User(ctx.User)));
        ctx.User=new ClaimsPrincipal(ctx.User.Identities.Select(i=>new ClaimsIdentity(i)));
        await Refresh(ctx.User,ctx.RequestAborted);
        await ctx.RequestServices.GetRequiredService<Activity>().Seen(User(ctx.User),ctx.RequestAborted);
        if(environment.IsDevelopment() && DevelopmentProfiles.CanSwitch(ctx) && DevelopmentProfiles.Current(ctx)=="admin")
        {var local=(ClaimsIdentity)ctx.User.Identity!;local.AddClaim(new(local.RoleClaimType,"Admin"));foreach(var p in Permissions)local.AddClaim(new("hc:permission",p));}
        // Routing ignores case and a trailing slash, so permission checks must too.
        var path=(ctx.Request.Path.Value ?? "").ToLowerInvariant().TrimEnd('/');
        if(ctx.User.FindFirstValue("hc:status")!="Active" && path is not ("/api/v1/session" or "/api/v1/access/status" or "/api/v1/access/appeals" or "/api/v1/logout" or "/api/logout" or AccountDeletion.Path))
            throw new AppError(403,"Hesabın kısıtlanmış. Gerekçeyi ve itiraz seçeneğini hesap durumunda görebilirsin.");
        if(path.StartsWith("/api/v1/admin/",StringComparison.Ordinal))
        {
            var permission=path.Contains("/admin/catalog",StringComparison.Ordinal)?"CatalogManage":path.EndsWith("/admin/audit",StringComparison.Ordinal)?"AuditRead":path.StartsWith("/api/v1/admin/scans",StringComparison.Ordinal)?"ScansRead":path.StartsWith("/api/v1/admin/ads",StringComparison.Ordinal)?"AdsManage":path.StartsWith("/api/v1/admin/payments",StringComparison.Ordinal)||path.StartsWith("/api/v1/admin/pricing",StringComparison.Ordinal)?"PaymentsManage":path is "/api/v1/admin/scan-rules"?"CreditsManage":path is "/api/v1/admin/analytics" or "/api/v1/admin/firebase" or "/api/v1/admin/site" or "/api/v1/admin/keys"?"SettingsManage":path is "/api/v1/admin/diagnostics" or "/api/v1/admin/settings-history"?(ctx.User.HasClaim("hc:permission","AdsManage")?"AdsManage":"SettingsManage"):"ModerationReview";
            Require(ctx.User,permission);
        }
        await next(ctx);
        if(tx is not null) await tx.CommitAsync(CancellationToken.None);
    }
    public static void Require(ClaimsPrincipal p,string permission)
    {
        if(!p.IsInRole("Owner")&&!p.HasClaim("hc:permission",permission)) throw new AppError(403,"Bu işlem için yetkin yok.");
    }
    public void RequireOwner(ClaimsPrincipal p)
    {
        if(!p.IsInRole("Owner")) throw new AppError(403,"Bu işlem yalnız doğrulanmış Kurucu Admin tarafından yapılabilir.");
    }
    public static string Reason(string? value)
    {
        if(string.IsNullOrWhiteSpace(value)||value.Length>1000) throw new AppError(400,"1–1000 karakter gerekçe yaz."); return value.Trim();
    }
    static void Page(int page) { if(page is <1 or >100000) throw new AppError(400,"Geçersiz sayfa."); }
    public async Task<object> Directory(ClaimsPrincipal actor, string? q,string? status,string? role,int page,bool admins,CancellationToken ct,string? from=null,string? to=null,string? visibility=null,string? plan=null)
    {
        Require(actor,admins?"AdminsRead":"UsersRead"); Page(page);
        if(q?.Length>160||status is not(null or "" or "Active" or "Inactive" or "Suspended" or "Banned" or "Deleted")||role is not(null or "" or "Owner" or "Admin" or "Moderator" or "User"))throw new AppError(400,"Geçersiz filtre.");
        if(plan is not(null or "" or "Pro" or "Standard"))throw new AppError(400,"Geçersiz plan filtresi.");
        if(visibility is not(null or "" or "public" or "private" or "none") || from is not null&&!DateOnly.TryParseExact(from,"yyyy-MM-dd",out _) || to is not null&&!DateOnly.TryParseExact(to,"yyyy-MM-dd",out _) || from is not null&&to is not null&&string.CompareOrdinal(from,to)>0)throw new AppError(400,"Tarih veya görünürlük filtresi geçersiz.");
        await using var db=await database.Open(ct);
        // The page is chosen first; the per-member counts then run for at most 24 rows.
        const string source="FROM hotcollect.users u LEFT JOIN hotcollect.admin_grants g ON g.user_id=u.id LEFT JOIN hotcollect.owner_identity o ON o.user_id=u.id LEFT JOIN hotcollect.users adder ON adder.id=g.added_by LEFT JOIN hotcollect.garages p ON p.user_id=u.id";
        const string where="WHERE (@q='' OR concat_ws(' ',u.display_name,u.verified_email,p.username,p.name) ILIKE '%'||@q||'%') AND ((@status='' AND u.account_status<>'Deleted') OR u.account_status=@status) AND (@from::date IS NULL OR u.created_at>=@from::date) AND (@to::date IS NULL OR u.created_at<@to::date+interval '1 day') AND (@visibility='' OR (@visibility='public' AND p.public) OR (@visibility='private' AND NOT p.public) OR (@visibility='none' AND p.user_id IS NULL)) AND (NOT @admins OR g.user_id IS NOT NULL OR o.user_id IS NOT NULL) AND (@role='' OR CASE WHEN o.user_id IS NOT NULL THEN 'Owner' WHEN g.active THEN g.role ELSE 'User' END=@role) AND (@plan='' OR "+MembershipService.Pro+"=(@plan='Pro'))";
        var args=new (string,object?)[]{("q",Database.Like(q)),("status",status??""),("role",role??""),("admins",admins),("from",from),("to",to),("visibility",visibility??""),("plan",plan??""),("offset",(page-1)*24)};
        var items=await Database.Query(db,$"SELECT u.public_id,u.display_name,u.verified_email,p.username,p.public AS garage_public,u.account_status,u.status_reason,u.restricted_until,u.community_restricted,u.community_until,u.created_at,u.access_version,o.user_id IS NOT NULL AS protected_owner,g.role,g.active,g.permissions,g.added_at,adder.display_name AS added_by_name,g.changed_at,g.reason,g.version,{Stats} {source} {where} ORDER BY (o.user_id IS NOT NULL) DESC,u.created_at,u.public_id LIMIT 24 OFFSET @offset",ct,args);
        var count=await Database.Query(db,$"SELECT count(*) AS total {source} {where}",ct,args);
        return new{items,total=count[0]["total"],page,pageSize=24,permissions=Permissions,baseScanLimit=(await settings.Scans(ct)).BaseLimit};
    }
    // What the member list shows about how each account uses the app. Counts only, no content.
    const string Stats=MembershipService.Pro+" AS pro,(SELECT ms.source FROM hotcollect.subscriptions ms WHERE ms.user_id=u.id AND ms.status='Active' AND (ms.paid_until IS NULL OR ms.paid_until>now()) ORDER BY ms.source='admin',ms.paid_until DESC LIMIT 1) AS plan_source,(SELECT ms.paid_until FROM hotcollect.subscriptions ms WHERE ms.user_id=u.id AND ms.status='Active' AND (ms.paid_until IS NULL OR ms.paid_until>now()) ORDER BY ms.source='admin',ms.paid_until DESC LIMIT 1) AS plan_until,"+MembershipService.AiUsed+" AS ai_used,"+MembershipService.BonusScans+" AS ai_bonus,u.scan_limit,(SELECT count(*) FROM hotcollect.usage_days d WHERE d.user_id=u.id) AS days_used,(SELECT coalesce(sum(d.scans),0)::bigint FROM hotcollect.usage_days d WHERE d.user_id=u.id) AS device_scans,(SELECT max(d.day) FROM hotcollect.usage_days d WHERE d.user_id=u.id) AS last_day,(SELECT count(*) FROM hotcollect.collection_items i WHERE i.user_id=u.id) AS vehicles,(SELECT count(*) FROM hotcollect.instances c JOIN hotcollect.collection_items i ON i.id=c.item_id WHERE i.user_id=u.id) AS copies,(SELECT count(*) FROM hotcollect.lists l WHERE l.user_id=u.id) AS lists,(SELECT count(*) FROM hotcollect.list_items li JOIN hotcollect.lists l ON l.id=li.list_id WHERE l.user_id=u.id) AS list_vehicles";
    public async Task<object> Founder(ClaimsPrincipal actor,CancellationToken ct)
    {
        RequireOwner(actor);await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT u.public_id,o.pinned_at,u.verified_email IS NOT NULL AS verified,u.id=@u AS current_identity,u.account_status='Active' AS active FROM hotcollect.owner_identity o JOIN hotcollect.users u ON u.id=o.user_id",ct,("u",User(actor)));
        return new{configured=OwnerConfigured,pinned=rows.Count==1,identity=rows.FirstOrDefault()};
    }
    async Task<Dictionary<string,object?>> Target(NpgsqlConnection db,Guid id,CancellationToken ct)
    {
        var rows=await Database.Query(db,"SELECT u.id,u.public_id,u.account_status,u.access_version,u.verified_email,g.role,g.active,EXISTS(SELECT 1 FROM hotcollect.owner_identity o WHERE o.user_id=u.id) AS owner FROM hotcollect.users u LEFT JOIN hotcollect.admin_grants g ON g.user_id=u.id WHERE u.public_id=@id",ct,("id",id));
        if(rows.Count==0) throw new AppError(404,"Kullanıcı bulunamadı."); return rows[0];
    }
    void Protect(ClaimsPrincipal actor,Dictionary<string,object?> target)
    {
        var configuredEmail=config["Authentication:OwnerAdminEmail"];
        if(target["owner"] is true || !string.IsNullOrEmpty(configuredEmail)&&string.Equals((string?)target["verified_email"],configuredEmail,StringComparison.OrdinalIgnoreCase))
            throw new AppError(403,"Kurucu Admin hesabı korunuyor; bu işlem uygulanamaz.");
        if(target["active"] is true && !actor.IsInRole("Owner"))throw new AppError(403,"Başka bir yöneticiyi yalnız Kurucu Admin yönetebilir.");
        if((string)target["id"]! == User(actor))throw new AppError(400,"Kendi hesabına bu yönetim işlemini uygulayamazsın.");
    }
    /// <summary>The target account, once the usual protection of the founder, other administrators and oneself has been checked.</summary>
    public async Task<Dictionary<string,object?>> Manageable(NpgsqlConnection db,ClaimsPrincipal actor,Guid id,CancellationToken ct)
    {
        await FounderReady(db,actor,ct);var t=await Target(db,id,ct);Protect(actor,t);return t;
    }
    async Task FounderReady(NpgsqlConnection db,ClaimsPrincipal actor,CancellationToken ct)
    {
        if(!TestIdentity(actor) && (await Database.Query(db,"SELECT EXISTS(SELECT 1 FROM hotcollect.owner_identity) AS ready",ct))[0]["ready"] is not true)
            throw new AppError(503,"Kurucu Admin önce Google ile doğrulanmış girişini tamamlamalı.");
    }
    public static Task Audit(NpgsqlConnection db,string actor,string target,string action,string reason,object before,object after,CancellationToken ct) =>
        Database.Execute(db,"INSERT INTO hotcollect.access_history(id,actor_id,target_id,action,reason,before_value,after_value) VALUES(@id,@a,@t,@action,@r,@b::jsonb,@n::jsonb)",ct,("id",Guid.NewGuid()),("a",actor),("t",target),("action",action),("r",reason),("b",JsonSerializer.Serialize(before)),("n",JsonSerializer.Serialize(after)));
    public async Task Grant(ClaimsPrincipal actor,Guid id,AdminGrantInput input,CancellationToken ct)
    {
        RequireOwner(actor);var reason=Reason(input.Reason);
        if(input.Role is not("Admin" or "Moderator")||input.Permissions is null||input.Permissions.Any(x=>!Permissions.Contains(x))||input.Role=="Moderator"&&input.Permissions.Any(x=>x!="ModerationReview"))throw new AppError(400,"Geçersiz rol veya izinler.");
        await using var db=await database.Open(ct); await using var tx=await db.BeginTransactionAsync(ct);
        await FounderReady(db,actor,ct);var t=await Target(db,id,ct);Protect(actor,t);var user=(string)t["id"]!;
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","access:"+user));
        t=await Target(db,id,ct);Protect(actor,t);
        var state=await Database.Query(db,"SELECT account_status,verified_email FROM hotcollect.users WHERE id=@u FOR UPDATE",ct,("u",user));
        if((string)state[0]["account_status"]! != "Active" || state[0]["verified_email"] is not string)throw new AppError(400,"Aktif ve doğrulanmış bir Google hesabı seç.");
        var n=await Database.Execute(db,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,active,added_by,changed_by,reason) VALUES(@u,@role,@p,@active,@a,@a,@r) ON CONFLICT(user_id) DO UPDATE SET role=@role,permissions=@p,active=@active,changed_by=@a,changed_at=now(),reason=@r,version=hotcollect.admin_grants.version+1 WHERE hotcollect.admin_grants.version=@v",ct,("u",user),("role",input.Role),("p",input.Permissions.Distinct().ToArray()),("active",input.Active),("a",User(actor)),("r",reason),("v",input.Version));
        if(n==0)throw new AppError(409,"Admin kaydı değişti; yenile.");
        await Database.Execute(db,"UPDATE hotcollect.users SET access_version=access_version+1 WHERE id=@u",ct,("u",user));
        await Audit(db,User(actor),user,"admin.grant",reason,new{role=t["role"],active=t["active"]},new{input.Role,input.Permissions,input.Active},ct);await tx.CommitAsync(ct);
    }
    public async Task Restrict(ClaimsPrincipal actor,Guid id,AccountActionInput input,CancellationToken ct)
    {
        Require(actor,"UsersRestrict");var reason=Reason(input.Reason);
        if(input.Action is not("Active" or "Inactive" or "Suspended" or "Banned" or "CommunityRestrict" or "CommunityRestore" or "Warning") || input.Until is not null && input.Until<=DateTimeOffset.UtcNow)throw new AppError(400,"Geçersiz işlem veya bitiş zamanı.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await FounderReady(db,actor,ct);var t=await Target(db,id,ct);Protect(actor,t);var user=(string)t["id"]!;
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","access:"+user));
        t=await Target(db,id,ct);Protect(actor,t);
        var n=await Database.Execute(db,input.Action=="Warning"?"UPDATE hotcollect.users SET access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'":input.Action.StartsWith("Community",StringComparison.Ordinal)?"UPDATE hotcollect.users SET community_restricted=@blocked,community_until=@until,community_reason=@r,access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'":"UPDATE hotcollect.users SET account_status=@status,restricted_until=@until,status_reason=@r,access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'",ct,("blocked",input.Action=="CommunityRestrict"),("status",input.Action),("until",input.Action is "Suspended" or "CommunityRestrict" ? input.Until:null),("r",reason),("u",user),("v",input.Version));
        if(n==0)throw new AppError(409,"Kullanıcı değişti veya silinmiş; yenile.");
        if(input.Action=="Inactive")await Database.Execute(db,"UPDATE hotcollect.admin_grants SET active=false,version=version+1 WHERE user_id=@u AND active",ct,("u",user));
        await Audit(db,User(actor),user,"account."+input.Action,reason,new{status=t["account_status"]},new{input.Action,input.Until},ct);
        await CommunityRules.Notice(db,user,"account."+input.Action,Guid.NewGuid(),"Hesap durumun güncellendi. Açıklamayı Ayarlarım ekranında görebilirsin.",ct);await tx.CommitAsync(ct);
    }
    public async Task<object> Status(string user,CancellationToken ct)
    {
        await using var db=await database.Open(ct);
        var account=(await Database.Query(db,"SELECT account_status,status_reason,restricted_until,community_restricted,community_until,community_reason FROM hotcollect.users WHERE id=@u",ct,("u",user)))[0];
        var appeals=await Database.Query(db,"SELECT id,message,status,decision,version,resolution,created_at,reviewed_at FROM hotcollect.account_appeals WHERE user_id=@u ORDER BY created_at DESC LIMIT 10",ct,("u",user));var warnings=await Database.Query(db,"SELECT reason,created_at FROM hotcollect.access_history WHERE target_id=@u AND action='account.Warning' ORDER BY created_at DESC LIMIT 10",ct,("u",user));var pending=(await Database.Query(db,"SELECT 1 FROM hotcollect.account_appeals WHERE user_id=@u AND status='Pending'",ct,("u",user))).Count>0;
        var reason=AppealUnavailable(account,pending);
        return new{account,appeals,warnings,appeal=new{canSubmit=reason is null,pending,reason}};
    }
    static string? AppealUnavailable(Dictionary<string,object?> account,bool pending)
    {
        if(account["account_status"] as string is not("Inactive" or "Suspended" or "Banned" or "Deleted") && account["community_restricted"] is not true)return "Hesabında itiraz edilebilecek bir kısıtlama bulunmuyor.";
        return pending?"İtirazın inceleme bekliyor. Sonuçlanmadan yeni bir itiraz gönderemezsin.":null;
    }
    public async Task Appeal(string user,string? message,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(message)||message.Length>2000)throw new AppError(400,"İtirazını 1–2000 karakterle yaz.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var rows=await Database.Query(db,"SELECT account_status,community_restricted FROM hotcollect.users WHERE id=@u FOR UPDATE",ct,("u",user));
        if(rows.Count==0)throw new AppError(404,"Hesap bulunamadı.");
        var pending=(await Database.Query(db,"SELECT 1 FROM hotcollect.account_appeals WHERE user_id=@u AND status='Pending'",ct,("u",user))).Count>0;
        var reason=AppealUnavailable(rows[0],pending);if(reason is not null)throw new AppError(409,reason);
        await Database.Execute(db,"INSERT INTO hotcollect.account_appeals(id,user_id,message) VALUES(@id,@u,@m)",ct,("id",Guid.NewGuid()),("u",user),("m",message.Trim()));
        await tx.CommitAsync(ct);
    }
    public async Task<object> History(ClaimsPrincipal actor,Guid id,CancellationToken ct)
    {
        Require(actor,"UsersRead");await using var db=await database.Open(ct);var t=await Target(db,id,ct);
        return await Database.Query(db,"SELECT h.id,h.action,h.reason,h.before_value,h.after_value,h.created_at,a.display_name AS actor_name FROM hotcollect.access_history h LEFT JOIN hotcollect.users a ON a.id=h.actor_id WHERE h.target_id=@u ORDER BY h.created_at DESC,h.id DESC LIMIT 100",ct,("u",t["id"]));
    }
    public async Task<object> Appeals(ClaimsPrincipal actor,int page,CancellationToken ct)
    {
        Require(actor,"UsersRestrict");Page(page);await using var db=await database.Open(ct);
        var identityVisible=actor.IsInRole("Owner")||actor.HasClaim("hc:permission","UsersRead");
        return await Database.Query(db,"SELECT a.id,u.public_id,CASE WHEN u.account_status='Deleted' THEN 'Silinmiş kullanıcı' ELSE u.display_name END AS display_name,CASE WHEN @read AND u.account_status<>'Deleted' THEN u.verified_email END AS verified_email,CASE WHEN u.account_status<>'Deleted' THEN g.username END AS username,CASE WHEN u.account_status<>'Deleted' THEN g.display_name END AS profile_name,u.account_status,u.access_version AS account_version,u.status_reason,u.restricted_until,u.community_restricted,u.community_reason,u.community_until,u.created_at AS account_created_at,@read AS identity_visible,a.status,a.decision,a.version,a.message,a.created_at FROM hotcollect.account_appeals a JOIN hotcollect.users u ON u.id=a.user_id LEFT JOIN hotcollect.garages g ON g.user_id=u.id WHERE a.status='Pending' OR (a.status='Resolved' AND a.decision IS NULL) ORDER BY a.created_at,a.id LIMIT 24 OFFSET @offset",ct,("read",identityVisible),("offset",(page-1)*24));
    }
    public async Task ResolveAppeal(ClaimsPrincipal actor,Guid id,AccountAppealDecisionInput input,CancellationToken ct)
    {
        Require(actor,"UsersRestrict");var resolution=Reason(input.Resolution);
        if(input.Decision is not("Approved" or "Rejected")||input.Version<1||input.AccountVersion<1)throw new AppError(400,"Kabul veya ret kararı ve güncel kayıt sürümü gereklidir.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);await FounderReady(db,actor,ct);
        var lookup=await Database.Query(db,"SELECT u.public_id,a.user_id FROM hotcollect.account_appeals a JOIN hotcollect.users u ON u.id=a.user_id WHERE a.id=@id",ct,("id",id));
        if(lookup.Count==0)throw new AppError(404,"İtiraz bulunamadı.");var user=(string)lookup[0]["user_id"]!;
        // Check before locking: the request already holds a shared lock on the actor's own account.
        Protect(actor,await Target(db,(Guid)lookup[0]["public_id"]!,ct));
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","access:"+user));
        var target=await Target(db,(Guid)lookup[0]["public_id"]!,ct);Protect(actor,target);
        var appeals=await Database.Query(db,"SELECT status,decision,version FROM hotcollect.account_appeals WHERE id=@id FOR UPDATE",ct,("id",id));
        var before=appeals[0];if((int)before["version"]! !=input.Version||before["decision"] is not null||(int)target["access_version"]! !=input.AccountVersion)throw new AppError(409,"İtiraz veya hesap durumu değişti; yenileyip tekrar incele.");
        if(input.Decision=="Approved")
        {
            var wasDeleted=target["account_status"] as string=="Deleted";
            await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Active',restricted_until=NULL,status_reason='',community_restricted=false,community_until=NULL,community_reason='',access_version=access_version+1 WHERE id=@u",ct,("u",user));
            if(wasDeleted)
            {
                // Erased data cannot be recovered; recreate only empty, essential modules.
                foreach(var (kind,name) in new[]{("wishlist","Almak İstediklerim"),("selling","Satmayı Planladıklarım"),("favorites","Favorilerim")})
                    await Database.Execute(db,"INSERT INTO hotcollect.lists(id,user_id,name,kind) VALUES(@id,@u,@name,@kind) ON CONFLICT(user_id,kind) DO NOTHING",ct,("id",Guid.NewGuid()),("u",user),("name",name),("kind",kind));
                await Database.EnsureGarage(db,user,ct);
                await Database.Execute(db,"UPDATE hotcollect.garages SET public=false WHERE user_id=@u",ct,("u",user));
                await Database.Execute(db,"INSERT INTO hotcollect.garage_spaces(id,user_id,name,is_default) SELECT @id,@u,'Garajım',true WHERE NOT EXISTS(SELECT 1 FROM hotcollect.garage_spaces WHERE user_id=@u AND is_default)",ct,("id",Guid.NewGuid()),("u",user));
            }
        }
        await Database.Execute(db,"UPDATE hotcollect.account_appeals SET status='Resolved',decision=@d,resolution=@r,reviewed_by=@a,reviewed_at=now(),version=version+1 WHERE id=@id",ct,("d",input.Decision),("r",resolution),("a",User(actor)),("id",id));
        await Audit(db,User(actor),user,"appeal."+input.Decision,resolution,new{appeal=id,status=target["account_status"],appealVersion=input.Version,accountVersion=input.AccountVersion},new{decision=input.Decision,status=input.Decision=="Approved"?"Active":target["account_status"]},ct);
        await CommunityRules.Notice(db,user,"account.appeal",id,input.Decision=="Approved"?"İtirazın kabul edildi. Hesabın yeniden kullanıma açıldı.":"İtirazın reddedildi. Açıklamayı hesap durumunda görebilirsin.",ct);await tx.CommitAsync(ct);
    }
    // Compatibility for old clients: the former delete operation now only deactivates.
    public Task Delete(ClaimsPrincipal actor,Guid id,DeleteAccountInput input,CancellationToken ct)
    {
        if(input.Confirmation!=id.ToString())throw new AppError(400,"Hedef kullanıcı onayı eşleşmiyor.");
        return Restrict(actor,id,new("Inactive",input.Reason,input.Version),ct);
    }
}
