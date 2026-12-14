using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class PhotoService(Database database, IVehicleAnalyzer analyzer, AiUsage usage)
{
    public async Task<object> Upload(string user, PhotoInput input, bool contribution, CancellationToken ct)
    {
        if (contribution && (!input.Consent || !input.AiConsent)) throw new AppError(400, "Katalogda paylaşma ve Gemini analiz izinleri açıkça verilmelidir.");
        if (!contribution && input.InstanceId is null && input.ListId is null) throw new AppError(400, "Kişisel fotoğraf için fiziksel kopya veya liste seçin.");
        await using var db = await database.Open(ct); var id = Guid.NewGuid();
        JsonElement? catalog = null;
        await using (var tx = await db.BeginTransactionAsync(ct))
        {
            var variants = await Database.Query(db, "SELECT catalog - 'images' AS catalog FROM public.catalog_variants WHERE variant_id=@v", ct, ("v", input.VariantId));
            if (variants.Count == 0) throw new AppError(404, "Varyant bulunamadı."); catalog = (JsonElement)variants[0]["catalog"]!;
            if (input.InstanceId is not null && (await Database.Query(db, "SELECT i.id FROM hotcollect.instances i JOIN hotcollect.collection_items c ON c.id=i.item_id WHERE i.id=@id AND c.user_id=@u AND c.variant_id=@v", ct, ("id", input.InstanceId), ("u", user), ("v", input.VariantId))).Count == 0) throw new AppError(404, "Fiziksel kopya bulunamadı.");
            if (input.ListId is not null && (await Database.Query(db, "SELECT l.id FROM hotcollect.lists l JOIN hotcollect.list_items li ON li.list_id=l.id WHERE l.id=@id AND l.user_id=@u AND li.variant_id=@v", ct, ("id", input.ListId), ("u", user), ("v", input.VariantId))).Count == 0) throw new AppError(404, "Liste kaydı bulunamadı.");
            if (contribution)
            {
                await Database.Execute(db, "SELECT pg_advisory_xact_lock(hashtextextended(@key,0))", ct, ("key", "photo:" + input.VariantId));
                await Database.Execute(db, "UPDATE hotcollect.photos SET status='Failed' WHERE variant_id=@v AND status='Processing' AND processing_at<now()-interval '3 minutes'", ct, ("v", input.VariantId));
                if ((await Database.Query(db, "SELECT id FROM hotcollect.photos WHERE variant_id=@v AND status IN ('Pending','Processing','Approved')", ct, ("v", input.VariantId))).Count > 0) throw new AppError(409, "Bu varyantın onaylı veya işlenen bir katalog fotoğrafı var.");
            }
            // Reserve before decoding, persisting a full image or calling Gemini.
            await Database.Execute(db, "INSERT INTO hotcollect.photos(id,user_id,variant_id,instance_id,list_id,bytes,consent,consent_at,status,processing_at) VALUES(@id,@u,@v,@i,@l,@b,@consent,CASE WHEN @consent THEN now() END,@s,now())", ct, ("id", id), ("u", user), ("v", input.VariantId), ("i", input.InstanceId), ("l", input.ListId), ("b", Array.Empty<byte>()), ("consent", contribution), ("s", contribution ? "Processing" : "Private"));
            await tx.CommitAsync(ct);
        }
        try
        {
            var bytes = await ImageProcessor.Clean(input.Image, ct);
            if (!contribution)
            {
                await Database.Execute(db, "UPDATE hotcollect.photos SET bytes=@b WHERE id=@id", ct, ("b", bytes), ("id", id)); return new { id, status = "Private" };
            }
            await usage.Reserve(user, ct);
            var result = await analyzer.Analyze([new("image/jpeg", Convert.ToBase64String(bytes))], "Loose", catalog, ct);
            var m = result.Features.ModerationResult;
            var status = !result.IsMock && m is { Status: "Approved", Safe: true, CorrectVariant: true, SufficientQuality: true } ? "Approved" : m is { Status: "Rejected" } ? "Rejected" : "Inconclusive";
            var changed = await Database.Execute(db, "UPDATE hotcollect.photos SET bytes=@b,status=@s,moderation=@m::jsonb WHERE id=@id AND status='Processing' AND consent", ct, ("b", status == "Approved" ? bytes : Array.Empty<byte>()), ("s", status), ("m", JsonSerializer.Serialize(result, new JsonSerializerOptions(JsonSerializerDefaults.Web))), ("id", id));
            return new { id, status = changed == 0 ? "Removed" : status, isMock = result.IsMock };
        }
        catch { await Database.Execute(db, "UPDATE hotcollect.photos SET status='Failed',bytes=@b WHERE id=@id AND status IN ('Processing','Private')", CancellationToken.None, ("id", id), ("b", Array.Empty<byte>())); throw; }
    }
    public async Task<byte[]> Get(string user, bool admin, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT bytes FROM hotcollect.photos WHERE id=@id AND status<>'Removed' AND (user_id=@u OR @admin OR (status='Approved' AND consent))", ct, ("id", id), ("u", user), ("admin", admin));
        if (rows.Count == 0 || ((byte[])rows[0]["bytes"]!).Length == 0) throw new AppError(404, "Fotoğraf bulunamadı."); return (byte[])rows[0]["bytes"]!;
    }
    public async Task Remove(string user, bool admin, Guid id, string reason, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(reason) || reason.Length > 1000) throw new AppError(400, "Kaldırma gerekçesi gereklidir.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT id,status,consent FROM hotcollect.photos WHERE id=@id AND (user_id=@u OR @admin) FOR UPDATE", ct, ("id", id), ("u", user), ("admin", admin));
        if (rows.Count == 0) throw new AppError(404, "Fotoğraf bulunamadı.");
        await Database.Execute(db, "UPDATE hotcollect.photos SET status='Removed',consent=false,bytes=@b WHERE id=@id", ct, ("id", id), ("b", Array.Empty<byte>()));
        if (admin) await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value) VALUES(@key,@u,'photo.remove',@id,@r,@before::jsonb)", ct, ("key", Guid.NewGuid()), ("u", user), ("id", id), ("r", reason), ("before", JsonSerializer.Serialize(rows[0])));
        await tx.CommitAsync(ct);
    }
    public async Task Report(string user, Guid id, ReportInput input, CancellationToken ct)
    {
        if (input.Reason is not ("Inappropriate" or "PersonalData" or "WrongVehicle" or "LowQuality" or "Copyright" or "Other") || input.Notes is null || input.Notes.Length > 1000) throw new AppError(400, "Geçersiz şikâyet.");
        await using var db = await database.Open(ct);
        var n = await Database.Execute(db, "INSERT INTO hotcollect.photo_reports(id,photo_id,user_id,reason,notes) SELECT @key,id,@u,@r,@n FROM hotcollect.photos WHERE id=@id AND status='Approved' ON CONFLICT(photo_id,user_id) DO NOTHING", ct, ("key", Guid.NewGuid()), ("u", user), ("id", id), ("r", input.Reason), ("n", input.Notes));
        if (n == 0) throw new AppError(409, "Fotoğraf bulunamadı veya zaten şikâyet ettiniz.");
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
            if(previous==input.VariantId)throw new AppError(400,"Hedef varyant zaten aynı.");
            var target=await Database.Query(db,"SELECT catalog - 'images' AS catalog FROM public.catalog_variants WHERE variant_id=@v",ct,("v",input.VariantId));
            if(target.Count==0)throw new AppError(404,"Hedef varyant bulunamadı.");catalog=(JsonElement)target[0]["catalog"]!;
            if((await Database.Query(db,"SELECT id FROM hotcollect.photos WHERE variant_id=@v AND status IN ('Pending','Processing','Approved')",ct,("v",input.VariantId))).Count>0)throw new AppError(409,"Hedef varyantın aktif veya işlenen fotoğrafı var.");
            await Database.Execute(db,"UPDATE hotcollect.photos SET variant_id=@v,status='Processing',processing_at=now() WHERE id=@id",ct,("v",input.VariantId),("id",id));
            await Database.Execute(db,"INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'photo.correct.request',@id,@r,@b::jsonb,@v::jsonb)",ct,("key",Guid.NewGuid()),("a",admin),("id",id),("r",input.Reason),("b",JsonSerializer.Serialize(new{variantId=previous})),("v",JsonSerializer.Serialize(new{variantId=input.VariantId,status="Processing"})));
            await tx.CommitAsync(ct);
        }
        try
        {
            await usage.Reserve(admin,ct);
            var result=await analyzer.Analyze([new("image/jpeg",Convert.ToBase64String(bytes))],"Loose",catalog,ct);
            var status=!result.IsMock && result.Features.ModerationResult is {Status:"Approved",Safe:true,CorrectVariant:true,SufficientQuality:true}?"Approved":"Inconclusive";
            var changed=await Database.Execute(db,"UPDATE hotcollect.photos SET status=@s,moderation=@m::jsonb,bytes=@b WHERE id=@id AND status='Processing' AND consent",ct,("s",status),("m",JsonSerializer.Serialize(result,new JsonSerializerOptions(JsonSerializerDefaults.Web))),("b",status=="Approved"?bytes:Array.Empty<byte>()),("id",id));
            await Database.Execute(db,"INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,after_value) VALUES(@key,@a,'photo.correct.result',@id,@r,@v::jsonb)",ct,("key",Guid.NewGuid()),("a",admin),("id",id),("r",input.Reason),("v",JsonSerializer.Serialize(new{variantId=input.VariantId,status=changed==0?"Removed":status})));
            return new{id,status=changed==0?"Removed":status};
        }
        catch{await Database.Execute(db,"UPDATE hotcollect.photos SET status='Failed',bytes=@b WHERE id=@id AND status='Processing'",CancellationToken.None,("id",id),("b",Array.Empty<byte>()));throw;}
    }
}
