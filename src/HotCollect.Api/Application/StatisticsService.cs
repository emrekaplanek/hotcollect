using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class StatisticsService(Database database)
{
    public async Task<object> Read(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(System.Data.IsolationLevel.RepeatableRead, ct);
        const string join = " FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id JOIN hotcollect.catalog_effective v USING(variant_id) WHERE c.user_id=@u ";
        var args = new (string, object?)[] { ("u", user) };
        var totals = (await Database.Query(db, "SELECT count(*) AS physical_count,count(DISTINCT c.variant_id) AS variant_count,count(DISTINCT v.catalog->>'title') AS model_count,count(*) FILTER(WHERE v.catalog->>'rarity'='Treasure Hunt') AS treasure_hunt,count(*) FILTER(WHERE v.catalog->>'rarity'='Super Treasure Hunt') AS super_treasure_hunt,count(*) FILTER(WHERE i.packaging='Carded') AS carded,count(*) FILTER(WHERE i.packaging='Loose') AS loose,count(*) FILTER(WHERE i.purchase_price IS NULL) AS unpriced,count(*) FILTER(WHERE i.purchase_date IS NULL) AS acquisition_date_fallback" + join, ct, args))[0];
        var spending = await Database.Query(db, "SELECT i.currency,sum(i.purchase_price) AS amount,count(i.purchase_price) AS priced_count" + join + "AND i.purchase_price IS NOT NULL GROUP BY i.currency ORDER BY i.currency", ct, args);
        var charts = new Dictionary<string, object>();
        foreach (var (key, expr) in new[] { ("brand", "v.catalog->>'oem'"), ("year", "v.catalog->>'release_year'"), ("series", "v.catalog->>'series_name'"), ("packaging", "i.packaging"), ("monthly", "to_char(coalesce(i.purchase_date,i.created_at::date),'YYYY-MM')"), ("yearly", "to_char(coalesce(i.purchase_date,i.created_at::date),'YYYY')") })
            charts[key] = await Database.Query(db, $"SELECT {expr} AS label,count(*) AS count{join} GROUP BY {expr} ORDER BY label NULLS LAST", ct, args);
        var series = await Database.Query(db, "SELECT v.catalog->>'series_name' AS name,v.catalog->>'release_year' AS year,v.catalog->>'segment' AS segment,count(*) AS total,count(c.id) AS owned,coalesce(s.completeness_verified,false) AS completeness_verified FROM hotcollect.catalog_effective v LEFT JOIN hotcollect.collection_items c ON c.variant_id=v.variant_id AND c.user_id=@u LEFT JOIN hotcollect.series_scopes s ON s.name=v.catalog->>'series_name' AND s.release_year::text=v.catalog->>'release_year' AND s.segment=v.catalog->>'segment' WHERE v.catalog->>'series_name' IS NOT NULL GROUP BY v.catalog->>'series_name',v.catalog->>'release_year',v.catalog->>'segment',s.completeness_verified HAVING count(c.id)>0 ORDER BY count(c.id) DESC", ct, args);
        totals["completed_series"] = series.Count(s => (bool)s["completeness_verified"]! && (long)s["owned"]! == (long)s["total"]!);
        await tx.CommitAsync(ct);
        return new { totals, spending, charts, series, dateBasis = "Satın alma tarihi; bilinmiyorsa kopyanın koleksiyona eklenme tarihi. Marka/model sayımları kaynak etiketlerine dayanır; doğrulanmış model kimliği değildir." };
    }
}
