using System.Security.Claims;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;

namespace HotCollect.Application;

public sealed class AccessService(Database database, IConfiguration config, IWebHostEnvironment environment)
{
    public const string VerifiedEmail = "hotcollect:verified-email";
    public static readonly string[] Permissions = ["UsersRead", "UsersRestrict", "UsersDelete", "AdminsRead", "CatalogManage", "CommunityManage", "ModerationReview", "AuditRead"];
    public bool OwnerConfigured => !string.IsNullOrWhiteSpace(config["Authentication:OwnerAdminEmail"]);
    public static string User(ClaimsPrincipal p) => p.FindFirstValue(ClaimTypes.NameIdentifier) ?? throw new AppError(401,"Giriş yapın.");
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
            await Database.Execute(db,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,added_by,changed_by,reason) VALUES(@u,'Admin',@p,'bootstrap','bootstrap','Verified legacy configuration bootstrap') ON CONFLICT DO NOTHING",ct,("u",user),("p",Permissions));
        // Expiry is enforced on reads, without a background job or stale cookie dependency.
        await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Active',restricted_until=NULL,access_version=access_version+1 WHERE id=@u AND account_status='Suspended' AND restricted_until<=now()",ct,("u",user));
        await Database.Execute(db,"UPDATE hotcollect.users SET community_restricted=false,community_until=NULL,access_version=access_version+1 WHERE id=@u AND community_restricted AND community_until<=now()",ct,("u",user));
        var row=(await Database.Query(db,"SELECT u.public_id,u.account_status,u.community_restricted,EXISTS(SELECT 1 FROM hotcollect.owner_identity o WHERE o.user_id=u.id) AS owner,g.role,g.permissions,g.active FROM hotcollect.users u LEFT JOIN hotcollect.admin_grants g ON g.user_id=u.id WHERE u.id=@u",ct,("u",user)))[0];
        var identity=(ClaimsIdentity)principal.Identity;
        var testAdmin=TestIdentity(principal)&&principal.IsInRole("Admin");
        var testOwner=TestIdentity(principal)&&principal.IsInRole("Owner");
        foreach(var claim in identity.Claims.Where(c => c.Type==identity.RoleClaimType && c.Value is "Admin" or "Owner" or "Moderator" || c.Type is "hc:permission" or "hc:status" or "hc:community-restricted" or "hc:public-id").ToArray()) identity.RemoveClaim(claim);
        var owner=(bool)row["owner"]! || testOwner;
        var status=owner ? "Active" : (string)row["account_status"]!;
        identity.AddClaim(new("hc:status",status));
        identity.AddClaim(new("hc:public-id",row["public_id"]!.ToString()!));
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
        if(lease is not null) await Database.Execute(lease,"SELECT pg_advisory_xact_lock_shared(hashtextextended(@key,0))",ctx.RequestAborted,("key","access:"+User(ctx.User)));
        ctx.User=new ClaimsPrincipal(ctx.User.Identities.Select(i=>new ClaimsIdentity(i)));
        await Refresh(ctx.User,ctx.RequestAborted);
        if(environment.IsDevelopment() && DevelopmentProfiles.CanSwitch(ctx) && DevelopmentProfiles.Current(ctx)=="admin")
        {var local=(ClaimsIdentity)ctx.User.Identity!;local.AddClaim(new(local.RoleClaimType,"Admin"));foreach(var p in Permissions)local.AddClaim(new("hc:permission",p));}
        var path=ctx.Request.Path.Value ?? "";
        if(ctx.User.FindFirstValue("hc:status")!="Active" && path is not ("/api/v1/session" or "/api/v1/access/status" or "/api/v1/access/appeals" or "/api/v1/logout" or "/api/logout"))
            throw new AppError(403,"Hesabınız kısıtlanmış. Profilinizden gerekçeyi ve itiraz seçeneğini görebilirsiniz.");
        if(path.StartsWith("/api/v1/admin/",StringComparison.Ordinal))
        {
            var permission=path.Contains("/admin/catalog",StringComparison.Ordinal)?"CatalogManage":path.EndsWith("/admin/audit",StringComparison.Ordinal)?"AuditRead":"ModerationReview";
            Require(ctx.User,permission);
        }
        await next(ctx);
        if(tx is not null) await tx.CommitAsync(CancellationToken.None);
    }
    public static void Require(ClaimsPrincipal p,string permission)
    {
        if(!p.IsInRole("Owner")&&!p.HasClaim("hc:permission",permission)) throw new AppError(403,"Bu işlem için yetkiniz yok.");
    }
    public void RequireOwner(ClaimsPrincipal p)
    {
        if(!p.IsInRole("Owner")) throw new AppError(403,"Bu işlem yalnız doğrulanmış Kurucu Admin tarafından yapılabilir.");
    }
    public static string Reason(string? value)
    {
        if(string.IsNullOrWhiteSpace(value)||value.Length>1000) throw new AppError(400,"1–1000 karakter gerekçe yazın."); return value.Trim();
    }
    static void Page(int page) { if(page is <1 or >100000) throw new AppError(400,"Geçersiz sayfa."); }
    public async Task<object> Directory(ClaimsPrincipal actor, string? q,string? status,string? role,int page,bool admins,CancellationToken ct)
    {
        Require(actor,admins?"AdminsRead":"UsersRead"); Page(page);
        if(q?.Length>160||status is not(null or "" or "Active" or "Suspended" or "Banned" or "Deleted")||role is not(null or "" or "Owner" or "Admin" or "Moderator" or "User"))throw new AppError(400,"Geçersiz filtre.");
        await using var db=await database.Open(ct);
        const string source="FROM hotcollect.users u LEFT JOIN hotcollect.admin_grants g ON g.user_id=u.id LEFT JOIN hotcollect.owner_identity o ON o.user_id=u.id LEFT JOIN hotcollect.users adder ON adder.id=g.added_by";
        const string where="WHERE (@q='' OR u.display_name ILIKE '%'||@q||'%' OR u.verified_email ILIKE '%'||@q||'%') AND (@status='' OR u.account_status=@status) AND (NOT @admins OR g.user_id IS NOT NULL OR o.user_id IS NOT NULL) AND (@role='' OR CASE WHEN o.user_id IS NOT NULL THEN 'Owner' WHEN g.active THEN g.role ELSE 'User' END=@role)";
        var args=new (string,object?)[]{("q",q??""),("status",status??""),("role",role??""),("admins",admins),("offset",(page-1)*24)};
        var items=await Database.Query(db,$"SELECT u.public_id,u.display_name,u.verified_email,u.account_status,u.status_reason,u.restricted_until,u.community_restricted,u.community_until,u.created_at,u.access_version,o.user_id IS NOT NULL AS protected_owner,g.role,g.active,g.permissions,g.added_at,adder.display_name AS added_by_name,g.changed_at,g.reason,g.version {source} {where} ORDER BY (o.user_id IS NOT NULL) DESC,u.created_at,u.public_id LIMIT 24 OFFSET @offset",ct,args);
        var count=await Database.Query(db,$"SELECT count(*) AS total {source} {where}",ct,args);
        return new{items,total=count[0]["total"],page,pageSize=24,permissions=Permissions};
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
        if((string)target["id"]! == User(actor))throw new AppError(400,"Kendi hesabınıza bu yönetim işlemini uygulayamazsınız.");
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
        if((string)state[0]["account_status"]! != "Active" || state[0]["verified_email"] is not string)throw new AppError(400,"Aktif ve doğrulanmış bir Google hesabı seçin.");
        var n=await Database.Execute(db,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,active,added_by,changed_by,reason) VALUES(@u,@role,@p,@active,@a,@a,@r) ON CONFLICT(user_id) DO UPDATE SET role=@role,permissions=@p,active=@active,changed_by=@a,changed_at=now(),reason=@r,version=hotcollect.admin_grants.version+1 WHERE hotcollect.admin_grants.version=@v",ct,("u",user),("role",input.Role),("p",input.Permissions.Distinct().ToArray()),("active",input.Active),("a",User(actor)),("r",reason),("v",input.Version));
        if(n==0)throw new AppError(409,"Admin kaydı değişti; yenileyin.");
        await Database.Execute(db,"UPDATE hotcollect.users SET access_version=access_version+1 WHERE id=@u",ct,("u",user));
        await Audit(db,User(actor),user,"admin.grant",reason,new{role=t["role"],active=t["active"]},new{input.Role,input.Permissions,input.Active},ct);await tx.CommitAsync(ct);
    }
    public async Task Restrict(ClaimsPrincipal actor,Guid id,AccountActionInput input,CancellationToken ct)
    {
        Require(actor,"UsersRestrict");var reason=Reason(input.Reason);
        if(input.Action is not("Active" or "Suspended" or "Banned" or "CommunityRestrict" or "CommunityRestore" or "Warning") || input.Until is not null && input.Until<=DateTimeOffset.UtcNow)throw new AppError(400,"Geçersiz işlem veya bitiş zamanı.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await FounderReady(db,actor,ct);var t=await Target(db,id,ct);Protect(actor,t);var user=(string)t["id"]!;
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","access:"+user));
        t=await Target(db,id,ct);Protect(actor,t);
        var n=await Database.Execute(db,input.Action=="Warning"?"UPDATE hotcollect.users SET access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'":input.Action.StartsWith("Community",StringComparison.Ordinal)?"UPDATE hotcollect.users SET community_restricted=@blocked,community_until=@until,community_reason=@r,access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'":"UPDATE hotcollect.users SET account_status=@status,restricted_until=@until,status_reason=@r,access_version=access_version+1 WHERE id=@u AND access_version=@v AND account_status<>'Deleted'",ct,("blocked",input.Action=="CommunityRestrict"),("status",input.Action),("until",input.Action is "Suspended" or "CommunityRestrict" ? input.Until:null),("r",reason),("u",user),("v",input.Version));
        if(n==0)throw new AppError(409,"Kullanıcı değişti veya silinmiş; yenileyin.");
        await Audit(db,User(actor),user,"account."+input.Action,reason,new{status=t["account_status"]},new{input.Action,input.Until},ct);await tx.CommitAsync(ct);
    }
    public async Task<object> Status(string user,CancellationToken ct)
    {
        await using var db=await database.Open(ct);
        var account=(await Database.Query(db,"SELECT account_status,status_reason,restricted_until,community_restricted,community_until,community_reason FROM hotcollect.users WHERE id=@u",ct,("u",user)))[0];
        var appeals=await Database.Query(db,"SELECT id,message,status,resolution,created_at,reviewed_at FROM hotcollect.account_appeals WHERE user_id=@u ORDER BY created_at DESC LIMIT 10",ct,("u",user));var warnings=await Database.Query(db,"SELECT reason,created_at FROM hotcollect.access_history WHERE target_id=@u AND action='account.Warning' ORDER BY created_at DESC LIMIT 10",ct,("u",user));return new{account,appeals,warnings};
    }
    public async Task Appeal(string user,string? message,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(message)||message.Length>2000)throw new AppError(400,"İtirazınızı 1–2000 karakterle yazın.");
        await using var db=await database.Open(ct);
        var n=await Database.Execute(db,"INSERT INTO hotcollect.account_appeals(id,user_id,message) SELECT @id,id,@m FROM hotcollect.users WHERE id=@u AND (account_status IN ('Suspended','Banned') OR community_restricted) ON CONFLICT DO NOTHING",ct,("id",Guid.NewGuid()),("u",user),("m",message.Trim()));
        if(n==0)throw new AppError(409,"İtiraz edilebilir bir kısıtlama yok veya bekleyen itirazınız var.");
    }
    public async Task<object> History(ClaimsPrincipal actor,Guid id,CancellationToken ct)
    {
        Require(actor,"UsersRead");await using var db=await database.Open(ct);var t=await Target(db,id,ct);
        return await Database.Query(db,"SELECT h.id,h.action,h.reason,h.before_value,h.after_value,h.created_at,a.display_name AS actor_name FROM hotcollect.access_history h LEFT JOIN hotcollect.users a ON a.id=h.actor_id WHERE h.target_id=@u ORDER BY h.created_at DESC,h.id DESC LIMIT 100",ct,("u",t["id"]));
    }
    public async Task<object> Appeals(ClaimsPrincipal actor,int page,CancellationToken ct)
    {
        Require(actor,"UsersRestrict");Page(page);await using var db=await database.Open(ct);
        return await Database.Query(db,"SELECT a.id,u.public_id,u.display_name,a.message,a.created_at FROM hotcollect.account_appeals a JOIN hotcollect.users u ON u.id=a.user_id WHERE a.status='Pending' ORDER BY a.created_at,a.id LIMIT 24 OFFSET @offset",ct,("offset",(page-1)*24));
    }
    public async Task ResolveAppeal(ClaimsPrincipal actor,Guid id,string resolution,CancellationToken ct)
    {
        Require(actor,"UsersRestrict");resolution=Reason(resolution);await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var rows=await Database.Query(db,"UPDATE hotcollect.account_appeals SET status='Resolved',resolution=@r,reviewed_by=@a,reviewed_at=now() WHERE id=@id AND status='Pending' RETURNING user_id",ct,("r",resolution),("a",User(actor)),("id",id));if(rows.Count==0)throw new AppError(409,"İtiraz daha önce sonuçlandı.");
        await Audit(db,User(actor),(string)rows[0]["user_id"]!,"appeal.resolved",resolution,new{},new{id},ct);await tx.CommitAsync(ct);
    }
    public async Task Delete(ClaimsPrincipal actor,Guid id,DeleteAccountInput input,CancellationToken ct)
    {
        Require(actor,"UsersDelete");var reason=Reason(input.Reason);
        if(input.Confirmation!=id.ToString())throw new AppError(400,"Hedef kullanıcı onayı eşleşmiyor.");
        var authTime=actor.FindFirstValue("hc:auth-time");
        if(!TestIdentity(actor)&&(!long.TryParse(authTime,out var seconds)||DateTimeOffset.UtcNow.ToUnixTimeSeconds()-seconds>600))throw new AppError(403,"Hesap silmek için son 10 dakika içinde Google ile yeniden giriş yapın.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);await FounderReady(db,actor,ct);var target=await Target(db,id,ct);Protect(actor,target);var user=(string)target["id"]!;
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","access:"+user));target=await Target(db,id,ct);Protect(actor,target);
        if(target["account_status"] as string=="Deleted"){await tx.CommitAsync(ct);return;}
        if((int)target["access_version"]! !=input.Version)throw new AppError(409,"Kullanıcı değişti; yenileyin.");
        // Keep a minimal blocked identity tombstone; private content and image bytes are erased.
        string[] statements=[
          "DELETE FROM hotcollect.community_notices WHERE user_id=@u",
          "DELETE FROM hotcollect.community_events WHERE user_id=@u",
          "DELETE FROM hotcollect.community_blocks WHERE actor=@u OR target=@u",
          "DELETE FROM hotcollect.garage_votes WHERE actor=@u OR target=@u",
          "DELETE FROM hotcollect.garage_follows WHERE actor=@u OR target=@u",
          "UPDATE hotcollect.community_content SET body='[Silindi]',title='',status='Removed',reason='',version=version+1 WHERE author=@u",
          "UPDATE hotcollect.community_history SET previous=NULL,reason='Silinen hesap verisi kaldırıldı' WHERE content_id IN(SELECT id FROM hotcollect.community_content WHERE author=@u)",
          "DELETE FROM hotcollect.content_appeals WHERE user_id=@u",
          "DELETE FROM hotcollect.community_reports WHERE actor=@u",
          "DELETE FROM hotcollect.garages WHERE user_id=@u",
          "DELETE FROM hotcollect.photo_rewards WHERE user_id=@u",
          "DELETE FROM hotcollect.photo_reports WHERE user_id=@u OR photo_id IN(SELECT id FROM hotcollect.photos WHERE user_id=@u)",
          "DELETE FROM hotcollect.photos WHERE user_id=@u",
          "DELETE FROM hotcollect.collection_items WHERE user_id=@u",
          "DELETE FROM hotcollect.lists WHERE user_id=@u",
          "DELETE FROM hotcollect.notifications WHERE user_id=@u",
          "DELETE FROM hotcollect.verification_history WHERE request_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=@u)",
          "DELETE FROM hotcollect.verification_analyses WHERE request_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=@u)",
          "UPDATE hotcollect.verifications SET related_id=NULL WHERE related_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=@u)",
          "UPDATE hotcollect.notifications SET request_id=NULL WHERE request_id IN(SELECT id FROM hotcollect.verifications WHERE user_id=@u)",
          "DELETE FROM hotcollect.verifications WHERE user_id=@u",
          "DELETE FROM hotcollect.analyses WHERE user_id=@u",
          "DELETE FROM hotcollect.ai_usage WHERE user_id=@u",
          "DELETE FROM hotcollect.catalog_change_requests WHERE user_id=@u",
          "DELETE FROM hotcollect.account_appeals WHERE user_id=@u",
          "UPDATE hotcollect.admin_grants SET active=false,version=version+1 WHERE user_id=@u",
          "UPDATE hotcollect.users SET account_status='Deleted',display_name='Silinmiş kullanıcı',verified_email=NULL,status_reason='',community_reason='',community_restricted=true,access_version=access_version+1 WHERE id=@u"
        ];
        foreach(var sql in statements)await Database.Execute(db,sql,ct,("u",user));
        await Audit(db,User(actor),user,"account.deleted",reason,new{status=target["account_status"]},new{status="Deleted",privateDataErased=true},ct);await tx.CommitAsync(ct);
    }

}
