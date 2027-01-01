using System.Security.Claims;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;
public sealed class CommunityContentService(Database database,IConfiguration configuration,PhotoStorage storage)
{
    static bool Moderator(ClaimsPrincipal p)=>p.IsInRole("Owner")||p.HasClaim("hc:permission","ModerationReview");
    public async Task<object> Categories(CancellationToken ct){await using var db=await database.Open(ct);return await Database.Query(db,"SELECT id,name,admin_only,archived,position FROM hotcollect.community_categories ORDER BY position,id",ct);}
    public async Task SaveCategory(ClaimsPrincipal actor,Guid id,CategoryInput i,CancellationToken ct)
    {
        AccessService.Require(actor,"CommunityManage");var name=CommunityRules.Text(i.Name,1,80);await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await Database.Execute(db,"INSERT INTO hotcollect.community_categories(id,name,admin_only,archived,position) VALUES(@id,@n,@a,@r,@p) ON CONFLICT(id) DO UPDATE SET name=@n,admin_only=@a,archived=@r,position=@p",ct,("id",id),("n",name),("a",i.AdminOnly),("r",i.Archived),("p",i.Position));
        await AccessService.Audit(db,AccessService.User(actor),"category:"+id,"category.save","Kategori yönetimi",new{},i,ct);await tx.CommitAsync(ct);
    }
    public async Task<object> Read(Guid? garage,Guid? parent,Guid? category,string? viewer,int page,CancellationToken ct,Guid? author=null,bool following=false,bool topicsOnly=false,int pageSize=24,bool latest=false)
    {
        if(page<1||page>100000||pageSize<1||pageSize>24)throw new AppError(400,"Geçersiz sayfa.");await using var db=await database.Open(ct);string target="";
        if(garage is not null)target=await GarageService.Resolve(db,garage.Value,viewer,ct);
        // A removed parent hides replies; private/closed garages hide their comments everywhere.
        var rows=await Database.Query(db,"SELECT c.id,c.kind,c.title,c.body,c.version,c.locked,c.pinned,c.created_at,c.parent_id,c.category_id,u.public_id,g.display_name AS author_name,g.username AS author_username,CASE WHEN g.public THEN g.slug END AS author_slug,CASE WHEN g.public THEN u.picture_url END AS author_picture,c.post_type,c.variant_id,(SELECT v.catalog->>'title' FROM hotcollect.catalog_effective v WHERE v.variant_id=c.variant_id) AS vehicle_title,CASE WHEN EXISTS(SELECT 1 FROM hotcollect.garage_spaces sp WHERE sp.id=c.space_id AND sp.public AND g.public) THEN c.space_id END AS space_id,CASE WHEN EXISTS(SELECT 1 FROM hotcollect.public_lists pl WHERE pl.list_id=c.list_id AND pl.public AND g.public AND (pl.space_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garage_spaces ss WHERE ss.id=pl.space_id AND ss.public))) THEN c.list_id END AS list_id,EXISTS(SELECT 1 FROM hotcollect.content_media m WHERE m.content_id=c.id) AS has_image,(SELECT count(*) FROM hotcollect.content_likes cl JOIN hotcollect.users lu ON lu.id=cl.user_id WHERE cl.content_id=c.id AND lu.account_status='Active') AS likes,EXISTS(SELECT 1 FROM hotcollect.content_likes cl WHERE cl.content_id=c.id AND cl.user_id=@viewer) AS liked FROM hotcollect.community_content c JOIN hotcollect.users u ON u.id=c.author JOIN hotcollect.garages g ON g.user_id=c.author WHERE c.status='Published' AND NOT c.hidden AND u.account_status='Active' AND (NOT @topics OR c.post_type IN ('Discussion','Question','Guide')) AND (@author=@empty OR u.public_id=@author) AND (NOT @following OR EXISTS(SELECT 1 FROM hotcollect.garage_follows f WHERE f.actor=@viewer AND f.target=c.author AND f.active)) AND (@garage='' OR c.garage_user=@garage) AND (@parent=@empty OR c.parent_id=@parent OR c.id=@parent) AND (@category=@empty OR c.category_id=@category) AND (@garage<>'' OR @parent<>@empty OR c.kind='Topic') AND (c.garage_user IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garages gg JOIN hotcollect.users gu ON gu.id=gg.user_id WHERE gg.user_id=c.garage_user AND gg.public AND gg.comments_enabled AND gu.account_status='Active')) AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.community_content p WHERE p.id=c.parent_id AND p.status='Published' AND NOT p.hidden)) AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@viewer AND b.target=c.author) OR(b.target=@viewer AND b.actor=c.author)) ORDER BY CASE WHEN @latest THEN false ELSE c.pinned END DESC,c.created_at DESC,c.id LIMIT @limit OFFSET @offset",ct,("latest",latest),("limit",pageSize+1),("topics",topicsOnly),("author",author??Guid.Empty),("following",following),("garage",target),("parent",parent??Guid.Empty),("category",category??Guid.Empty),("empty",Guid.Empty),("viewer",viewer??""),("offset",(page-1)*pageSize));return new{items=rows.Take(pageSize),hasMore=rows.Count>pageSize,page};
    }
    public async Task<Guid> Submit(ClaimsPrincipal actor,Guid? edit,CommunityTextInput i,CancellationToken ct)
    {
        var user=AccessService.User(actor);if(actor.HasClaim("hc:community-restricted","true"))throw new AppError(403,"Topluluk paylaşımın kısıtlanmış.");
        // Every new post carries the acceptance, so no record of it has to be kept.
        if(edit is null&&!i.RulesAccepted)throw new AppError(400,"Paylaşmadan önce kullanım koşullarını ve topluluk kurallarını kabul et.");
        if(i.Kind is not("Topic" or "Comment" or "Reply"))throw new AppError(400,"Geçersiz içerik türü.");var body=CommunityRules.Text(i.Body,1,3000);var title=CommunityRules.Text(i.Title,i.Kind=="Topic"?1:0,120);
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","content:"+user));
        if((await Database.Query(db,"SELECT 1 FROM hotcollect.garages WHERE user_id=@u",ct,("u",user))).Count==0)throw new AppError(400,"Önce kullanıcı adını belirle.");
        // Editing an existing post does not use up the hourly new-post allowance.
        if(edit is null)await CommunityRules.Limit(db,user,"community_content",configuration.GetValue("Community:PostsPerHour",12),ct);
        if((await Database.Query(db,"SELECT 1 FROM hotcollect.community_content WHERE author=@u AND body=@b AND created_at>now()-interval '1 day' AND (@id=@empty OR id<>@id)",ct,("u",user),("b",body),("id",edit??Guid.Empty),("empty",Guid.Empty))).Count>0)throw new AppError(409,"Aynı metni tekrar gönderme.");
        string? garage=null;
        if(i.Kind=="Topic")
        {
            var category=await Database.Query(db,"SELECT admin_only,archived FROM hotcollect.community_categories WHERE id=@id FOR SHARE",ct,("id",i.Category??Guid.Empty));
            if(category.Count==0||category[0]["archived"] is true)throw new AppError(400,"Bu kategori yeni konuya kapalı.");
            if(category[0]["admin_only"] is true&&!actor.IsInRole("Admin"))throw new AppError(403,"Bu alanda yalnız admin konu açabilir.");
            if(i.Parent is not null||i.Garage is not null)throw new AppError(400,"Geçersiz konu.");
        }
        if(i.Kind=="Comment")
        {
            if(i.Garage is null||i.Parent is not null)throw new AppError(400,"Garaj seç.");garage=await GarageService.Resolve(db,i.Garage.Value,user,ct);
        }
        if(i.Kind=="Reply")
        {
            var parent=await Database.Query(db,"SELECT garage_user,locked,kind,author FROM hotcollect.community_content WHERE id=@id AND status='Published' AND NOT hidden FOR SHARE",ct,("id",i.Parent??Guid.Empty));
            if(parent.Count==0||parent[0]["locked"] is true||parent[0]["kind"] is "Reply")throw new AppError(400,"Bu içeriğe yanıt verilemiyor.");garage=(string?)parent[0]["garage_user"];
            var blocked=await Database.Query(db,"SELECT 1 FROM hotcollect.community_blocks WHERE (actor=@u AND target=@a) OR(actor=@a AND target=@u)",ct,("u",user),("a",parent[0]["author"]));if(blocked.Count>0)throw new AppError(403,"Bu hesapla etkileşim kurulamıyor.");
            if(i.Garage is not null||i.Category is not null)throw new AppError(400,"Geçersiz yanıt.");
        }
        if(garage is not null)
        {
            var allowed=await Database.Query(db,"SELECT 1 FROM hotcollect.garages g JOIN hotcollect.users u ON u.id=g.user_id WHERE g.user_id=@t AND g.public AND g.comments_enabled AND u.account_status='Active' AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@u AND b.target=@t)OR(b.actor=@t AND b.target=@u)) FOR SHARE OF g",ct,("u",user),("t",garage));
            if(allowed.Count==0)throw new AppError(403,"Bu garaja yorum yapılamıyor.");
        }
        if(i.PostType is not("Discussion" or "Update" or "Vehicle" or "Showcase" or "Question" or "Guide"))throw new AppError(400,"Geçersiz paylaşım türü.");
        if(i.Kind!="Topic"&&(i.Variant is not null||i.Space is not null||i.List is not null||i.Image is not null))throw new AppError(400,"Ekler yalnız ana paylaşımlarda kullanılabilir.");
        if(i.Variant is not null&&(await Database.Query(db,"SELECT 1 FROM hotcollect.catalog_effective WHERE variant_id=@v",ct,("v",i.Variant))).Count==0)throw new AppError(400,"Araç bulunamadı.");
        if(i.Space is not null)await ProfileService.Space(db,i.Space.Value,user,ct,true);
        if(i.List is not null&&(await Database.Query(db,"SELECT 1 FROM hotcollect.lists WHERE id=@id AND user_id=@u",ct,("id",i.List),("u",user))).Count==0)throw new AppError(404,"Liste bulunamadı.");
        if(i.Image is not null&&!i.PhotoConsent)throw new AppError(400,"Fotoğrafın toplulukta yayımlanması için açık izin gereklidir.");
        var bytes=i.Image is null?null:await ImageProcessor.Clean(i.Image,ct);
        var id=edit??Guid.NewGuid();
        // Text is checked automatically (links, contact data, profanity) and published at once.
        // A new photo, an unreviewed photo, or content a moderator rejected/removed still waits for review.
        var review=bytes is not null;
        if(edit is null)await Database.Execute(db,"INSERT INTO hotcollect.community_content(id,author,kind,garage_user,category_id,parent_id,title,body,status) VALUES(@id,@u,@k,@g,@c,@p,@t,@b,@s)",ct,("id",id),("u",user),("k",i.Kind),("g",garage),("c",i.Category),("p",i.Parent),("t",title),("b",body),("s",review?"PendingReview":"Published"));
        else
        {
            var previous=await Database.Query(db,"SELECT id,kind,title,body,status,version,garage_user,parent_id,category_id FROM hotcollect.community_content WHERE id=@id AND author=@u AND version=@v FOR UPDATE",ct,("id",id),("u",user),("v",i.Version));
            if(previous.Count==0||previous[0]["kind"] as string!=i.Kind||previous[0]["garage_user"] as string!=garage||(Guid?)previous[0]["parent_id"]!=i.Parent||(Guid?)previous[0]["category_id"]!=i.Category)throw new AppError(409,"İçerik değişti veya sana ait değil.");
            await Database.Execute(db,"INSERT INTO hotcollect.community_history(id,content_id,actor,version,action,reason,previous) VALUES(@h,@id,@u,@v,'edit','Yazar düzenlemesi',@old::jsonb)",ct,("h",Guid.NewGuid()),("id",id),("u",user),("v",i.Version),("old",JsonSerializer.Serialize(previous[0])));
            var hasPhoto=!i.RemovePhoto&&(await Database.Query(db,"SELECT 1 FROM hotcollect.content_media WHERE content_id=@id",ct,("id",id))).Count>0;
            // A moderator decision stays in force until a moderator publishes again; a second edit cannot skip the queue.
            var held=previous[0]["status"] is "PendingReview"&&(await Database.Query(db,"SELECT action FROM hotcollect.community_history WHERE content_id=@id AND action IN ('Published','Rejected','Removed','PendingReview') ORDER BY created_at DESC,version DESC LIMIT 1",ct,("id",id))) is [{} last]&&last["action"] is not "Published";
            review|=held||previous[0]["status"] is "Rejected" or "Removed"||(hasPhoto&&previous[0]["status"] is "PendingReview");
            await Database.Execute(db,"UPDATE hotcollect.community_content SET title=@t,body=@b,status=@s,reason='',version=version+1,updated_at=now() WHERE id=@id",ct,("t",title),("b",body),("id",id),("s",review?"PendingReview":"Published"));
        }
        await Database.Execute(db,"UPDATE hotcollect.community_content SET post_type=@type,variant_id=@v,space_id=@s,list_id=@l WHERE id=@id",ct,("type",i.PostType),("v",i.Variant),("s",i.Space),("l",i.List),("id",id));
        if(i.RemovePhoto)await Database.Execute(db,"DELETE FROM hotcollect.content_media WHERE content_id=@id",ct,("id",id));
        if(bytes is not null)await storage.Ensure(db,user,bytes.Length,ct,id);
        if(bytes is not null)await Database.Execute(db,"INSERT INTO hotcollect.content_media(content_id,bytes) VALUES(@id,@b) ON CONFLICT(content_id) DO UPDATE SET bytes=@b,consent_at=now()",ct,("id",id),("b",bytes));
        if(!review&&edit is null)await NotifyPublished(db,id,user,i.Kind,garage,i.Parent,ct);
        await tx.CommitAsync(ct);return id;
    }
    static async Task NotifyPublished(Npgsql.NpgsqlConnection db,Guid id,string author,string kind,string? garage,Guid? parent,CancellationToken ct)
    {
        var recipients=await Database.Query(db,"SELECT DISTINCT recipient FROM (SELECT @garage::text AS recipient UNION SELECT author FROM hotcollect.community_content WHERE id=@parent AND status='Published' AND NOT hidden) r WHERE recipient IS NOT NULL AND recipient<>@author AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@author AND b.target=r.recipient) OR (b.target=@author AND b.actor=r.recipient)) AND (@garage::text IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garages g JOIN hotcollect.users u ON u.id=g.user_id WHERE g.user_id=@garage AND g.public AND g.comments_enabled AND u.account_status='Active'))",ct,("garage",garage),("parent",parent??Guid.Empty),("author",author));
        foreach(var recipient in recipients)await CommunityRules.Notice(db,(string)recipient["recipient"]!,"response",id,kind=="Reply"?"Paylaşımına bir yanıt geldi.":"Garajına yeni bir yorum geldi.",ct,content:id,garage:garage);
    }
    public async Task<object> Mine(string user,int page,CancellationToken ct)
    {
        if(page<1||page>100000)throw new AppError(400,"Geçersiz sayfa.");await using var db=await database.Open(ct);return await Database.Query(db,"SELECT c.id,c.kind,c.title,c.body,c.status,c.reason,c.version,c.created_at,c.category_id,c.parent_id,c.post_type,c.variant_id,c.space_id,c.list_id,EXISTS(SELECT 1 FROM hotcollect.content_media m WHERE m.content_id=c.id) AS has_image,(SELECT public_id FROM hotcollect.users WHERE id=c.garage_user) AS garage,(SELECT jsonb_agg(jsonb_build_object('id',a.id,'status',a.status,'resolution',a.resolution) ORDER BY a.created_at DESC) FROM hotcollect.content_appeals a WHERE a.content_id=c.id) AS appeals FROM hotcollect.community_content c WHERE author=@u AND NOT(c.status='Removed' AND c.body='[Silindi]') ORDER BY updated_at DESC,id LIMIT 24 OFFSET @offset",ct,("u",user),("offset",(page-1)*24));
    }
    public async Task Report(string user,Guid id,string reason,CancellationToken ct)
    {
        reason=CommunityRules.Text(reason,1,1000);await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","report:"+user));await CommunityRules.Limit(db,user,"community_reports",configuration.GetValue("Community:ReportsPerHour",10),ct);
        // Reports never automatically hide content or ban its author.
        var n=await Database.Execute(db,"INSERT INTO hotcollect.community_reports(id,content_id,actor,reason) SELECT @new,c.id,@u,@r FROM hotcollect.community_content c WHERE c.id=@id AND c.status='Published' AND NOT c.hidden AND (c.garage_user IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garages WHERE user_id=c.garage_user AND public)) ON CONFLICT DO NOTHING",ct,("new",Guid.NewGuid()),("u",user),("r",reason),("id",id));if(n==0)throw new AppError(409,"İçerik bulunamadı veya daha önce şikâyet ettin.");await tx.CommitAsync(ct);
    }
    public async Task<object> Queue(ClaimsPrincipal actor,string? status,int page,CancellationToken ct)
    {
        AccessService.Require(actor,"ModerationReview");if(page<1||page>100000||status is not(null or "PendingReview" or "Published" or "Rejected" or "Removed" or "Reported"))throw new AppError(400,"Geçersiz filtre.");await using var db=await database.Open(ct);
        return await Database.Query(db,"SELECT c.id,c.kind,c.title,c.body,c.status,c.reason,c.version,c.locked,c.pinned,c.category_id,c.created_at,c.post_type,EXISTS(SELECT 1 FROM hotcollect.content_media m WHERE m.content_id=c.id) AS has_image,u.public_id,g.display_name,(SELECT count(*) FROM hotcollect.community_reports r WHERE r.content_id=c.id AND NOT r.resolved) AS reports FROM hotcollect.community_content c JOIN hotcollect.users u ON u.id=c.author LEFT JOIN hotcollect.garages g ON g.user_id=c.author WHERE (@s='Reported' AND EXISTS(SELECT 1 FROM hotcollect.community_reports r WHERE r.content_id=c.id AND NOT r.resolved)) OR (@s<>'Reported' AND c.status=@s) ORDER BY c.created_at,c.id LIMIT 24 OFFSET @offset",ct,("s",status??"PendingReview"),("offset",(page-1)*24));
    }
    public async Task Decide(ClaimsPrincipal actor,Guid id,CommunityDecision i,CancellationToken ct)
    {
        AccessService.Require(actor,"ModerationReview");var reason=AccessService.Reason(i.Reason);if(i.Decision is not("Published" or "Rejected" or "Removed" or "Manage" or "PendingReview"))throw new AppError(400,"Geçersiz karar.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);var rows=await Database.Query(db,"SELECT * FROM hotcollect.community_content WHERE id=@id AND version=@v FOR UPDATE",ct,("id",id),("v",i.Version));if(rows.Count==0)throw new AppError(409,"İçerik sürümü değişti; yenile.");var before=rows[0];
        if(i.Decision is "Published" or "Rejected" && before["status"] as string!="PendingReview")throw new AppError(409,"Bu sürüm inceleme beklemiyor.");
        if(i.Decision=="PendingReview" && before["status"] as string is not("Rejected" or "Removed"))throw new AppError(409,"Yalnız reddedilmiş veya kaldırılmış içerik yeniden incelemeye alınabilir.");
        if(i.Decision=="Published"&&!i.PhotoReviewed&&(await Database.Query(db,"SELECT 1 FROM hotcollect.content_media WHERE content_id=@id",ct,("id",id))).Count>0)throw new AppError(400,"Fotoğrafın uygunluğunu ve kişisel veri içermediğini ayrıca doğrula.");
        if(i.Decision=="Published"){CommunityRules.Text((string)before["body"]!,1,3000);CommunityRules.Text((string)before["title"]!,0,120);}
        var n=await Database.Execute(db,"UPDATE hotcollect.community_content SET status=CASE WHEN @decision='Manage' THEN status ELSE @decision END,reason=@r,locked=coalesce(@locked,locked),pinned=coalesce(@pinned,pinned),category_id=coalesce(@category,category_id),version=version+1,updated_at=now() WHERE id=@id AND version=@v",ct,("decision",i.Decision),("r",reason),("locked",i.Locked),("pinned",i.Pinned),("category",i.Category),("id",id),("v",i.Version));if(n==0)throw new AppError(409,"İçerik değişti.");
        await Database.Execute(db,"INSERT INTO hotcollect.community_history(id,content_id,actor,version,action,reason,previous) VALUES(@h,@id,@u,@v,@a,@r,@before::jsonb)",ct,("h",Guid.NewGuid()),("id",id),("u",AccessService.User(actor)),("v",i.Version),("a",i.Decision),("r",reason),("before",JsonSerializer.Serialize(before)));
        await Database.Execute(db,"UPDATE hotcollect.community_reports SET resolved=true WHERE content_id=@id",ct,("id",id));
        if(i.Decision=="Published" && before["hidden"] is not true)
        {
            await NotifyPublished(db,id,(string)before["author"]!,(string)before["kind"]!,(string?)before["garage_user"],(Guid?)before["parent_id"],ct);
        }
        await CommunityRules.Notice(db,(string)before["author"]!,"moderation:"+(i.Version+1),id,"Paylaşımın için moderasyon kararı verildi.",ct,content:id);await tx.CommitAsync(ct);
    }
    public async Task Remove(string user,Guid id,int version,bool hide,CancellationToken ct)
    {
        await using var db=await database.Open(ct);var n=await Database.Execute(db,hide?"UPDATE hotcollect.community_content SET hidden=true,version=version+1 WHERE id=@id AND garage_user=@u AND status='Published' AND version=@v":"UPDATE hotcollect.community_content SET status='Removed',body='[Silindi]',title='',reason='',version=version+1 WHERE id=@id AND author=@u AND version=@v",ct,("id",id),("u",user),("v",version));if(n==0)throw new AppError(409,"İçerik değişti veya yetkin yok.");if(!hide)await Database.Execute(db,"DELETE FROM hotcollect.content_media WHERE content_id=@id",ct,("id",id));
    }
    public async Task<byte[]> Image(Guid id,ClaimsPrincipal actor,CancellationToken ct)
    {
        var user=actor.Identity?.IsAuthenticated==true?AccessService.User(actor):"";
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT m.bytes FROM hotcollect.content_media m JOIN hotcollect.community_content c ON c.id=m.content_id JOIN hotcollect.users u ON u.id=c.author WHERE c.id=@id AND ((c.status='Published' AND NOT c.hidden AND u.account_status='Active' AND (c.parent_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.community_content p WHERE p.id=c.parent_id AND p.status='Published' AND NOT p.hidden)) AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@u AND b.target=c.author) OR (b.target=@u AND b.actor=c.author))) OR c.author=@u OR @moderator)",ct,("id",id),("u",user),("moderator",Moderator(actor)));
        if(rows.Count==0)throw new AppError(404,"Fotoğraf bulunamadı.");return (byte[])rows[0]["bytes"]!;
    }
    public async Task Like(string user,Guid id,bool active,CancellationToken ct)
    {
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","content-like:"+user));
        // Taking a like back always works, even after the post was hidden or removed.
        if(!active){await Database.Execute(db,"DELETE FROM hotcollect.content_likes WHERE content_id=@id AND user_id=@u",ct,("id",id),("u",user));await tx.CommitAsync(ct);return;}
        var rows=await Database.Query(db,"SELECT c.author FROM hotcollect.community_content c JOIN hotcollect.users a ON a.id=c.author WHERE c.id=@id AND c.status='Published' AND NOT c.hidden AND a.account_status='Active' AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@u AND b.target=c.author) OR(b.target=@u AND b.actor=c.author)) AND (c.garage_user IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garages g WHERE g.user_id=c.garage_user AND g.public AND g.comments_enabled)) FOR SHARE OF c",ct,("id",id),("u",user));
        if(rows.Count==0)throw new AppError(404,"Paylaşım bulunamadı.");
        if((await Database.Query(db,"SELECT 1 FROM hotcollect.users WHERE id=@u AND community_restricted",ct,("u",user))).Count>0)throw new AppError(403,"Topluluk işlemlerin kısıtlanmış.");
        var n=(long)(await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.content_likes WHERE user_id=@u AND created_at>now()-interval '1 hour'",ct,("u",user)))[0]["n"]!;if(n>=60)throw new AppError(429,"Etkileşim sınırına ulaştın.");
        await Database.Execute(db,"INSERT INTO hotcollect.content_likes(content_id,user_id) VALUES(@id,@u) ON CONFLICT DO NOTHING",ct,("id",id),("u",user));
        await tx.CommitAsync(ct);
    }
    public async Task<object> ReviewDetail(ClaimsPrincipal actor,Guid id,CancellationToken ct)
    {
        AccessService.Require(actor,"ModerationReview");await using var db=await database.Open(ct);
        var history=await Database.Query(db,"SELECT version,action,reason,created_at FROM hotcollect.community_history WHERE content_id=@id ORDER BY created_at DESC LIMIT 50",ct,("id",id));
        var reports=await Database.Query(db,"SELECT id,reason,resolved,created_at FROM hotcollect.community_reports WHERE content_id=@id ORDER BY created_at DESC LIMIT 50",ct,("id",id));return new{history,reports};
    }
    public async Task Appeal(string user,Guid content,string message,CancellationToken ct)
    {
        message=CommunityRules.Text(message,1,2000);await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","content-appeal:"+user));
        var recent=await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.content_appeals WHERE user_id=@u AND created_at>now()-interval '1 day'",ct,("u",user));if((long)recent[0]["n"]!>=5)throw new AppError(429,"Günlük itiraz sınırına ulaştın.");
        var n=await Database.Execute(db,"INSERT INTO hotcollect.content_appeals(id,content_id,user_id,message) SELECT @new,id,@u,@m FROM hotcollect.community_content WHERE id=@id AND author=@u AND status IN ('Rejected','Removed') AND reason<>'' ON CONFLICT DO NOTHING",ct,("new",Guid.NewGuid()),("u",user),("m",message),("id",content));if(n==0)throw new AppError(409,"İtiraz edilebilir karar yok veya itirazın bekliyor.");await tx.CommitAsync(ct);
    }
    public async Task<object> Appeals(ClaimsPrincipal actor,int page,CancellationToken ct)
    {
        AccessService.Require(actor,"ModerationReview");if(page<1||page>100000)throw new AppError(400,"Geçersiz sayfa.");await using var db=await database.Open(ct);return await Database.Query(db,"SELECT a.id,a.content_id,a.message,a.created_at,c.title,c.body,c.reason,c.version FROM hotcollect.content_appeals a JOIN hotcollect.community_content c ON c.id=a.content_id WHERE a.status='Pending' ORDER BY a.created_at,a.id LIMIT 24 OFFSET @offset",ct,("offset",(page-1)*24));
    }
    public async Task ResolveAppeal(ClaimsPrincipal actor,Guid id,string resolution,CancellationToken ct)
    {
        AccessService.Require(actor,"ModerationReview");resolution=AccessService.Reason(resolution);await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var rows=await Database.Query(db,"UPDATE hotcollect.content_appeals SET status='Resolved',resolution=@r,reviewed_by=@a,reviewed_at=now() WHERE id=@id AND status='Pending' RETURNING user_id,content_id",ct,("r",resolution),("a",AccessService.User(actor)),("id",id));if(rows.Count==0)throw new AppError(409,"İtiraz zaten sonuçlandı.");
        await CommunityRules.Notice(db,(string)rows[0]["user_id"]!,"appeal",id,"Paylaşım itirazın sonuçlandı.",ct);await AccessService.Audit(db,AccessService.User(actor),(string)rows[0]["user_id"]!,"content.appeal",resolution,new{id},new{status="Resolved"},ct);await tx.CommitAsync(ct);
    }

}
