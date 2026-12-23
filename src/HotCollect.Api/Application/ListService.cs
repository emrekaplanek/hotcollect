using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class ListService(Database database)
{
    public async Task<object> Read(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        return await Database.Query(db, "SELECT l.id,l.name,l.description,l.kind,count(li.variant_id) AS count FROM hotcollect.lists l LEFT JOIN hotcollect.list_items li ON li.list_id=l.id WHERE l.user_id=@u GROUP BY l.id ORDER BY l.kind NULLS LAST,l.name", ct, ("u", user));
    }
    public async Task<Guid> Save(string user, Guid? id, ListInput input, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(input.Name) || input.Name.Length > 80 || (input.Name + input.Description).Any(c => char.IsControl(c) && c is not ('\n' or '\r' or '\t')) || input.Description is null || input.Description.Length > 1000 || input.Name.Trim().Equals("Koleksiyonum", StringComparison.OrdinalIgnoreCase)) throw new AppError(400, "Liste adı veya açıklaması geçersiz.");
        await using var db = await database.Open(ct); await using var tx=await db.BeginTransactionAsync(ct); var key = id ?? Guid.NewGuid();
        if(id is not null) {
            await Database.Query(db,"SELECT id FROM hotcollect.lists WHERE id=@id AND user_id=@u FOR UPDATE",ct,("id",key),("u",user));
            if((await Database.Query(db,"SELECT 1 FROM hotcollect.public_lists WHERE list_id=@id AND public",ct,("id",key))).Count>0){if((await Database.Query(db,"SELECT 1 FROM hotcollect.users WHERE id=@u AND community_restricted",ct,("u",user))).Count>0)throw new AppError(403,"Topluluk paylaşımın kısıtlanmış. Önce listeyi profilinden kaldır.");CommunityRules.Text(input.Name,1,80);CommunityRules.Text(input.Description,0,1000);}
        }
        else
        {
            await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@u,0))",ct,("u","lists:"+user));
            if((long)(await Database.Query(db,"SELECT count(*) AS n FROM hotcollect.lists WHERE user_id=@u",ct,("u",user)))[0]["n"]!>=100)throw new AppError(400,"En fazla 100 liste oluşturabilirsin.");
        }
        var n = id is null
            ? await Database.Execute(db, "INSERT INTO hotcollect.lists(id,user_id,name,description) VALUES(@id,@u,@n,@d)", ct, ("id", key), ("u", user), ("n", input.Name.Trim()), ("d", input.Description))
            : await Database.Execute(db, "UPDATE hotcollect.lists SET name=@n,description=@d WHERE id=@id AND user_id=@u", ct, ("id", key), ("u", user), ("n", input.Name.Trim()), ("d", input.Description));
        if (n == 0) throw new AppError(404, "Liste bulunamadı."); await tx.CommitAsync(ct); return key;
    }
    public async Task Delete(string user, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        if (await Database.Execute(db, "DELETE FROM hotcollect.lists WHERE id=@id AND user_id=@u", ct, ("id", id), ("u", user)) == 0) throw new AppError(404, "Liste bulunamadı.");
    }
    public async Task<object> Items(string user, Guid id, int page, CancellationToken ct, int pageSize = 24)
    {
        if (page < 1 || page > 100000 || pageSize is < 1 or > 200) throw new AppError(400, "Geçersiz sayfa.");
        await using var db = await database.Open(ct);
        var owner = await Database.Query(db, "SELECT id,name,description,kind FROM hotcollect.lists WHERE id=@id AND user_id=@u", ct, ("id", id), ("u", user));
        if (owner.Count == 0) throw new AppError(404, "Liste bulunamadı.");
        var count = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.list_items WHERE list_id=@id", ct, ("id", id));
        var items = await Database.Query(db, "SELECT v.variant_id,v.catalog - 'images' AS catalog,EXISTS(SELECT 1 FROM hotcollect.collection_items c WHERE c.user_id=@u AND c.variant_id=v.variant_id) AS owned,(SELECT p.id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND ((p.list_id=@id AND p.user_id=@u AND p.status='Private') OR (p.status='Approved' AND p.consent)) ORDER BY (p.status='Private') DESC,p.created_at DESC LIMIT 1) AS photo_id FROM hotcollect.list_items li JOIN hotcollect.catalog_effective v USING(variant_id) WHERE li.list_id=@id ORDER BY li.created_at DESC,v.variant_id LIMIT @limit OFFSET @offset", ct, ("id", id), ("u", user), ("offset", (page - 1) * pageSize), ("limit", pageSize));
        return new { list = owner[0], items, total = count[0]["total"], page, pageSize };
    }
    public async Task ChangeItem(string user, Guid id, Guid variant, bool remove, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var owner = await Database.Query(db, "SELECT id FROM hotcollect.lists WHERE id=@id AND user_id=@u FOR UPDATE", ct, ("id", id), ("u", user));
        if (owner.Count == 0) throw new AppError(404, "Liste bulunamadı.");
        await Database.Execute(db, remove ? "DELETE FROM hotcollect.list_items WHERE list_id=@id AND variant_id=@v" : "INSERT INTO hotcollect.list_items(list_id,variant_id) VALUES(@id,@v) ON CONFLICT DO NOTHING", ct, ("id", id), ("v", variant));
        await tx.CommitAsync(ct);
    }
    public async Task AddMany(string user, Guid list, BulkListInput input, CancellationToken ct)
    {
        if (input.VariantIds is null || input.VariantIds.Length is < 1 or > 200 || input.VariantIds.Any(id => id == Guid.Empty) || input.VariantIds.Distinct().Count() != input.VariantIds.Length)
            throw new AppError(400, "1–200 farklı çeşit seç.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        if ((await Database.Query(db, "SELECT id FROM hotcollect.lists WHERE id=@id AND user_id=@u FOR UPDATE", ct, ("id", list), ("u", user))).Count == 0)
            throw new AppError(404, "Liste bulunamadı.");
        // This action only accepts the user's collection; it never moves or deletes copies.
        foreach (var variant in input.VariantIds.OrderBy(id => id))
        {
            if ((await Database.Query(db, "SELECT id FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=@v FOR UPDATE", ct, ("u", user), ("v", variant))).Count == 0)
                throw new AppError(404, "Seçilen araç koleksiyonunda bulunamadı.");
            await Database.Execute(db, "INSERT INTO hotcollect.list_items(list_id,variant_id) VALUES(@l,@v) ON CONFLICT DO NOTHING", ct, ("l", list), ("v", variant));
        }
        await tx.CommitAsync(ct);
    }
    // Moves one vehicle between two of the user's lists atomically, with its private
    // list photos. Lists are locked in a fixed order to avoid deadlocks.
    public async Task MoveItem(string user, Guid source, Guid variant, Guid target, CancellationToken ct)
    {
        if (source == target) throw new AppError(400, "Hedef liste aynı liste olamaz.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var owned = await Database.Query(db, "SELECT id FROM hotcollect.lists WHERE id IN (@s,@t) AND user_id=@u ORDER BY id FOR UPDATE", ct, ("s", source), ("t", target), ("u", user));
        if (owned.Count != 2) throw new AppError(404, "Liste bulunamadı.");
        if (await Database.Execute(db, "DELETE FROM hotcollect.list_items WHERE list_id=@s AND variant_id=@v", ct, ("s", source), ("v", variant)) == 0)
            throw new AppError(404, "Araç bu listede bulunamadı.");
        await Database.Execute(db, "INSERT INTO hotcollect.list_items(list_id,variant_id) VALUES(@t,@v) ON CONFLICT DO NOTHING", ct, ("t", target), ("v", variant));
        await Database.Execute(db, "UPDATE hotcollect.photos SET list_id=@t WHERE list_id=@s AND variant_id=@v AND user_id=@u AND status='Private'", ct, ("t", target), ("s", source), ("v", variant), ("u", user));
        await tx.CommitAsync(ct);
    }
}
