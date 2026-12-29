using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;
namespace HotCollect.Application;

public sealed class CollectionService(Database database)
{
    public async Task<object> Series(string user,int page,CancellationToken ct)
    {
        if(page<1||page>100000)throw new AppError(400,"Geçersiz sayfa.");
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"WITH scopes AS (SELECT DISTINCT v.catalog->>'series_name' AS name,v.catalog->>'release_year' AS year,v.catalog->>'segment' AS segment FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE c.user_id=@u AND nullif(v.catalog->>'series_name','') IS NOT NULL) SELECT o.name,o.year,o.segment,count(*) AS total,count(c.id) AS owned,(array_agg(v.variant_id ORDER BY (c.id IS NOT NULL) DESC,v.variant_id))[1] AS preview_id,coalesce(s.completeness_verified,false) AS verified,CASE WHEN s.completeness_verified THEN round(100.0*count(c.id)/count(*),1) END AS progress FROM scopes o JOIN hotcollect.catalog_effective v ON v.catalog->>'series_name'=o.name AND v.catalog->>'release_year' IS NOT DISTINCT FROM o.year AND v.catalog->>'segment' IS NOT DISTINCT FROM o.segment LEFT JOIN hotcollect.collection_items c ON c.variant_id=v.variant_id AND c.user_id=@u LEFT JOIN hotcollect.series_scopes s ON s.name=o.name AND s.release_year::text=o.year AND s.segment=o.segment GROUP BY o.name,o.year,o.segment,s.completeness_verified ORDER BY count(c.id) DESC,o.name,o.year NULLS LAST,o.segment NULLS LAST LIMIT 7 OFFSET @offset",ct,("u",user),("offset",(page-1)*6));
        return new{items=rows.Take(6),hasMore=rows.Count>6,page};
    }
    public async Task<object> SeriesVehicles(string user,string name,string? year,string? segment,int page,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(name)||name.Length>160||year?.Length>16||segment?.Length>160||page<1||page>100000)throw new AppError(400,"Geçersiz seri sorgusu.");
        await using var db=await database.Open(ct);
        const string source="FROM hotcollect.catalog_effective v LEFT JOIN hotcollect.collection_items c ON c.variant_id=v.variant_id AND c.user_id=@u WHERE v.catalog->>'series_name'=@name AND v.catalog->>'release_year' IS NOT DISTINCT FROM @year::text AND v.catalog->>'segment' IS NOT DISTINCT FROM @segment::text";
        var args=new (string,object?)[]{("u",user),("name",name),("year",year),("segment",segment),("offset",(page-1)*24)};
        var counts=(await Database.Query(db,"SELECT count(*) AS total,count(c.id) AS owned "+source,ct,args))[0];
        var scope=await Database.Query(db,"SELECT completeness_verified FROM hotcollect.series_scopes WHERE name=@name AND release_year::text IS NOT DISTINCT FROM @year::text AND segment IS NOT DISTINCT FROM @segment::text",ct,args);
        var items=await Database.Query(db,"SELECT v.variant_id,v.catalog-'images' AS catalog,c.id IS NOT NULL AS owned,(SELECT p.id FROM hotcollect.photos p WHERE p.variant_id=v.variant_id AND p.status='Approved' AND p.consent) AS photo_id "+source+" ORDER BY (c.id IS NOT NULL) DESC,v.catalog->>'title',v.variant_id LIMIT 24 OFFSET @offset",ct,args);
        return new{items,total=counts["total"],owned=counts["owned"],verified=scope.Count==1&&scope[0]["completeness_verified"] is true,page,pageSize=24};
    }
    /// <summary>Filter choices drawn only from the user's own collection.</summary>
    public async Task<object> Facets(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct); var result = new Dictionary<string, object>();
        foreach (var key in new[] { "oem", "release_year", "series_name", "body_color", "segment", "rarity" })
            result[key] = await Database.Query(db, $"SELECT DISTINCT v.catalog->>'{key}' AS value FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE c.user_id=@u AND v.catalog->>'{key}' IS NOT NULL AND v.catalog->>'{key}'<>'' ORDER BY value LIMIT 1000", ct, ("u", user));
        return result;
    }
    public async Task<object> Read(string user, CollectionQuery query, CancellationToken ct)
    {
        if (query.Page < 1 || query.Page > 100000 || query.PageSize is < 1 or > 200 || query.Q?.Length > 160 || query.Value?.Length > 160 || query.ScopeYear?.Length > 16 || query.ScopeSegment?.Length > 160 ||
            query.Rarity?.Length > 80 || new[] { query.Brand, query.Year, query.Series, query.Color, query.Type, query.Model }.Any(x => x?.Length > 160) || query.Packaging is not (null or "" or "Carded" or "Loose" or "Unknown") ||
            query.Stat is not (null or "" or "brand" or "year" or "series" or "monthly" or "yearly" or "spending" or "unpriced" or "dateFallback" or "completedSeries" or "seriesScope"))
            throw new AppError(400, "Geçersiz koleksiyon sorgusu.");
        if ((query.Stat == "monthly" && !System.Text.RegularExpressions.Regex.IsMatch(query.Value ?? "", @"\A[0-9]{4}-(0[1-9]|1[0-2])\z")) ||
            (query.Stat == "yearly" && !System.Text.RegularExpressions.Regex.IsMatch(query.Value ?? "", @"\A[0-9]{4}\z")))
            throw new AppError(400, "Geçersiz edinim dönemi.");
        var args = new List<(string, object?)> { ("u", user), ("q", Database.Like(query.Q)), ("r", query.Rarity ?? ""), ("offset", (query.Page - 1) * query.PageSize), ("limit", query.PageSize) };
        var clauses = new List<string> {
            "c.user_id=@u",
            "(@q='' OR v.catalog->>'title' ILIKE '%'||@q||'%' OR v.catalog->>'sku' ILIKE '%'||@q||'%')",
            "(@r='' OR (@r='rare' AND v.catalog->>'rarity' IN ('Treasure Hunt','Super Treasure Hunt')) OR v.catalog->>'rarity'=@r)"
        };
        // Catalog-style attribute filters; each one narrows the collection independently.
        void Attr(string key, string? value, string expression) { if (!string.IsNullOrEmpty(value)) { args.Add((key, value)); clauses.Add(expression); } }
        Attr("brand", query.Brand, "v.catalog->>'oem'=@brand"); Attr("year", query.Year, "v.catalog->>'release_year'=@year");
        Attr("series", query.Series, "v.catalog->>'series_name'=@series"); Attr("color", query.Color, "v.catalog->>'body_color'=@color");
        Attr("type", query.Type, "v.catalog->>'segment'=@type"); Attr("model", Database.Like(query.Model), "v.catalog->>'title' ILIKE '%'||@model||'%'");
        var instances = new List<string> { "i.item_id=c.id" };
        if (!string.IsNullOrEmpty(query.Packaging)) { instances.Add("i.packaging=@packaging"); args.Add(("packaging", query.Packaging)); }
        if (!string.IsNullOrEmpty(query.Stat)) args.Add(("value", query.Missing ? null : query.Value ?? ""));
        switch (query.Stat)
        {
            case "brand": clauses.Add("v.catalog->>'oem' IS NOT DISTINCT FROM @value::text"); break;
            case "year": clauses.Add("v.catalog->>'release_year' IS NOT DISTINCT FROM @value::text"); break;
            case "series": clauses.Add("v.catalog->>'series_name' IS NOT DISTINCT FROM @value::text"); break;
            case "monthly": instances.Add("to_char(coalesce(i.purchase_date,i.created_at::date),'YYYY-MM')=@value"); break;
            case "yearly": instances.Add("to_char(coalesce(i.purchase_date,i.created_at::date),'YYYY')=@value"); break;
            case "spending": instances.Add("i.purchase_price IS NOT NULL AND i.currency=@value"); break;
            case "unpriced": instances.Add("i.purchase_price IS NULL"); break;
            case "dateFallback": instances.Add("i.purchase_date IS NULL"); break;
            case "seriesScope":
                clauses.Add("v.catalog->>'series_name' IS NOT DISTINCT FROM @value::text AND v.catalog->>'release_year' IS NOT DISTINCT FROM @scopeYear::text AND v.catalog->>'segment' IS NOT DISTINCT FROM @scopeSegment::text");
                args.Add(("scopeYear", query.ScopeYear)); args.Add(("scopeSegment", query.ScopeSegment)); break;
            case "completedSeries":
                clauses.Add("""
                    EXISTS(SELECT 1 FROM hotcollect.series_scopes s WHERE s.completeness_verified
                    AND s.name=v.catalog->>'series_name' AND s.release_year::text=v.catalog->>'release_year' AND s.segment=v.catalog->>'segment'
                    AND NOT EXISTS(SELECT 1 FROM hotcollect.catalog_effective sv WHERE sv.catalog->>'series_name'=s.name
                    AND sv.catalog->>'release_year'=s.release_year::text AND sv.catalog->>'segment'=s.segment
                    AND NOT EXISTS(SELECT 1 FROM hotcollect.collection_items sc WHERE sc.user_id=@u AND sc.variant_id=sv.variant_id)))
                    """); break;
        }
        // All physical-copy filters must match the same copy, not different copies of a variant.
        var copyWhere = string.Join(" AND ", instances);
        clauses.Add($"EXISTS(SELECT 1 FROM hotcollect.instances i WHERE {copyWhere})");
        var where = string.Join(" AND ", clauses);
        await using var db = await database.Open(ct);
        var count = await Database.Query(db, $"SELECT count(*) AS total FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE {where}", ct, args.ToArray());
        var items = await Database.Query(db, $"SELECT c.id,c.variant_id,c.created_at,v.catalog - 'images' AS catalog,(SELECT count(*) FROM hotcollect.instances i WHERE i.item_id=c.id) AS quantity,(SELECT count(*) FROM hotcollect.instances i WHERE {copyWhere}) AS matching_quantity,(SELECT p.id FROM hotcollect.photos p LEFT JOIN hotcollect.instances i ON i.id=p.instance_id WHERE p.variant_id=c.variant_id AND ((p.user_id=@u AND i.item_id=c.id AND p.status='Private') OR (p.status='Approved' AND p.consent)) ORDER BY (p.status='Approved') DESC,p.created_at DESC LIMIT 1) AS photo_id FROM hotcollect.collection_items c JOIN hotcollect.catalog_effective v USING(variant_id) WHERE {where} ORDER BY c.created_at DESC,c.id LIMIT @limit OFFSET @offset", ct, args.ToArray());
        return new { items, total = count[0]["total"], page = query.Page, pageSize = query.PageSize };
    }
    public async Task<Guid> Add(string user, CollectionInput input, Guid? fromList, CancellationToken ct)
    {
        if (input.Instance is null) throw new AppError(400, "Fiziksel araç bilgilerini kontrol et.");
        input.Instance.Validate();
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        // Serialize the logical user/variant key across processes; uniqueness remains a DB invariant.
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", user + ":" + input.VariantId));
        if (fromList is not null)
        {
            var lists = await Database.Query(db, "SELECT l.id FROM hotcollect.lists l JOIN hotcollect.list_items li ON li.list_id=l.id WHERE l.id=@id AND l.user_id=@u AND l.kind='wishlist' AND li.variant_id=@v FOR UPDATE OF l,li", ct, ("id", fromList.Value), ("u", user), ("v", input.VariantId));
            if (lists.Count == 0) throw new AppError(404, "İstek listesi kaydı bulunamadı.");
        }
        var existing = await Database.Query(db, "SELECT id FROM hotcollect.collection_items WHERE user_id=@u AND variant_id=@v", ct, ("u", user), ("v", input.VariantId));
        if (existing.Count > 0 && !input.AddCopy) throw new AppError(409, "Bu çeşit koleksiyonunda. Yeni fiziksel kopya eklemeyi seç.");
        var id = existing.Count > 0 ? (Guid)existing[0]["id"]! : Guid.NewGuid();
        if (existing.Count == 0) await Database.Execute(db, "INSERT INTO hotcollect.collection_items(id,user_id,variant_id) VALUES(@id,@u,@v)", ct, ("id", id), ("u", user), ("v", input.VariantId));
        var i = input.Instance;
        await Database.Execute(db, "INSERT INTO hotcollect.instances(id,item_id,condition,packaging,purchase_price,currency,purchase_date,notes) VALUES(@id,@item,@c,@p,@price,@currency,@date,@notes)", ct, ("id", Guid.NewGuid()), ("item", id), ("c", i.Condition), ("p", i.Packaging), ("price", i.PurchasePrice), ("currency", i.Currency), ("date", i.PurchaseDate), ("notes", i.Notes));
        if (fromList is not null) await Database.Execute(db, "DELETE FROM hotcollect.list_items WHERE list_id=@id AND variant_id=@v", ct, ("id", fromList.Value), ("v", input.VariantId));
        await tx.CommitAsync(ct); return id;
    }
    public async Task<object> Instances(string user, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var owner = await Database.Query(db, "SELECT id FROM hotcollect.collection_items WHERE id=@id AND user_id=@u", ct, ("id", id), ("u", user));
        if (owner.Count == 0) throw new AppError(404, "Koleksiyon kaydı bulunamadı.");
        return await Database.Query(db, "SELECT i.*,(SELECT id FROM hotcollect.photos p WHERE p.instance_id=i.id AND p.user_id=@u AND p.status='Private' ORDER BY p.created_at DESC LIMIT 1) AS photo_id FROM hotcollect.instances i WHERE item_id=@id ORDER BY created_at,id", ct, ("id", id), ("u", user));
    }
    public async Task BulkUpdate(string user, BulkInstanceInput input, CancellationToken ct)
    {
        if (input.Instances is null || input.Instances.Length is < 1 or > 200 ||
            input.Instances.Any(i => i is null || i.Id == Guid.Empty || i.Version < 1) ||
            input.Instances.Select(i => i.Id).Distinct().Count() != input.Instances.Length ||
            (input.Condition is null && input.Packaging is null))
            throw new AppError(400, "1–200 farklı fiziksel kopya ve en az bir alan seç.");
        new InstanceInput(Condition: input.Condition ?? "Unknown", Packaging: input.Packaging ?? "Unknown").Validate();
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        // Deterministic locking avoids partial updates and protects concurrent edits.
        foreach (var item in input.Instances.OrderBy(i => i.Id))
        {
            var rows = await Database.Query(db, "SELECT i.version FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id WHERE i.id=@id AND c.user_id=@u FOR UPDATE OF i", ct, ("id", item.Id), ("u", user));
            if (rows.Count == 0) throw new AppError(404, "Fiziksel kopya bulunamadı.");
            if (Convert.ToInt32(rows[0]["version"]) != item.Version) throw new AppError(409, "Bir kopya değişti. Hiçbir değişiklik kaydedilmedi; yeniden seç.");
            await Database.Execute(db, "UPDATE hotcollect.instances SET condition=coalesce(@condition::text,condition),packaging=coalesce(@packaging::text,packaging),version=version+1 WHERE id=@id", ct, ("id", item.Id), ("condition", input.Condition), ("packaging", input.Packaging));
        }
        await tx.CommitAsync(ct);
    }
    public async Task UpdateInstance(string user, Guid id, InstanceInput i, CancellationToken ct)
    {
        i.Validate(); await using var db = await database.Open(ct);
        var n = await Database.Execute(db, "UPDATE hotcollect.instances i SET condition=@c,packaging=@p,purchase_price=@price,currency=@currency,purchase_date=@date,notes=@notes,version=version+1 FROM hotcollect.collection_items c WHERE i.id=@id AND i.item_id=c.id AND c.user_id=@u AND i.version=@version", ct, ("id", id), ("u", user), ("c", i.Condition), ("p", i.Packaging), ("price", i.PurchasePrice), ("currency", i.Currency), ("date", i.PurchaseDate), ("notes", i.Notes), ("version", i.Version));
        if (n == 0) throw new AppError(409, "Kayıt bulunamadı veya başka bir işlemle güncellendi. Yenile.");
    }
    public async Task DeleteInstance(string user, Guid id, int version, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT c.id,c.variant_id FROM hotcollect.collection_items c JOIN hotcollect.instances i ON i.item_id=c.id WHERE i.id=@id AND c.user_id=@u", ct, ("id", id), ("u", user));
        if (rows.Count == 0) throw new AppError(404, "Fiziksel kopya bulunamadı.");
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", user + ":" + rows[0]["variant_id"]));
        var n = await Database.Execute(db, "DELETE FROM hotcollect.instances WHERE id=@id AND version=@version", ct, ("id", id), ("version", version));
        if (n == 0) throw new AppError(409, "Kopya güncellendi. Yenile.");
        await Database.Execute(db, "DELETE FROM hotcollect.collection_items c WHERE c.id=@id AND NOT EXISTS(SELECT 1 FROM hotcollect.instances i WHERE i.item_id=c.id)", ct, ("id", rows[0]["id"]));
        await tx.CommitAsync(ct);
    }
    // Removes the whole collection entry (all physical copies). Shared catalog photos
    // (Pending/Approved/...) are detached first so a removal never unpublishes them;
    // private copy photos go with the copies, as with single-copy deletion.
    // With a target list, the variant moves there in the same transaction and the
    // private copy photos move to that list instead of being deleted.
    public async Task Remove(string user, Guid id, Guid? targetList, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT variant_id FROM hotcollect.collection_items WHERE id=@id AND user_id=@u", ct, ("id", id), ("u", user));
        if (rows.Count == 0) throw new AppError(404, "Koleksiyon kaydı bulunamadı.");
        var variant = (Guid)rows[0]["variant_id"]!;
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", user + ":" + variant));
        if (targetList is not null)
        {
            if ((await Database.Query(db, "SELECT id FROM hotcollect.lists WHERE id=@l AND user_id=@u FOR UPDATE", ct, ("l", targetList), ("u", user))).Count == 0)
                throw new AppError(404, "Liste bulunamadı.");
            await Database.Execute(db, "INSERT INTO hotcollect.list_items(list_id,variant_id) VALUES(@l,@v) ON CONFLICT DO NOTHING", ct, ("l", targetList), ("v", variant));
            await Database.Execute(db, "UPDATE hotcollect.photos SET instance_id=NULL,list_id=@l WHERE user_id=@u AND status='Private' AND instance_id IN (SELECT i.id FROM hotcollect.instances i WHERE i.item_id=@id)", ct, ("l", targetList), ("u", user), ("id", id));
        }
        await Database.Execute(db, "UPDATE hotcollect.photos SET instance_id=NULL WHERE status<>'Private' AND instance_id IN (SELECT i.id FROM hotcollect.instances i WHERE i.item_id=@id)", ct, ("id", id));
        if (await Database.Execute(db, "DELETE FROM hotcollect.collection_items WHERE id=@id AND user_id=@u", ct, ("id", id), ("u", user)) == 0)
            throw new AppError(409, "Kayıt değişti. Yenile.");
        await tx.CommitAsync(ct);
    }
}
