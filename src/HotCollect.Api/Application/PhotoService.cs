using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;
namespace HotCollect.Application;

/// <summary>Limits the photo space one account can fill: private photos, contributions in review and community photos.</summary>
public sealed class PhotoStorage(Database database, IConfiguration config)
{
    // Published catalogue photos serve everyone, so they do not count against the contributor.
    const string Used = "SELECT coalesce((SELECT sum(octet_length(bytes)) FROM hotcollect.photos WHERE user_id=@u AND status IN ('Private','Processing','Pending')),0)+coalesce((SELECT sum(octet_length(m.bytes)) FROM hotcollect.content_media m JOIN hotcollect.community_content c ON c.id=m.content_id WHERE c.author=@u AND m.content_id<>@replaced),0) AS used";
    long Limit => config.GetValue("Photos:UserQuotaMb", 200) * 1024L * 1024;
    static async Task<long> Sum(NpgsqlConnection db, string user, Guid replaced, CancellationToken ct) =>
        (long)(await Database.Query(db, Used, ct, ("u", user), ("replaced", replaced)))[0]["used"]!;
    public async Task<object> Read(string user, CancellationToken ct)
    {
        await using var db = await database.Open(ct); return new { used = await Sum(db, user, Guid.Empty, ct), limit = Limit };
    }
    /// <summary>Call inside the transaction that stores the bytes; the lock makes parallel uploads count each other.</summary>
    public async Task Ensure(NpgsqlConnection db, string user, long adding, CancellationToken ct, Guid replaced = default)
    {
        await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "photo-storage:" + user));
        if (await Sum(db, user, replaced, ct) + adding > Limit)
            throw new AppError(409, $"Fotoğraf alanın doldu ({Limit / 1024 / 1024} MB). Yeni fotoğraf için Ayarlarım ekranından eski fotoğraflarını veya fotoğraflı paylaşımlarını sil.");
    }
}
public sealed class PhotoService(Database database, IVehicleAnalyzer analyzer, AiUsage usage, PhotoStorage storage)
{
    public async Task<object> Upload(string user, PhotoInput input, bool contribution, CancellationToken ct)
    {
        if (contribution && (!input.Consent || !input.VariantConfirmed)) throw new AppError(400, "Araç eşleşmesi ve katalogda paylaşma izni açıkça onaylanmalıdır.");
        if (!contribution && input.InstanceId is null && input.ListId is null) throw new AppError(400, "Kişisel fotoğraf için fiziksel kopya veya liste seç.");
        await using var db = await database.Open(ct); var id = Guid.NewGuid();
        await using (var tx = await db.BeginTransactionAsync(ct))
        {
            var variants = await Database.Query(db, "SELECT variant_id FROM hotcollect.catalog_effective WHERE variant_id=@v", ct, ("v", input.VariantId));
            if (variants.Count == 0) throw new AppError(404, "Çeşit bulunamadı.");
            if (input.InstanceId is not null && (await Database.Query(db, "SELECT i.id FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id WHERE i.id=@id AND c.user_id=@u AND c.variant_id=@v", ct, ("id", input.InstanceId), ("u", user), ("v", input.VariantId))).Count == 0) throw new AppError(404, "Fiziksel kopya bulunamadı.");
            if (input.ListId is not null && (await Database.Query(db, "SELECT l.id FROM hotcollect.lists l JOIN hotcollect.list_items li ON li.list_id=l.id WHERE l.id=@id AND l.user_id=@u AND li.variant_id=@v", ct, ("id", input.ListId), ("u", user), ("v", input.VariantId))).Count == 0) throw new AppError(404, "Liste kaydı bulunamadı.");
            if (contribution)
            {
                await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "photo:" + input.VariantId));
                await Database.Execute(db, "UPDATE hotcollect.photos SET status='Failed' WHERE variant_id=@v AND status='Processing' AND processing_at<now()-interval '3 minutes'", ct, ("v", input.VariantId));
                // An approved photo may be replaced through review; only one contribution waits at a time.
                if ((await Database.Query(db, "SELECT id FROM hotcollect.photos WHERE variant_id=@v AND status IN ('Pending','Processing')", ct, ("v", input.VariantId))).Count > 0) throw new AppError(409, "Bu çeşit için onay bekleyen bir fotoğraf katkısı zaten var.");
            }
            await storage.Ensure(db, user, 1, ct);
            // Reserve before decoding, persisting a full image or calling Gemini.
            await Database.Execute(db, "INSERT INTO hotcollect.photos(id,user_id,variant_id,instance_id,list_id,bytes,consent,consent_at,status,processing_at) VALUES(@id,@u,@v,@i,@l,@b,@consent,CASE WHEN @consent THEN now() END,@s,now())", ct, ("id", id), ("u", user), ("v", input.VariantId), ("i", input.InstanceId), ("l", input.ListId), ("b", Array.Empty<byte>()), ("consent", contribution), ("s", contribution ? "Processing" : "Private"));
            await tx.CommitAsync(ct);
        }
        try
        {
            var bytes = await ImageProcessor.Clean(input.Image, ct);
            await using var tx = await db.BeginTransactionAsync(ct);
            await storage.Ensure(db, user, bytes.Length, ct);
            if (!contribution)
            {
                await Database.Execute(db, "UPDATE hotcollect.photos SET bytes=@b WHERE id=@id", ct, ("b", bytes), ("id", id)); await tx.CommitAsync(ct); return new { id, status = "Private" };
            }
            var confirmation = JsonSerializer.Serialize(new { variantConfirmed = true, sharingGranted = true });
            var changed = await Database.Execute(db, "UPDATE hotcollect.photos SET bytes=@b,status='Pending',moderation=@m::jsonb WHERE id=@id AND status='Processing' AND consent", ct, ("b", bytes), ("m", confirmation), ("id", id));
            await tx.CommitAsync(ct);
            return new { id, status = changed == 0 ? "Removed" : "Pending" };
        }
        catch { await Database.Execute(db, "UPDATE hotcollect.photos SET status='Failed',bytes=@b WHERE id=@id AND status IN ('Processing','Private')", CancellationToken.None, ("id", id), ("b", Array.Empty<byte>())); throw; }
    }
    public async Task<object> Review(string admin, Guid id, PhotoReviewInput input, CancellationToken ct)
    {
        var reason = input.Reason?.Trim() ?? "";
        if (input.Decision is not ("Approved" or "Rejected") || reason.Length > 1000)
            throw new AppError(400, "Geçerli bir karar gereklidir.");
        if (input.Decision == "Rejected" && reason.Length == 0) throw new AppError(400, "Reddetme gerekçesi gereklidir.");
        if (input.Decision == "Approved" && !input.Confirmed) throw new AppError(400, "Fotoğrafın doğru çeşide ait, uygun ve kişisel bilgi içermediğini doğrula.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT user_id,variant_id,bytes,moderation FROM hotcollect.photos WHERE id=@id AND status='Pending' AND consent FOR UPDATE", ct, ("id", id));
        if (rows.Count == 0) throw new AppError(409, "Katkı artık onay beklemiyor veya paylaşım izni geri çekilmiş.");
        var row = rows[0]; var owner = (string)row["user_id"]!; var variant = (Guid)row["variant_id"]!;
        var confirmation = (JsonElement?)row["moderation"];
        if (((byte[])row["bytes"]!).Length == 0 || confirmation is null || !confirmation.Value.TryGetProperty("variantConfirmed", out var confirmed) || confirmed.ValueKind != JsonValueKind.True)
            throw new AppError(409, "Kullanıcı doğrulaması veya fotoğraf eksik.");
        var points = 0;
        if (input.Decision == "Approved")
        {
            // Ledger is immutable: withdrawal/re-upload cannot award the same contribution twice.
            var hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData((byte[])row["bytes"]!));
            points = await Database.Execute(db, "INSERT INTO hotcollect.photo_rewards(photo_id,user_id,variant_id,image_hash) VALUES(@id,@u,@v,@hash) ON CONFLICT DO NOTHING", ct, ("id", id), ("u", owner), ("v", variant), ("hash", hash));
        }
        if (input.Decision == "Approved")
            await Database.Execute(db, "UPDATE hotcollect.photos SET status='Replaced',moderation=coalesce(moderation,'{}'::jsonb) || jsonb_build_object('replacedBy',@id::text) WHERE variant_id=@v AND status='Approved' AND id<>@id", ct, ("v", variant), ("id", id));
        await Database.Execute(db, "UPDATE hotcollect.photos SET status=@s,bytes=CASE WHEN @s='Rejected' THEN @empty ELSE bytes END,moderation=moderation || @review::jsonb WHERE id=@id", ct,
            ("s", input.Decision), ("empty", Array.Empty<byte>()), ("id", id), ("review", JsonSerializer.Serialize(new { reviewedBy = admin, reviewedAt = DateTimeOffset.UtcNow, decision = input.Decision, reason })));
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'photo.review',@id,@r,@before::jsonb,@after::jsonb)", ct,
            ("key", Guid.NewGuid()), ("a", admin), ("id", id), ("r", reason), ("before", "{\"status\":\"Pending\"}"), ("after", JsonSerializer.Serialize(new { status = input.Decision, hotPointsAwarded = points })));
        var message = input.Decision == "Approved" ? "Fotoğrafın onaylandı." + (points == 1 ? " 1 Hot Point kazandın!" : "") : "Fotoğraf katkın reddedildi: " + reason;
        await Database.Execute(db, "INSERT INTO hotcollect.notifications(id,user_id,message,variant_id) VALUES(@id,@u,@m,@v)", ct, ("id", Guid.NewGuid()), ("u", owner), ("m", message), ("v", variant));
        await tx.CommitAsync(ct);
        return new { status = input.Decision, hotPointsAwarded = points };
    }
    public async Task<byte[]> Get(string user, bool admin, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT bytes FROM hotcollect.photos WHERE id=@id AND status<>'Removed' AND (user_id=@u OR (@admin AND status<>'Private') OR (status IN ('Approved','Gallery') AND consent))", ct, ("id", id), ("u", user), ("admin", admin));
        if (rows.Count == 0 || ((byte[])rows[0]["bytes"]!).Length == 0) throw new AppError(404, "Fotoğraf bulunamadı."); return (byte[])rows[0]["bytes"]!;
    }
    public async Task Remove(string user, bool admin, Guid id, string reason, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(reason) || reason.Length > 1000) throw new AppError(400, "Kaldırma gerekçesi gereklidir.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT id,status,consent FROM hotcollect.photos WHERE id=@id AND (user_id=@u OR (@admin AND status<>'Private')) FOR UPDATE", ct, ("id", id), ("u", user), ("admin", admin));
        if (rows.Count == 0) throw new AppError(404, "Fotoğraf bulunamadı.");
        await Database.Execute(db, "UPDATE hotcollect.photos SET status='Removed',consent=false,bytes=@b WHERE id=@id", ct, ("id", id), ("b", Array.Empty<byte>()));
        if (admin) await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value) VALUES(@key,@u,'photo.remove',@id,@r,@before::jsonb)", ct, ("key", Guid.NewGuid()), ("u", user), ("id", id), ("r", reason), ("before", JsonSerializer.Serialize(rows[0])));
        await tx.CommitAsync(ct);
    }
    public async Task Report(string user, Guid id, ReportInput input, CancellationToken ct)
    {
        if (input.Reason is not ("Inappropriate" or "PersonalData" or "WrongVehicle" or "LowQuality" or "Copyright" or "Other") || input.Notes is null || input.Notes.Length > 1000) throw new AppError(400, "Geçersiz şikâyet.");
        await using var db = await database.Open(ct);
        var n = await Database.Execute(db, "INSERT INTO hotcollect.photo_reports(id,photo_id,user_id,reason,notes) SELECT @key,id,@u,@r,@n FROM hotcollect.photos WHERE id=@id AND status IN ('Approved','Gallery') ON CONFLICT(photo_id,user_id) DO NOTHING", ct, ("key", Guid.NewGuid()), ("u", user), ("id", id), ("r", input.Reason), ("n", input.Notes));
        if (n == 0) throw new AppError(409, "Fotoğraf bulunamadı veya zaten şikâyet ettin.");
    }
    public async Task<object> Correct(string admin,Guid id,PhotoCorrectionInput input,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(input.Reason)||input.Reason.Length>1000)throw new AppError(400,"Düzeltme gerekçesi gereklidir.");
        await using var db=await database.Open(ct);byte[] bytes;JsonElement catalog;Guid previous;
        await using(var tx=await db.BeginTransactionAsync(ct))
        {
            await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","photo:"+input.VariantId));
            var photo=await Database.Query(db,"SELECT bytes,variant_id,user_id FROM hotcollect.photos WHERE id=@id AND status='Approved' AND consent FOR UPDATE",ct,("id",id));
            if(photo.Count==0)throw new AppError(404,"Aktif ve izinli katalog fotoğrafı bulunamadı.");
            previous=(Guid)photo[0]["variant_id"]!;bytes=(byte[])photo[0]["bytes"]!;
            if(previous==input.VariantId)throw new AppError(400,"Bu çeşit zaten seçili.");
            var target=await Database.Query(db,"SELECT catalog - 'images' AS catalog FROM hotcollect.catalog_effective WHERE variant_id=@v",ct,("v",input.VariantId));
            if(target.Count==0)throw new AppError(404,"Hedef çeşit bulunamadı.");catalog=(JsonElement)target[0]["catalog"]!;
            if((await Database.Query(db,"SELECT id FROM hotcollect.photos WHERE variant_id=@v AND status IN ('Pending','Processing','Approved')",ct,("v",input.VariantId))).Count>0)throw new AppError(409,"Hedef çeşidin aktif veya işlenen fotoğrafı var.");
            await Database.Execute(db,"UPDATE hotcollect.photos SET variant_id=@v,status='Processing',processing_at=now() WHERE id=@id",ct,("v",input.VariantId),("id",id));
            await Database.Execute(db,"INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'photo.correct.request',@id,@r,@b::jsonb,@v::jsonb)",ct,("key",Guid.NewGuid()),("a",admin),("id",id),("r",input.Reason),("b",JsonSerializer.Serialize(new{variantId=previous})),("v",JsonSerializer.Serialize(new{variantId=input.VariantId,status="Processing"})));
            await tx.CommitAsync(ct);
        }
        try
        {
            await usage.Reserve(admin,false,ct);
            var result=await analyzer.Analyze([new("image/jpeg",Convert.ToBase64String(bytes))],"Loose",catalog,ct);
            var status=!result.IsMock && result.Features.ModerationResult is {Status:"Approved",Safe:true,CorrectVariant:true,SufficientQuality:true}?"Approved":"Inconclusive";
            var changed=await Database.Execute(db,"UPDATE hotcollect.photos SET status=@s,moderation=@m::jsonb,bytes=@b WHERE id=@id AND status='Processing' AND consent",ct,("s",status),("m",JsonSerializer.Serialize(result,new JsonSerializerOptions(JsonSerializerDefaults.Web))),("b",status=="Approved"?bytes:Array.Empty<byte>()),("id",id));
            await Database.Execute(db,"INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,after_value) VALUES(@key,@a,'photo.correct.result',@id,@r,@v::jsonb)",ct,("key",Guid.NewGuid()),("a",admin),("id",id),("r",input.Reason),("v",JsonSerializer.Serialize(new{variantId=input.VariantId,status=changed==0?"Removed":status})));
            return new{id,status=changed==0?"Removed":status};
        }
        catch{await Database.Execute(db,"UPDATE hotcollect.photos SET status='Failed',bytes=@b WHERE id=@id AND status='Processing'",CancellationToken.None,("id",id),("b",Array.Empty<byte>()));throw;}
    }
}
