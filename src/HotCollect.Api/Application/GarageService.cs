using System.Security.Claims;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;
namespace HotCollect.Application;
public sealed class GarageService(Database database,IConfiguration configuration)
{
    const string Visible="g.public AND u.account_status='Active'";
    public async Task<object> Mine(string user,CancellationToken ct)
    {
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT g.*,u.public_id FROM hotcollect.users u LEFT JOIN hotcollect.garages g ON g.user_id=u.id WHERE u.id=@u",ct,("u",user));
        // Own settings may contain the internal user id; never use these DTOs on public routes.
        rows[0].Remove("user_id");rows[0]["public_lists"]=await Database.Query(db,"SELECT l.id,coalesce(p.public,false) AS public FROM hotcollect.lists l LEFT JOIN hotcollect.public_lists p ON p.list_id=l.id WHERE l.user_id=@u",ct,("u",user));return rows[0];
    }
    public async Task Save(string user,GarageInput i,CancellationToken ct)
    {
        var username=CommunityRules.Address(i.Username,40);var slug=CommunityRules.Address(i.Slug,60);
        var display=CommunityRules.Text(i.DisplayName,1,60);var name=CommunityRules.Text(i.Name,1,80);var bio=CommunityRules.Text(i.Bio,0,500);var tags=CommunityRules.Text(i.Tags,0,160);
        if(i.Featured is null||i.Featured.Length>6||i.RankSpending&&!i.ShowSpending)throw new AppError(400,"Vitrin veya paylaşım tercihlerini kontrol edin.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var restricted=await Database.Query(db,"SELECT community_restricted FROM hotcollect.users WHERE id=@u",ct,("u",user));
        if(restricted[0]["community_restricted"] is true&&i.Public)throw new AppError(403,"Topluluk paylaşımınız kısıtlanmış.");
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","garage:"+user));
        var featured=i.Featured.Distinct().ToArray();
        var count=await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=ANY(@ids)",ct,("u",user),("ids",featured));
        if((long)count[0]["n"]! != featured.Length)throw new AppError(400,"Vitrine yalnız koleksiyonunuzdaki araçları ekleyebilirsiniz.");
        foreach(var (kind,address) in new[]{("u",username),("garaj",slug)})
        {
            var n=await Database.Execute(db,"INSERT INTO hotcollect.garage_addresses(kind,address,user_id) VALUES(@k,@a,@u) ON CONFLICT(kind,address) DO UPDATE SET user_id=EXCLUDED.user_id WHERE hotcollect.garage_addresses.user_id=EXCLUDED.user_id",ct,("k",kind),("a",address),("u",user));
            if(n==0)throw new AppError(409,"Bu adres daha önce alınmış; farklı bir adres seçin.");
        }
        var saved=await Database.Execute(db,"INSERT INTO hotcollect.garages(user_id,username,slug,display_name,name,bio,tags,public,show_counts,show_rarity,show_spending,rank_spending,share_activity,comments_enabled,social_notifications,featured,published_at) VALUES(@u,@username,@slug,@d,@name,@bio,@tags,@public,@counts,@rarity,@spending,@rank,@activity,@comments,@notices,@featured,CASE WHEN @public THEN now() END) ON CONFLICT(user_id) DO UPDATE SET username=@username,slug=@slug,display_name=@d,name=@name,bio=@bio,tags=@tags,public=@public,show_counts=@counts,show_rarity=@rarity,show_spending=@spending,rank_spending=@rank,share_activity=@activity,comments_enabled=@comments,social_notifications=@notices,featured=@featured,version=hotcollect.garages.version+1,published_at=coalesce(hotcollect.garages.published_at,CASE WHEN @public THEN now() END),updated_at=now() WHERE hotcollect.garages.version=@v",ct,("u",user),("username",username),("slug",slug),("d",display),("name",name),("bio",bio),("tags",tags),("public",i.Public),("counts",i.ShowCounts),("rarity",i.ShowRarity),("spending",i.ShowSpending),("rank",i.RankSpending),("activity",i.ShareActivity),("comments",i.CommentsEnabled),("notices",i.SocialNotifications),("featured",featured),("v",i.Version));
        if(saved==0)throw new AppError(409,"Garaj ayarları değişti; yenileyin.");
        if(i.Public&&i.ShareActivity)await Database.Execute(db,"INSERT INTO hotcollect.community_events(id,user_id,kind) VALUES(@id,@u,'Showcase')",ct,("id",Guid.NewGuid()),("u",user));
        await tx.CommitAsync(ct);
    }
    public static async Task<string> Resolve(NpgsqlConnection db,Guid id,string? viewer,CancellationToken ct,bool own=false)
    {
        var rows=await Database.Query(db,$"SELECT u.id FROM hotcollect.users u JOIN hotcollect.garages g ON g.user_id=u.id WHERE u.public_id=@id AND (({Visible}) OR (@own AND u.id=@viewer AND u.account_status='Active'))",ct,("id",id),("viewer",viewer??""),("own",own));
        if(rows.Count==0)throw new AppError(404,"Garaj bulunamadı veya paylaşılmıyor.");return (string)rows[0]["id"]!;
    }
    public async Task<object> ByAddress(string kind,string address,string? viewer,CancellationToken ct)
    {
        if(kind is not("u" or "garaj")||address.Length>80)throw new AppError(404,"Garaj bulunamadı.");
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,$"SELECT u.public_id FROM hotcollect.garage_addresses a JOIN hotcollect.garages g ON g.user_id=a.user_id JOIN hotcollect.users u ON u.id=g.user_id WHERE a.kind=@k AND a.address=@a AND {Visible}",ct,("k",kind),("a",address.ToLowerInvariant()));
        if(rows.Count==0)throw new AppError(404,"Garaj bulunamadı veya paylaşılmıyor.");return await Detail((Guid)rows[0]["public_id"]!,viewer,ct);
    }
    public async Task<object> Detail(Guid id,string? viewer,CancellationToken ct)
    {
        await using var db=await database.Open(ct);var user=await Resolve(db,id,viewer,ct);
        var row=(await Database.Query(db,"SELECT u.public_id,g.username,g.slug,g.display_name,g.name,g.bio,g.tags,g.show_counts,g.show_rarity,g.comments_enabled,(SELECT count(*) FROM hotcollect.garage_votes WHERE target=g.user_id AND active) AS votes,(SELECT count(*) FROM hotcollect.garage_follows WHERE target=g.user_id AND active) AS followers,EXISTS(SELECT 1 FROM hotcollect.garage_votes WHERE actor=@viewer AND target=g.user_id AND active) AS voted,EXISTS(SELECT 1 FROM hotcollect.garage_follows WHERE actor=@viewer AND target=g.user_id AND active) AS following,EXISTS(SELECT 1 FROM hotcollect.community_blocks WHERE actor=@viewer AND target=g.user_id) AS blocked,(SELECT count(*) FROM hotcollect.photo_rewards WHERE user_id=g.user_id) AS approved_contributions FROM hotcollect.garages g JOIN hotcollect.users u ON u.id=g.user_id WHERE g.user_id=@u",ct,("viewer",viewer??""),("u",user)))[0];
        var flags=(await Database.Query(db,"SELECT show_counts,show_rarity,show_spending FROM hotcollect.garages WHERE user_id=@u",ct,("u",user)))[0];
        if(flags["show_counts"] is true)row["physical_count"]=(await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id WHERE c.user_id=@u",ct,("u",user)))[0]["n"];
        if(flags["show_rarity"] is true)row["rare_variants"]=(await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE c.user_id=@u AND coalesce(v.catalog->>'rarity','')<>''",ct,("u",user)))[0]["n"];
        if(flags["show_spending"] is true)row["spending"]=await Database.Query(db,"SELECT currency,sum(purchase_price) AS total,count(purchase_price) AS priced,count(*)-count(purchase_price) AS unknown FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id WHERE c.user_id=@u GROUP BY currency ORDER BY currency",ct,("u",user));
        row["completed_series"]=await Database.Query(db,"SELECT s.name,s.release_year,s.segment FROM hotcollect.series_scopes s JOIN hotcollect.catalog_effective v ON v.catalog->>'series_name'=s.name AND v.catalog->>'release_year'=s.release_year::text AND v.catalog->>'segment'=s.segment LEFT JOIN hotcollect.collection_items c ON c.variant_id=v.variant_id AND c.user_id=@u WHERE s.completeness_verified GROUP BY s.id HAVING count(*)=count(c.id) AND count(*)>0",ct,("u",user));
        row["featured"]=await Database.Query(db,"SELECT c.variant_id,v.catalog->>'title' AS title,v.catalog->>'release_year' AS year FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) JOIN hotcollect.garages g ON g.user_id=c.user_id WHERE c.user_id=@u AND c.variant_id=ANY(g.featured)",ct,("u",user));
        row["lists"]=await Database.Query(db,"SELECT l.id,l.name,l.description FROM hotcollect.lists l JOIN hotcollect.public_lists p ON p.list_id=l.id AND p.public WHERE l.user_id=@u ORDER BY l.name,l.id",ct,("u",user));return row;
    }
    public async Task<object> Explore(string? q,string? sort,string? currency,int page,CancellationToken ct)
    {
        if(page<1||page>100000||q?.Length>100)throw new AppError(400,"Geçersiz arama.");
        var order=sort switch{"week"=>"week_votes DESC","month"=>"month_votes DESC","new"=>"g.published_at DESC","size"=>"variants DESC","rare"=>"rare DESC NULLS LAST","spending"=>"spending DESC NULLS LAST","fresh"=>"votes ASC,g.published_at DESC",null or "popular"=>"votes DESC",_=>throw new AppError(400,"Geçersiz sıralama.")};
        if(sort=="spending"&&(currency is null||!System.Text.RegularExpressions.Regex.IsMatch(currency,"^[A-Z]{3}$")))throw new AppError(400,"Para birimi seçin.");
        await using var db=await database.Open(ct);
        var items=await Database.Query(db,$"SELECT u.public_id,g.slug,g.username,g.display_name,g.name,g.bio,g.tags,(SELECT count(*) FROM hotcollect.garage_votes WHERE target=u.id AND active) AS votes,(SELECT count(*) FROM hotcollect.garage_votes WHERE target=u.id AND active AND first_at>now()-interval '7 days') AS week_votes,(SELECT count(*) FROM hotcollect.garage_votes WHERE target=u.id AND active AND first_at>now()-interval '30 days') AS month_votes,(SELECT count(*) FROM hotcollect.collection_items WHERE user_id=u.id) AS variants,CASE WHEN g.show_rarity THEN (SELECT count(*) FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE c.user_id=u.id AND coalesce(v.catalog->>'rarity','')<>'') END AS rare,CASE WHEN g.rank_spending AND g.show_spending THEN (SELECT sum(i.purchase_price) FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id WHERE c.user_id=u.id AND i.currency=@currency) END AS spending FROM hotcollect.garages g JOIN hotcollect.users u ON u.id=g.user_id WHERE {Visible} AND (@q='' OR concat_ws(' ',g.username,g.display_name,g.name,g.tags) ILIKE '%'||@q||'%') AND (@sort<>'spending' OR (g.rank_spending AND g.show_spending)) AND (@sort<>'rare' OR g.show_rarity) ORDER BY {order},u.public_id LIMIT 25 OFFSET @offset",ct,("q",q??""),("sort",sort??"popular"),("currency",currency??""),("offset",(page-1)*24));
        return new{items=items.Take(24),hasMore=items.Count>24,page};
    }
    public async Task<object> Vehicles(Guid id,string? viewer,string? q,int page,Guid? list,CancellationToken ct)
    {
        if(page<1||page>100000||q?.Length>100)throw new AppError(400,"Geçersiz arama.");
        await using var db=await database.Open(ct);var user=await Resolve(db,id,viewer,ct);
        if(list is not null && (await Database.Query(db,"SELECT l.id FROM hotcollect.lists l JOIN hotcollect.public_lists p ON p.list_id=l.id AND p.public WHERE l.id=@id AND l.user_id=@u",ct,("id",list),("u",user))).Count==0)throw new AppError(404,"Liste paylaşılmıyor.");
        var source=list is null?"hotcollect.collection_items c":"hotcollect.list_items c JOIN hotcollect.lists l ON l.id=c.list_id";
        var where=list is null?"c.user_id=@u":"l.user_id=@u AND l.id=@list";
        var rows=await Database.Query(db,$"SELECT v.variant_id,v.catalog->>'title' AS title,v.catalog->>'oem' AS brand,v.catalog->>'release_year' AS year,v.catalog->>'series_name' AS series,v.catalog->>'body_color' AS color,v.catalog->>'wheel_types' AS wheels,v.catalog->>'rarity' AS rarity,(SELECT p.id FROM hotcollect.photos p JOIN hotcollect.users pu ON pu.id=p.user_id WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent AND pu.account_status='Active' LIMIT 1) AS photo_id FROM {source} JOIN hotcollect.catalog_effective v USING(variant_id) WHERE {where} AND (@q='' OR concat_ws(' ',v.catalog->>'title',v.catalog->>'sku',v.catalog->>'oem',v.catalog->>'body_color',v.catalog->>'series_name') ILIKE '%'||@q||'%') ORDER BY v.catalog->>'title',v.variant_id LIMIT 25 OFFSET @offset",ct,("u",user),("list",list??Guid.Empty),("q",q??""),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    public async Task Social(string actor,Guid id,string kind,bool active,CancellationToken ct)
    {
        if(kind is not("vote" or "follow" or "block"))throw new AppError(400,"Geçersiz işlem.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);string target;
        if(kind=="block"&&!active){var known=await Database.Query(db,"SELECT b.target FROM hotcollect.community_blocks b JOIN hotcollect.users u ON u.id=b.target WHERE b.actor=@a AND u.public_id=@id",ct,("a",actor),("id",id));if(known.Count==0){await tx.CommitAsync(ct);return;}target=(string)known[0]["target"]!;}else target=await Resolve(db,id,actor,ct);
        await Database.Execute(db,"SELECT pg_advisory_xact_lock_shared(hashtextextended(@u,0))",ct,("u","garage:"+target));
        if(kind!="block"||active)await Resolve(db,id,actor,ct);
        if(actor==target)throw new AppError(400,"Kendi garajınıza bu işlemi yapamazsınız.");
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","social:"+actor));
        var restricted=await Database.Query(db,"SELECT community_restricted FROM hotcollect.users WHERE id=@u",ct,("u",actor));
        if(restricted[0]["community_restricted"] is true && kind!="block")throw new AppError(403,"Topluluk işlemleriniz kısıtlanmış.");
        var blocked=await Database.Query(db,"SELECT 1 FROM hotcollect.community_blocks WHERE (actor=@a AND target=@t) OR (actor=@t AND target=@a)",ct,("a",actor),("t",target));
        if(kind!="block"&&blocked.Count>0)throw new AppError(403,"Bu hesapla etkileşim kurulamıyor.");
        if(kind=="block")
        {
            if(active){await Database.Execute(db,"INSERT INTO hotcollect.community_blocks VALUES(@a,@t) ON CONFLICT DO NOTHING",ct,("a",actor),("t",target));foreach(var table in new[]{"garage_votes","garage_follows"})await Database.Execute(db,$"UPDATE hotcollect.{table} SET active=false WHERE (actor=@a AND target=@t) OR (actor=@t AND target=@a)",ct,("a",actor),("t",target));}
            else await Database.Execute(db,"DELETE FROM hotcollect.community_blocks WHERE actor=@a AND target=@t",ct,("a",actor),("t",target));
        }
        else
        {
            var table=kind=="vote"?"garage_votes":"garage_follows";
            if(active){var limits=await Database.Query(db,$"SELECT count(*) AS n FROM hotcollect.{table} WHERE actor=@a AND first_at>now()-interval '1 hour'",ct,("a",actor));if((long)limits[0]["n"]!>=configuration.GetValue("Community:SocialTargetsPerHour",60))throw new AppError(429,"Topluluk etkileşim sınırına ulaştınız.");}
            var fresh=await Database.Query(db,$"INSERT INTO hotcollect.{table}(actor,target,active) VALUES(@a,@t,@active) ON CONFLICT(actor,target) DO UPDATE SET active=@active RETURNING first_at=now() AS fresh",ct,("a",actor),("t",target),("active",active));
            if(active&&fresh[0]["fresh"] is true){var publicActor=await Database.Query(db,"SELECT public_id FROM hotcollect.users WHERE id=@u",ct,("u",actor));await CommunityRules.Notice(db,target,kind,(Guid)publicActor[0]["public_id"]!,kind=="vote"?"Garajınız +1 aldı.":"Garajınız takip edildi.",ct);}
        }
        await tx.CommitAsync(ct);
    }
    public async Task ShareList(string user,Guid id,bool publish,CancellationToken ct)
    {
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var rows=await Database.Query(db,"SELECT name,description FROM hotcollect.lists WHERE id=@id AND user_id=@u FOR UPDATE",ct,("id",id),("u",user));if(rows.Count==0)throw new AppError(404,"Liste bulunamadı.");
        if(publish){CommunityRules.Text((string)rows[0]["name"]!,1,80);CommunityRules.Text((string)rows[0]["description"]!,0,1000);}
        await Database.Execute(db,"INSERT INTO hotcollect.public_lists(list_id,public) VALUES(@id,@p) ON CONFLICT(list_id) DO UPDATE SET public=@p",ct,("id",id),("p",publish));await tx.CommitAsync(ct);
    }
    public async Task<object> Compare(Guid a,Guid b,string? viewer,string mode,int page,CancellationToken ct)
    {
        if(page<1||page>100000||mode is not("common" or "onlyA" or "onlyB"))throw new AppError(400,"Geçersiz karşılaştırma.");
        await using var db=await database.Open(ct);var ua=await Resolve(db,a,viewer,ct,true);var ub=await Resolve(db,b,viewer,ct,true);
        var where=mode=="common"?"a AND b":mode=="onlyA"?"a AND NOT b":"b AND NOT a";
        var rows=await Database.Query(db,$"WITH variants AS (SELECT variant_id,bool_or(user_id=@a) AS a,bool_or(user_id=@b) AS b FROM hotcollect.collection_items WHERE user_id IN (@a,@b) GROUP BY variant_id) SELECT v.variant_id,v.catalog->>'title' AS title,v.catalog->>'release_year' AS year FROM variants x JOIN hotcollect.catalog_effective v USING(variant_id) WHERE {where} ORDER BY v.catalog->>'title',v.variant_id LIMIT 25 OFFSET @offset",ct,("a",ua),("b",ub),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    public async Task<object> Feed(string user,int page,CancellationToken ct)
    {
        if(page<1||page>100000)throw new AppError(400,"Geçersiz sayfa.");await using var db=await database.Open(ct);
        var rows=await Database.Query(db,$"SELECT e.id,e.kind,e.created_at,u.public_id,g.slug,g.display_name,g.name FROM hotcollect.community_events e JOIN hotcollect.garages g ON g.user_id=e.user_id JOIN hotcollect.users u ON u.id=g.user_id JOIN hotcollect.garage_follows f ON f.target=g.user_id AND f.actor=@u AND f.active WHERE {Visible} AND g.share_activity AND (e.variant_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.collection_items ci WHERE ci.user_id=g.user_id AND ci.variant_id=e.variant_id)) AND (e.list_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.public_lists pl WHERE pl.list_id=e.list_id AND pl.public)) AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@u AND b.target=g.user_id) OR(b.target=@u AND b.actor=g.user_id)) ORDER BY e.created_at DESC,e.id LIMIT 25 OFFSET @offset",ct,("u",user),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
}
