using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public record CatalogChangeInput(Dictionary<string, string?> Changes, string? Note = null);
public record CatalogChangeReviewInput(string Decision, string? Reason = null);

// Users suggest fixes to a vehicle's catalog fields; an admin approves or rejects them.
// Approved values go to hotcollect.catalog_corrections and show through hotcollect.catalog_effective;
// HotMigrator's public.catalog_variants rows are never modified.
public sealed class CatalogChangeService(Database database)
{
    public static readonly string[] Fields =
    [
        "title", "sku", "release_year", "oem", "segment", "assortment", "series_name", "series_index",
        "mainline_index", "rarity", "body_color", "wheel_types", "interior_colors", "base_color",
        "scale", "base_material", "country_of_origin", "casting_number",
    ];

    static JsonNode? Parse(string field, string value)
    {
        if (field == "release_year")
            return int.TryParse(value, out var year) && year is >= 1960 and <= 2100 ? JsonValue.Create(year) : throw new AppError(400, "Çıkış yılı 1960 ile 2100 arasında bir yıl olmalı.");
        if (value.Length > (field == "title" ? 160 : 120)) throw new AppError(400, "Önerilen değer çok uzun.");
        return JsonValue.Create(value);
    }

    public async Task<object> Submit(string user, Guid variantId, CatalogChangeInput input, CancellationToken ct)
    {
        if (input.Changes is null || input.Changes.Count is 0 or > 40) throw new AppError(400, "Değiştirmek istediğin en az bir alanı doldur.");
        var note = input.Note?.Trim() ?? "";
        if (note.Length > 1000) throw new AppError(400, "Açıklama en fazla 1000 karakter olabilir.");
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT catalog FROM hotcollect.catalog_effective WHERE variant_id=@v", ct, ("v", variantId));
        if (rows.Count == 0) throw new AppError(404, "Çeşit bulunamadı.");
        var current = JsonNode.Parse(((JsonElement)rows[0]["catalog"]!).GetRawText())!.AsObject();
        var changes = new JsonObject();
        foreach (var (field, raw) in input.Changes)
        {
            if (!Fields.Contains(field)) throw new AppError(400, "Bu alan değiştirilemez: " + field);
            var value = raw?.Trim();
            if (string.IsNullOrEmpty(value)) continue;
            var proposed = Parse(field, value);
            var before = current[field];
            if (before is not null && before.ToJsonString() == proposed!.ToJsonString()) continue;
            changes[field] = new JsonObject { ["from"] = before?.DeepClone(), ["to"] = proposed };
        }
        if (changes.Count == 0) throw new AppError(400, "Mevcut bilgilerden farklı bir değer girmedin.");
        var id = Guid.NewGuid();
        try
        {
            await Database.Execute(db, "INSERT INTO hotcollect.catalog_change_requests(id,user_id,variant_id,changes,note) VALUES(@id,@u,@v,@c::jsonb,@n)", ct,
                ("id", id), ("u", user), ("v", variantId), ("c", changes.ToJsonString()), ("n", note));
        }
        catch (Npgsql.PostgresException e) when (e.SqlState == "23505")
        {
            throw new AppError(409, "Bu araç için incelemede olan bir düzeltme talebin zaten var.");
        }
        return new { id, status = "Pending", fields = changes.Count };
    }

    public async Task<object> Pending(int? page, CancellationToken ct)
    {
        const int size = 12; var current = Math.Clamp(page ?? 1, 1, 100000);
        await using var db = await database.Open(ct);
        var items = await Database.Query(db, "SELECT r.id,r.variant_id,r.changes,r.note,r.created_at,u.display_name AS requester_name,v.catalog->>'title' AS title FROM hotcollect.catalog_change_requests r JOIN hotcollect.catalog_effective v USING(variant_id) LEFT JOIN hotcollect.users u ON u.id=r.user_id WHERE r.status='Pending' ORDER BY r.created_at,r.id LIMIT @size OFFSET @offset", ct,
            ("size", size), ("offset", (current - 1) * size));
        var total = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.catalog_change_requests WHERE status='Pending'", ct);
        return new { items, total = total[0]["total"], page = current, pageSize = size };
    }

    public async Task<object> Review(string admin, Guid id, CatalogChangeReviewInput input, CancellationToken ct)
    {
        if (input.Decision is not ("Approved" or "Rejected")) throw new AppError(400, "Geçersiz karar.");
        var reason = input.Reason?.Trim();
        if (input.Decision == "Rejected" && string.IsNullOrEmpty(reason)) throw new AppError(400, "Reddetme gerekçesi gerekli.");
        if (reason?.Length > 1000) throw new AppError(400, "Gerekçe en fazla 1000 karakter olabilir.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT user_id,variant_id,changes FROM hotcollect.catalog_change_requests WHERE id=@id AND status='Pending' FOR UPDATE", ct, ("id", id));
        if (rows.Count == 0) throw new AppError(409, "Talep bulunamadı ya da zaten incelendi.");
        var owner = (string)rows[0]["user_id"]!; var variant = (Guid)rows[0]["variant_id"]!;
        var changes = JsonNode.Parse(((JsonElement)rows[0]["changes"]!).GetRawText())!.AsObject();
        if (input.Decision == "Approved")
        {
            var patch = new JsonObject();
            foreach (var (field, change) in changes) patch[field] = change?["to"]?.DeepClone();
            await Database.Execute(db, "INSERT INTO hotcollect.catalog_corrections(variant_id,patch,updated_by) VALUES(@v,@p::jsonb,@a) ON CONFLICT(variant_id) DO UPDATE SET patch=hotcollect.catalog_corrections.patch || EXCLUDED.patch,updated_by=EXCLUDED.updated_by,updated_at=now()", ct,
                ("v", variant), ("p", patch.ToJsonString()), ("a", admin));
        }
        await Database.Execute(db, "UPDATE hotcollect.catalog_change_requests SET status=@s,reviewed_by=@a,reviewed_at=now(),review_reason=@r WHERE id=@id", ct, ("s", input.Decision), ("a", admin), ("r", reason), ("id", id));
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'catalog.change.review',@id,@r,@before::jsonb,@after::jsonb)", ct,
            ("key", Guid.NewGuid()), ("a", admin), ("id", id), ("r", string.IsNullOrEmpty(reason) ? "Önerilen değerler onaylandı." : reason), ("before", changes.ToJsonString()), ("after", JsonSerializer.Serialize(new { status = input.Decision, variantId = variant })));
        var message = input.Decision == "Approved" ? "Araç bilgisi düzeltme önerin onaylandı ve katalogda güncellendi." : "Araç bilgisi düzeltme önerin reddedildi: " + reason;
        await Database.Execute(db, "INSERT INTO hotcollect.notifications(id,user_id,message,variant_id) VALUES(@id,@u,@m,@v)", ct, ("id", Guid.NewGuid()), ("u", owner), ("m", message), ("v", variant));
        await tx.CommitAsync(ct);
        return new { status = input.Decision };
    }
}
