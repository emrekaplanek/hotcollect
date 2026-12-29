using System.Security.Cryptography;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;
namespace HotCollect.Application;

public record MissingVehicleInput(ScanImage[]? Images, string? Packaging = null, string? Sku = null, string? ModelName = null, string? Note = null, bool ReviewConsent = false, bool ShareConsent = false, string? Client = null, string? AppVersion = null);
public record MissingPhotoInput(ScanImage? Image);
public record MissingReviewInput(string? Decision, string? Reason = null, Guid? VariantId = null, Dictionary<string, JsonElement>? Catalog = null, string? SourceUrl = null, Guid[]? Photos = null, bool Confirmed = false, bool PhotosConfirmed = false);

/// <summary>
/// Vehicles members could not find in the catalog. An administrator checks each report, may ask Gemini for a proposal,
/// may add photos and decides. Gemini is called from <see cref="Evaluate"/> only.
/// </summary>
public sealed class MissingVehicleService(Database database, IVehicleResearcher researcher, IConfiguration config)
{
    const int HourlyLimit = 5, OpenLimit = 10, MemberPhotos = 3, MaxPhotos = 8;
    static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    static string Text(string? value, int max, string error)
    {
        var text = value?.Trim() ?? "";
        return text.Length <= max && !text.Any(c => char.IsControl(c) && c is not ('\n' or '\r' or '\t')) ? text : throw new AppError(400, error);
    }

    public async Task<object> Submit(string user, MissingVehicleInput input, CancellationToken ct)
    {
        if (input.Images is not { Length: >= 1 and <= MemberPhotos }) throw new AppError(400, "Aracın 1 ile 3 arasında fotoğrafını ekle.");
        if (!input.ReviewConsent || !input.ShareConsent) throw new AppError(400, "Bildirimi göndermek için iki izni de işaretle.");
        var packaging = input.Packaging ?? "Unknown";
        if (packaging is not ("Carded" or "Loose" or "Unknown")) throw new AppError(400, "Geçersiz araç türü.");
        var client = input.Client ?? "web";
        if (client is not ("web" or "ios" or "android")) throw new AppError(400, "Geçersiz uygulama bilgisi.");
        var version = Text(input.AppVersion, 40, "Geçersiz sürüm bilgisi.");
        var sku = Text(input.Sku, 40, "Ürün kodu en fazla 40 karakter olabilir.").ToUpperInvariant();
        var model = Text(input.ModelName, 160, "Model adı en fazla 160 karakter olabilir.");
        if (sku.Length + model.Length == 0) throw new AppError(400, "Araç adını veya ürün kodunu yaz.");
        var note = Text(input.Note, 1000, "Not en fazla 1000 karakter olabilir.");
        await using var db = await database.Open(ct);
        // Checked again under the lock below; here it spares decoding images for nothing.
        await Limits(db, user, ct);
        var photos = new List<byte[]>();
        foreach (var image in input.Images) photos.Add(await ImageProcessor.Clean(image, ct));
        await using var tx = await db.BeginTransactionAsync(ct);
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "missing-vehicle:" + user));
        await Limits(db, user, ct);
        var id = Guid.NewGuid();
        await Database.Execute(db, "INSERT INTO hotcollect.missing_vehicles(id,user_id,packaging,sku,model_name,note,share_consent,client,app_version) VALUES(@id,@u,@p,@s,@m,@n,@share,@c,@v)", ct,
            ("id", id), ("u", user), ("p", packaging), ("s", sku), ("m", model), ("n", note), ("share", input.ShareConsent), ("c", client), ("v", version));
        foreach (var bytes in photos) await Store(db, id, user, true, bytes, ct);
        await tx.CommitAsync(ct);
        return new { id, status = "Open" };
    }
    static async Task Limits(NpgsqlConnection db, string user, CancellationToken ct)
    {
        var row = (await Database.Query(db, "SELECT count(*) FILTER (WHERE created_at>now()-interval '1 hour') AS recent,count(*) FILTER (WHERE status='Open') AS open FROM hotcollect.missing_vehicles WHERE user_id=@u", ct, ("u", user)))[0];
        if ((long)row["recent"]! >= HourlyLimit) throw new AppError(429, "Kısa sürede çok sayıda araç bildirdin. Biraz sonra tekrar dene.");
        if ((long)row["open"]! >= OpenLimit) throw new AppError(409, "İnceleme bekleyen 10 bildirimin var. Biri sonuçlanınca yenisini gönderebilirsin.");
    }
    static async Task<Guid> Store(NpgsqlConnection db, Guid report, string user, bool member, byte[] bytes, CancellationToken ct)
    {
        var id = Guid.NewGuid();
        await Database.Execute(db, "INSERT INTO hotcollect.missing_vehicle_photos(id,report_id,added_by,from_member,bytes) VALUES(@id,@r,@u,@m,@b)", ct, ("id", id), ("r", report), ("u", user), ("m", member), ("b", bytes));
        return id;
    }

    const string Columns = "r.id,r.packaging,r.sku,r.model_name,r.note,r.share_consent,r.client,r.app_version,r.status,r.created_at,r.reviewed_at,r.reason,r.variant_id,r.suggestion IS NOT NULL AS evaluated,u.display_name AS reporter_name,a.display_name AS reviewer_name";
    const string Joins = "FROM hotcollect.missing_vehicles r JOIN hotcollect.users u ON u.id=r.user_id LEFT JOIN hotcollect.users a ON a.id=r.reviewed_by";
    public async Task<object> List(string? status, int? page, CancellationToken ct)
    {
        const int size = 20; var current = Math.Clamp(page ?? 1, 1, 100000); status ??= "Open";
        if (status is not ("Open" or "Closed")) throw new AppError(400, "Geçersiz durum.");
        var open = status == "Open";
        await using var db = await database.Open(ct);
        // Oldest waiting report first; the latest decision first once closed.
        var items = await Database.Query(db, $"SELECT {Columns},(SELECT p.id FROM hotcollect.missing_vehicle_photos p WHERE p.report_id=r.id ORDER BY p.created_at,p.id LIMIT 1) AS photo_id {Joins} WHERE (r.status='Open')=@open ORDER BY {(open ? "r.created_at,r.id" : "r.reviewed_at DESC,r.id")} LIMIT @size OFFSET @offset", ct,
            ("open", open), ("size", size), ("offset", (current - 1) * size));
        var total = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.missing_vehicles WHERE (status='Open')=@open", ct, ("open", open));
        return new { items, total = total[0]["total"], page = current, pageSize = size };
    }
    public async Task<object> Detail(Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var row = (await Database.Query(db, $"SELECT {Columns},r.suggestion {Joins} WHERE r.id=@id", ct, ("id", id))).SingleOrDefault() ?? throw new AppError(404, "Bildirim bulunamadı.");
        row["photos"] = await Database.Query(db, "SELECT id,from_member FROM hotcollect.missing_vehicle_photos WHERE report_id=@id ORDER BY created_at,id", ct, ("id", id));
        return row;
    }
    public async Task<byte[]> Photo(Guid id, Guid photo, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT bytes FROM hotcollect.missing_vehicle_photos WHERE id=@p AND report_id=@id", ct, ("p", photo), ("id", id));
        return rows.Count == 0 ? throw new AppError(404, "Fotoğraf bulunamadı.") : (byte[])rows[0]["bytes"]!;
    }
    public async Task<object> AddPhoto(string admin, Guid id, MissingPhotoInput input, CancellationToken ct)
    {
        var bytes = await ImageProcessor.Clean(input.Image!, ct);
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await Lock(db, id, ct);
        if ((long)(await Database.Query(db, "SELECT count(*) AS n FROM hotcollect.missing_vehicle_photos WHERE report_id=@id", ct, ("id", id)))[0]["n"]! >= MaxPhotos) throw new AppError(409, "Bir bildirimde en fazla 8 fotoğraf olabilir.");
        var photo = await Store(db, id, admin, false, bytes, ct);
        await tx.CommitAsync(ct);
        return new { id = photo };
    }
    public async Task RemovePhoto(Guid id, Guid photo, CancellationToken ct)
    {
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        await Lock(db, id, ct);
        // What the member sent stays until the decision; it is the evidence of the report.
        if (await Database.Execute(db, "DELETE FROM hotcollect.missing_vehicle_photos WHERE id=@p AND report_id=@id AND NOT from_member", ct, ("p", photo), ("id", id)) == 0) throw new AppError(404, "Yalnız yönetimin eklediği fotoğraflar silinebilir.");
        await tx.CommitAsync(ct);
    }
    static async Task<Dictionary<string, object?>> Lock(NpgsqlConnection db, Guid id, CancellationToken ct) =>
        (await Database.Query(db, "SELECT user_id,packaging,sku,model_name,share_consent,evaluating_at>now()-interval '3 minutes' AS evaluating FROM hotcollect.missing_vehicles WHERE id=@id AND status='Open' FOR UPDATE", ct, ("id", id))).SingleOrDefault()
        ?? throw new AppError(409, "Bildirim bulunamadı ya da zaten sonuçlandı.");

    /// <summary>Asks Gemini once. Reached only by the administrator's own button.</summary>
    public async Task<object> Evaluate(string admin, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        Dictionary<string, object?> report; ScanImage[] images; DateTime started;
        await using (var tx = await db.BeginTransactionAsync(ct))
        {
            report = await Lock(db, id, ct);
            if (report["evaluating"] is true) throw new AppError(409, "Bu bildirim şu anda değerlendiriliyor. Biraz sonra yenile.");
            await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended('missing-vehicle-evaluations',0))", ct);
            var today = (long)(await Database.Query(db, "SELECT count(*) AS n FROM hotcollect.missing_vehicle_evaluations WHERE created_at>now()-interval '1 day'", ct))[0]["n"]!;
            if (today >= config.GetValue("Gemini:DailyAdminLimit", 50)) throw new AppError(429, "Günlük Gemini değerlendirme sınırına ulaşıldı. Yarın tekrar dene.");
            images = (await Database.Query(db, "SELECT bytes FROM hotcollect.missing_vehicle_photos WHERE report_id=@id ORDER BY created_at,id", ct, ("id", id))).Select(p => new ScanImage("image/jpeg", Convert.ToBase64String((byte[])p["bytes"]!))).ToArray();
            if (images.Length == 0) throw new AppError(409, "Değerlendirilecek fotoğraf yok.");
            await Database.Execute(db, "INSERT INTO hotcollect.missing_vehicle_evaluations(id,report_id,admin_id) VALUES(@key,@id,@a)", ct, ("key", Guid.NewGuid()), ("id", id), ("a", admin));
            started = (DateTime)(await Database.Query(db, "UPDATE hotcollect.missing_vehicles SET evaluating_at=now() WHERE id=@id RETURNING evaluating_at", ct, ("id", id)))[0]["evaluating_at"]!;
            await tx.CommitAsync(ct);
        }
        try
        {
            var known = new Dictionary<string, string[]>();
            foreach (var field in new[] { "segment", "assortment", "rarity", "scale", "base_material", "country_of_origin", "wheel_types" })
                known[field] = (await Database.Query(db, $"SELECT DISTINCT catalog->>'{field}' AS value FROM hotcollect.catalog_effective WHERE catalog->>'{field}'<>'' ORDER BY 1 LIMIT 300", ct)).Select(r => (string)r["value"]!).ToArray();
            var suggestion = await researcher.Research(images, (string)report["packaging"]!, (string)report["sku"]!, (string)report["model_name"]!, known, ct);
            var saved = await Database.Execute(db, "UPDATE hotcollect.missing_vehicles SET suggestion=@s::jsonb,evaluating_at=NULL WHERE id=@id AND status='Open' AND evaluating_at=@t", ct, ("s", JsonSerializer.Serialize(suggestion, Web)), ("id", id), ("t", started));
            return saved == 0 ? throw new AppError(409, "Bildirim bu sırada sonuçlandı.") : suggestion;
        }
        catch
        {
            await Database.Execute(db, "UPDATE hotcollect.missing_vehicles SET evaluating_at=NULL WHERE id=@id AND evaluating_at=@t", CancellationToken.None, ("id", id), ("t", started));
            throw;
        }
    }

    public async Task<object> Review(string admin, Guid id, MissingReviewInput input, CancellationToken ct)
    {
        if (input.Decision is not ("Approved" or "Matched" or "Rejected")) throw new AppError(400, "Geçerli bir karar gereklidir.");
        var reason = Text(input.Reason, 1000, "Açıklama en fazla 1000 karakter olabilir.");
        if (input.Decision == "Rejected" && reason.Length == 0) throw new AppError(400, "Reddetme gerekçesi gereklidir.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var report = await Lock(db, id, ct); var member = (string)report["user_id"]!;
        Guid? variant = null; var published = 0; var points = 0;
        if (input.Decision == "Matched")
        {
            if (input.VariantId is null || (await Database.Query(db, "SELECT variant_id FROM hotcollect.catalog_effective WHERE variant_id=@v", ct, ("v", input.VariantId))).Count == 0) throw new AppError(404, "Katalogdaki aracı seç.");
            variant = input.VariantId;
        }
        if (input.Decision == "Approved")
        {
            variant = await Create(db, admin, id, input, ct);
            (published, points) = await Publish(db, admin, id, variant.Value, member, report["share_consent"] is true, input, ct);
        }
        await Database.Execute(db, "UPDATE hotcollect.missing_vehicles SET status=@s,variant_id=@v,reviewed_by=@a,reviewed_at=now(),reason=@r,evaluating_at=NULL WHERE id=@id", ct, ("s", input.Decision), ("v", variant), ("a", admin), ("r", reason), ("id", id));
        await Database.Execute(db, "DELETE FROM hotcollect.missing_vehicle_photos WHERE report_id=@id", ct, ("id", id));
        // The audit entry outlives the account, so it never repeats what the member wrote.
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'missing-vehicle.review',@id,@r,'{\"status\":\"Open\"}'::jsonb,@after::jsonb)", ct,
            ("key", Guid.NewGuid()), ("a", admin), ("id", id), ("r", reason), ("after", JsonSerializer.Serialize(new { status = input.Decision, variantId = variant, photos = published, hotPointsAwarded = points })));
        var message = input.Decision switch
        {
            "Approved" => "Eksik diye bildirdiğin araç kataloğa eklendi." + (points > 0 ? " Fotoğrafın için 1 Hot Point kazandın!" : ""),
            "Matched" => "Eksik diye bildirdiğin araç katalogda bulundu.",
            _ => "Eksik araç bildirimin kataloğa eklenmedi.",
        } + (reason.Length == 0 ? "" : " Açıklama: " + reason);
        await Database.Execute(db, "INSERT INTO hotcollect.notifications(id,user_id,message,variant_id) VALUES(@key,@u,@m,@v)", ct, ("key", Guid.NewGuid()), ("u", member), ("m", message), ("v", variant));
        await tx.CommitAsync(ct);
        return new { status = input.Decision, variantId = variant };
    }
    static async Task<Guid> Create(NpgsqlConnection db, string admin, Guid report, MissingReviewInput input, CancellationToken ct)
    {
        if (!input.Confirmed) throw new AppError(400, "Araç bilgilerini kontrol ettiğini onayla.");
        var url = input.SourceUrl?.Trim() ?? "";
        if (url.Length > 0 && (url.Length > 2000 || !Uri.TryCreate(url, UriKind.Absolute, out var uri) || uri.Scheme != "https")) throw new AppError(400, "Kaynak bağlantısı https ile başlamalıdır.");
        AdminCatalogService.ValidateCatalog(input.Catalog);
        // Every field exists in the record; an unknown one is null, never an empty text.
        var catalog = AdminCatalogService.Fields.ToDictionary(f => f, f =>
        {
            if (!input.Catalog!.TryGetValue(f, out var value) || value.ValueKind == JsonValueKind.Null) return (object?)null;
            if (f == "release_year") return value.GetInt32();
            var text = value.GetString()!.Trim();
            return text.Length == 0 ? null : f == "sku" ? text.ToUpperInvariant() : text;
        });
        catalog["images"] = Array.Empty<string>();
        var json = JsonSerializer.Serialize(catalog);
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "catalog-content:" + json));
        if ((await Database.Query(db, "SELECT variant_id FROM hotcollect.catalog_effective WHERE jsonb_strip_nulls(catalog - 'images')=jsonb_strip_nulls(@c::jsonb - 'images') LIMIT 1", ct, ("c", json))).Count > 0) throw new AppError(409, "Aynı bilgilere sahip bir araç zaten katalogda. Benzer kayıtlardan onu seç ya da farkı yaz.");
        var id = Guid.NewGuid();
        await Database.Execute(db, "INSERT INTO public.catalog_variants(variant_id,source_repository,source_path,source_id,source_commit,source_url,catalog,source_tracking) VALUES(@id,'hotcollect-admin','missing-report',@s,'manual-verified',@url,@c::jsonb,'{\"origin\":\"missing-report\"}'::jsonb)", ct, ("id", id), ("s", report.ToString()), ("url", url), ("c", json));
        await Database.Execute(db, "INSERT INTO hotcollect.catalog_provenance(variant_id,created_by,verification_status,evidence) VALUES(@id,@a,'AdminApprovedReport',@e)", ct, ("id", id), ("a", admin), ("e", url.Length > 0 ? url : "Üye bildirimi ve fotoğrafı"));
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,after_value) VALUES(@key,@a,'catalog.variant.create',@id,'Eksik araç bildirimi onaylandı',@v::jsonb)", ct, ("key", Guid.NewGuid()), ("a", admin), ("id", id), ("v", json));
        return id;
    }
    static async Task<(int Published, int Points)> Publish(NpgsqlConnection db, string admin, Guid report, Guid variant, string member, bool shared, MissingReviewInput input, CancellationToken ct)
    {
        var chosen = input.Photos ?? [];
        if (chosen.Length > MaxPhotos || chosen.Distinct().Count() != chosen.Length) throw new AppError(400, "Fotoğraf seçimi geçersiz.");
        if (chosen.Length > 0 && !input.PhotosConfirmed) throw new AppError(400, "Seçtiğin fotoğrafların doğru araca ait, uygun ve kişisel bilgi içermediğini onayla.");
        var points = 0;
        for (var i = 0; i < chosen.Length; i++)
        {
            var photo = (await Database.Query(db, "SELECT added_by,from_member,bytes FROM hotcollect.missing_vehicle_photos WHERE id=@p AND report_id=@r", ct, ("p", chosen[i]), ("r", report))).SingleOrDefault() ?? throw new AppError(404, "Seçilen fotoğraf bulunamadı.");
            var fromMember = photo["from_member"] is true; var bytes = (byte[])photo["bytes"]!;
            if (fromMember && !shared) throw new AppError(409, "Üye fotoğrafının katalogda yayımlanmasına izin vermedi. Kendi fotoğrafını ekle.");
            var id = Guid.NewGuid();
            // The first one is the cover; the database allows a single 'Approved' photo per variant.
            await Database.Execute(db, "INSERT INTO hotcollect.photos(id,user_id,variant_id,bytes,consent,consent_at,status,moderation,created_at) VALUES(@id,@u,@v,@b,true,now(),@s,@m::jsonb,clock_timestamp())", ct,
                ("id", id), ("u", fromMember ? member : (string)photo["added_by"]!), ("v", variant), ("b", bytes), ("s", i == 0 ? "Approved" : "Gallery"),
                ("m", JsonSerializer.Serialize(new { variantConfirmed = true, sharingGranted = true, reviewedBy = admin, reviewedAt = DateTimeOffset.UtcNow, decision = "Approved", missingVehicle = report })));
            if (fromMember) points += await Database.Execute(db, "INSERT INTO hotcollect.photo_rewards(photo_id,user_id,variant_id,image_hash) VALUES(@id,@u,@v,@h) ON CONFLICT DO NOTHING", ct, ("id", id), ("u", member), ("v", variant), ("h", Convert.ToHexString(SHA256.HashData(bytes))));
        }
        return (chosen.Length, points);
    }
}
