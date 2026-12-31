using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;
namespace HotCollect.Application;

// A profile is the social identity; a space contains explicit references to private inventory.
public sealed class ProfileService(Database database)
{
    internal const string Selected="EXISTS(SELECT 1 FROM hotcollect.garage_space_items si JOIN hotcollect.garage_spaces sp ON sp.id=si.space_id WHERE si.item_id=c.id AND sp.user_id=c.user_id AND sp.public)";
    static void Page(int page){if(page<1||page>100000)throw new AppError(400,"Geçersiz sayfa.");}
    internal static async Task<Dictionary<string,object?>> Space(NpgsqlConnection db,Guid id,string? viewer,CancellationToken ct,bool own=false)
    {
        var rows=await Database.Query(db,"SELECT s.id,s.name,s.description,s.public,s.version,s.is_default,s.user_id,g.username,g.display_name,u.public_id FROM hotcollect.garage_spaces s JOIN hotcollect.users u ON u.id=s.user_id JOIN hotcollect.garages g ON g.user_id=u.id WHERE s.id=@id AND u.account_status='Active' AND ((s.user_id=@viewer) OR (NOT @own AND s.public AND g.public))",ct,("id",id),("viewer",viewer??""),("own",own));
        if(rows.Count==0)throw new AppError(404,"Garaj bulunamadı veya paylaşılmıyor.");return rows[0];
    }
    public async Task<object> Profile(string username,string? viewer,CancellationToken ct)
    {
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT u.public_id,g.username,g.display_name,u.picture_url AS picture,g.cover,g.bio,g.show_collection,g.show_lists,g.public,g.share_collection,g.comments_enabled,(SELECT count(*) FROM hotcollect.garage_votes WHERE target=u.id AND active) AS votes,EXISTS(SELECT 1 FROM hotcollect.garage_votes WHERE actor=@viewer AND target=u.id AND active) AS voted,EXISTS(SELECT 1 FROM hotcollect.community_blocks WHERE actor=@viewer AND target=u.id) AS blocked,(u.id=@viewer) AS owned,(SELECT count(*) FROM hotcollect.garage_follows WHERE target=u.id AND active) AS followers,(SELECT count(*) FROM hotcollect.garage_follows f JOIN hotcollect.garages fg ON fg.user_id=f.target JOIN hotcollect.users fu ON fu.id=f.target WHERE f.actor=u.id AND f.active AND fg.public AND fu.account_status='Active') AS following_count,EXISTS(SELECT 1 FROM hotcollect.garage_follows WHERE actor=@viewer AND target=u.id AND active) AS following,(SELECT count(DISTINCT c.variant_id) FROM hotcollect.collection_items c WHERE c.user_id=u.id AND "+Selected+") AS vehicles FROM hotcollect.garage_addresses a JOIN hotcollect.users u ON u.id=a.user_id JOIN hotcollect.garages g ON g.user_id=u.id WHERE a.kind='u' AND a.address=@name AND u.account_status='Active' AND (g.public OR u.id=@viewer)",ct,("name",username.ToLowerInvariant()),("viewer",viewer??""));
        if(rows.Count>0)return rows[0];
        // Private profiles: only the identity already shown on their public posts, nothing else.
        var hidden=await Database.Query(db,"SELECT g.username,g.display_name,g.cover,true AS private FROM hotcollect.garage_addresses a JOIN hotcollect.users u ON u.id=a.user_id JOIN hotcollect.garages g ON g.user_id=u.id WHERE a.kind='u' AND a.address=@name AND u.account_status='Active'",ct,("name",username.ToLowerInvariant()));
        if(hidden.Count==0)throw new AppError(404,"Profil bulunamadı.");return hidden[0];
    }
    public async Task<bool> SearchVisible(string username,CancellationToken ct)
    {
        await using var db=await database.Open(ct);
        return (await Database.Query(db,"SELECT 1 FROM hotcollect.garages g JOIN hotcollect.users u ON u.id=g.user_id WHERE g.username=@n AND g.public AND g.search_visible AND u.account_status='Active' AND NOT u.community_restricted",ct,("n",username))).Count>0;
    }
    public async Task<object> Spaces(string? user,Guid? profile,int page,CancellationToken ct)
    {
        Page(page);await using var db=await database.Open(ct);string owner;
        if(profile is null)owner=user??throw new AppError(401,"Giriş yap.");else owner=await GarageService.Resolve(db,profile.Value,user,ct,true);
        var rows=await Database.Query(db,"SELECT s.id,s.name,s.description,s.public,s.version,s.is_default,(SELECT count(*) FROM hotcollect.garage_space_items si JOIN hotcollect.collection_items c ON c.id=si.item_id WHERE si.space_id=s.id AND c.user_id=s.user_id) AS vehicles,(SELECT coalesce(jsonb_agg(x),'[]'::jsonb) FROM (SELECT c.variant_id,v.catalog->>'title' AS title,(SELECT p.id FROM hotcollect.photos p JOIN hotcollect.users pu ON pu.id=p.user_id WHERE p.variant_id=c.variant_id AND p.status='Approved' AND p.consent AND pu.account_status='Active' LIMIT 1) AS photo_id FROM hotcollect.garage_space_items si JOIN hotcollect.collection_items c ON c.id=si.item_id JOIN hotcollect.catalog_effective v USING(variant_id) WHERE si.space_id=s.id AND c.user_id=s.user_id ORDER BY v.catalog->>'title',c.variant_id LIMIT 3) x) AS preview FROM hotcollect.garage_spaces s WHERE s.user_id=@u AND (s.public OR s.user_id=@viewer) ORDER BY s.is_default DESC,s.created_at,s.id LIMIT 25 OFFSET @offset",ct,("u",owner),("viewer",user??""),("offset",(page-1)*24));
        return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    public async Task<Guid> Save(string user,Guid? id,SpaceInput input,CancellationToken ct)
    {
        var name=CommunityRules.Text(input.Name,1,80);var description=CommunityRules.Text(input.Description,0,500);
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","spaces:"+user));
        if(input.Public&&(await Database.Query(db,"SELECT 1 FROM hotcollect.users WHERE id=@u AND community_restricted",ct,("u",user))).Count>0)throw new AppError(403,"Topluluk paylaşımın kısıtlanmış.");
        var key=id??Guid.NewGuid();
        if(id is null){if((long)(await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.garage_spaces WHERE user_id=@u",ct,("u",user)))[0]["n"]!>=30)throw new AppError(400,"En fazla 30 garaj oluşturabilirsin.");await Database.Execute(db,"INSERT INTO hotcollect.garage_spaces(id,user_id,name,description,public) VALUES(@id,@u,@n,@d,@p)",ct,("id",key),("u",user),("n",name),("d",description),("p",input.Public));}
        else if(await Database.Execute(db,"UPDATE hotcollect.garage_spaces SET name=@n,description=@d,public=@p,version=version+1 WHERE id=@id AND user_id=@u AND version=@v",ct,("id",key),("u",user),("v",input.Version),("n",name),("d",description),("p",input.Public))==0)throw new AppError(409,"Garaj değişti veya sana ait değil; yenile.");
        await tx.CommitAsync(ct);return key;
    }
    public async Task Remove(string user,Guid id,int version,CancellationToken ct)
    {
        await using var db=await database.Open(ct);if(await Database.Execute(db,"DELETE FROM hotcollect.garage_spaces WHERE id=@id AND user_id=@u AND version=@v AND NOT is_default",ct,("id",id),("u",user),("v",version))==0)throw new AppError(409,"Ana garaj silinemez; kayıt değişmiş veya sana ait olmayabilir.");
    }
    public async Task Member(string user,Guid id,SpaceMemberInput input,CancellationToken ct)
    {
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);await Space(db,id,user,ct,true);
        // Lock parent so a concurrent visibility/edit/delete cannot bypass ownership.
        await Database.Query(db,"SELECT id FROM hotcollect.garage_spaces WHERE id=@id FOR UPDATE",ct,("id",id));
        if(input.Active&&(await Database.Query(db,"SELECT 1 FROM hotcollect.users WHERE id=@u AND community_restricted",ct,("u",user))).Count>0)throw new AppError(403,"Topluluk paylaşımın kısıtlanmış.");
        if(input.Active){var n=await Database.Execute(db,"INSERT INTO hotcollect.garage_space_items(space_id,item_id) SELECT @s,id FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=@v ON CONFLICT DO NOTHING",ct,("s",id),("u",user),("v",input.VariantId));if(n==0&&(await Database.Query(db,"SELECT 1 FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=@v",ct,("u",user),("v",input.VariantId))).Count==0)throw new AppError(400,"Yalnız koleksiyonundaki araçları seçebilirsin.");}
        else await Database.Execute(db,"DELETE FROM hotcollect.garage_space_items si USING hotcollect.collection_items c WHERE si.item_id=c.id AND si.space_id=@s AND c.user_id=@u AND c.variant_id=@v",ct,("s",id),("u",user),("v",input.VariantId));
        await tx.CommitAsync(ct);
    }
    public async Task AddMany(string user,Guid id,Guid[] ids,CancellationToken ct)
    {
        if(ids is null||ids.Length>200||ids.Length==0)throw new AppError(400,"1–200 araç seç.");ids=ids.Distinct().ToArray();
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);await Space(db,id,user,ct,true);
        await Database.Query(db,"SELECT id FROM hotcollect.garage_spaces WHERE id=@id FOR UPDATE",ct,("id",id));
        if((await Database.Query(db,"SELECT 1 FROM hotcollect.users WHERE id=@u AND community_restricted",ct,("u",user))).Count>0)throw new AppError(403,"Topluluk paylaşımın kısıtlanmış.");
        var count=(long)(await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=ANY(@ids)",ct,("u",user),("ids",ids)))[0]["n"]!;
        if(count!=ids.Length)throw new AppError(400,"Yalnız koleksiyonundaki araçları seçebilirsin.");
        await Database.Execute(db,"INSERT INTO hotcollect.garage_space_items(space_id,item_id) SELECT @s,id FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=ANY(@ids) ON CONFLICT DO NOTHING",ct,("s",id),("u",user),("ids",ids));await tx.CommitAsync(ct);
    }
    public async Task<object> Detail(Guid id,string? viewer,CancellationToken ct)
    {
        await using var db=await database.Open(ct);var row=await Space(db,id,viewer,ct);row["owned"]=row["user_id"] as string==viewer;row.Remove("user_id");return row;
    }
    public async Task<object> Vehicles(Guid id,string? viewer,string? q,int page,CancellationToken ct)
    {
        Page(page);if(q?.Length>100)throw new AppError(400,"Arama çok uzun.");await using var db=await database.Open(ct);var space=await Space(db,id,viewer,ct);
        var rows=await Database.Query(db,"SELECT c.variant_id,v.catalog->>'title' AS title,v.catalog->>'release_year' AS year,v.catalog->>'series_name' AS series,v.catalog->>'body_color' AS color,v.catalog->>'wheel_types' AS wheels,(SELECT p.id FROM hotcollect.photos p JOIN hotcollect.users pu ON pu.id=p.user_id WHERE p.variant_id=c.variant_id AND p.status='Approved' AND p.consent AND pu.account_status='Active' LIMIT 1) AS photo_id FROM hotcollect.garage_space_items si JOIN hotcollect.collection_items c ON c.id=si.item_id JOIN hotcollect.catalog_effective v USING(variant_id) WHERE si.space_id=@id AND c.user_id=@u AND (@q='' OR concat_ws(' ',v.catalog->>'title',v.catalog->>'sku') ILIKE '%'||@q||'%') ORDER BY v.catalog->>'title',c.variant_id LIMIT 25 OFFSET @offset",ct,("id",id),("u",space["user_id"]),("q",Database.Like(q)),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    // Whole collection on the profile: catalog facts only (no price, note, date or copy), and only when the owner opted in.
    public async Task<object> Collection(Guid profile,string? viewer,string? q,int page,CancellationToken ct)
    {
        Page(page);if(q?.Length>100)throw new AppError(400,"Arama çok uzun.");await using var db=await database.Open(ct);var user=await GarageService.Resolve(db,profile,viewer,ct,true);
        if((await Database.Query(db,"SELECT 1 FROM hotcollect.garages WHERE user_id=@u AND show_collection",ct,("u",user))).Count==0)throw new AppError(404,"Koleksiyon profilde gösterilmiyor.");
        var rows=await Database.Query(db,"SELECT c.variant_id,v.catalog->>'title' AS title,v.catalog->>'release_year' AS year,v.catalog->>'series_name' AS series,v.catalog->>'body_color' AS color,v.catalog->>'wheel_types' AS wheels,(SELECT p.id FROM hotcollect.photos p JOIN hotcollect.users pu ON pu.id=p.user_id WHERE p.variant_id=c.variant_id AND p.status='Approved' AND p.consent AND pu.account_status='Active' LIMIT 1) AS photo_id FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE c.user_id=@u AND (@q='' OR concat_ws(' ',v.catalog->>'title',v.catalog->>'sku') ILIKE '%'||@q||'%') ORDER BY v.catalog->>'title',c.variant_id LIMIT 25 OFFSET @offset",ct,("u",user),("q",Database.Like(q)),("offset",(page-1)*24));
        return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    public async Task<object> Lists(Guid profile,string? viewer,int page,CancellationToken ct,Guid? space=null)
    {
        Page(page);await using var db=await database.Open(ct);var user=await GarageService.Resolve(db,profile,viewer,ct,true);
        if(space is not null)await Space(db,space.Value,viewer,ct);
        else if(user!=viewer&&(await Database.Query(db,"SELECT 1 FROM hotcollect.garages WHERE user_id=@u AND show_lists",ct,("u",user))).Count==0)return new{items=Array.Empty<object>(),hasMore=false,page};
        var rows=await Database.Query(db,"SELECT l.id,l.name,l.description,p.space_id,(SELECT count(*) FROM hotcollect.list_items li WHERE li.list_id=l.id) AS vehicles FROM hotcollect.lists l JOIN hotcollect.public_lists p ON p.list_id=l.id WHERE l.user_id=@u AND p.public AND (@s=@empty OR p.space_id=@s) AND (p.space_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garage_spaces s WHERE s.id=p.space_id AND (s.public OR s.user_id=@viewer))) ORDER BY l.name,l.id LIMIT 25 OFFSET @offset",ct,("u",user),("viewer",viewer??""),("s",space??Guid.Empty),("empty",Guid.Empty),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    public async Task LinkList(string user,Guid id,Guid? space,CancellationToken ct)
    {
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);if(space is not null)await Space(db,space.Value,user,ct,true);
        var n=await Database.Execute(db,"INSERT INTO hotcollect.public_lists(list_id,public,space_id) SELECT id,false,@s FROM hotcollect.lists WHERE id=@id AND user_id=@u ON CONFLICT(list_id) DO UPDATE SET space_id=@s",ct,("id",id),("u",user),("s",space));if(n==0)throw new AppError(404,"Liste bulunamadı.");await tx.CommitAsync(ct);
    }
    public async Task<object> Discover(string kind,string? q,int page,CancellationToken ct)
    {
        Page(page);if(kind is not("spaces" or "lists")||q?.Length>100)throw new AppError(400,"Geçersiz keşif araması.");
        await using var db=await database.Open(ct);
        var source=kind=="spaces"?"hotcollect.garage_spaces x":"hotcollect.lists x JOIN hotcollect.public_lists pl ON pl.list_id=x.id";
        var visible=kind=="spaces"?"x.public":"pl.public AND (pl.space_id IS NULL OR EXISTS(SELECT 1 FROM hotcollect.garage_spaces sp WHERE sp.id=pl.space_id AND sp.public))";
        var count=kind=="spaces"?"SELECT count(*) FROM hotcollect.garage_space_items si JOIN hotcollect.collection_items ci ON ci.id=si.item_id WHERE si.space_id=x.id AND ci.user_id=x.user_id":"SELECT count(*) FROM hotcollect.list_items li WHERE li.list_id=x.id";
        var rows=await Database.Query(db,$"SELECT x.id,x.name,x.description,u.public_id,g.username,g.display_name,({count}) AS vehicles FROM {source} JOIN hotcollect.users u ON u.id=x.user_id JOIN hotcollect.garages g ON g.user_id=u.id WHERE {visible} AND g.public AND u.account_status='Active' AND (@q='' OR concat_ws(' ',x.name,x.description,g.username,g.display_name) ILIKE '%'||@q||'%') ORDER BY x.name,x.id LIMIT 25 OFFSET @offset",ct,("q",Database.Like(q?.Trim().TrimStart('@'))),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
    public async Task<object> Connections(Guid profile,string? viewer,bool followers,int page,CancellationToken ct)
    {
        Page(page);await using var db=await database.Open(ct);var owner=await GarageService.Resolve(db,profile,viewer,ct,true);
        var rows=await Database.Query(db,$"SELECT u.public_id,g.username,g.display_name,u.picture_url AS picture,g.bio FROM hotcollect.garage_follows f JOIN hotcollect.users u ON u.id=f.{(followers?"actor":"target")} JOIN hotcollect.garages g ON g.user_id=u.id WHERE f.{(followers?"target":"actor")}=@u AND f.active AND g.public AND u.account_status='Active' AND NOT EXISTS(SELECT 1 FROM hotcollect.community_blocks b WHERE (b.actor=@viewer AND b.target=u.id) OR (b.target=@viewer AND b.actor=u.id)) ORDER BY f.first_at DESC,u.public_id LIMIT 25 OFFSET @offset",ct,("u",owner),("viewer",viewer??""),("offset",(page-1)*24));return new{items=rows.Take(24),hasMore=rows.Count>24,page};
    }
}
