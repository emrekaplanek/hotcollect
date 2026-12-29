using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed class VerificationService(Database database)
{
    public async Task<Guid> Create(string user, VerificationInput input, CancellationToken ct)
    {
        if (input.Description is null || input.Description.Length > 4000) throw new AppError(400, "Açıklama en fazla 4000 karakter olabilir.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var analysis = await Database.Query(db, "SELECT id FROM hotcollect.analyses WHERE id=@id AND user_id=@u AND status='Complete'", ct, ("id", input.AnalysisId), ("u", user));
        if (analysis.Count == 0) throw new AppError(404, "Tamamlanan analiz bulunamadı.");
        var linked=await Database.Query(db,"SELECT va.request_id FROM hotcollect.verification_analyses va JOIN hotcollect.verifications r ON r.id=va.request_id WHERE va.analysis_id=@a AND r.user_id=@u",ct,("a",input.AnalysisId),("u",user));
        if(linked.Count>0)return (Guid)linked[0]["request_id"]!;
        var id = Guid.NewGuid();
        var rows = await Database.Query(db, "INSERT INTO hotcollect.verifications(id,user_id,analysis_id,description) VALUES(@id,@u,@a,@d) ON CONFLICT(user_id,analysis_id) DO UPDATE SET description=hotcollect.verifications.description RETURNING id", ct, ("id", id), ("u", user), ("a", input.AnalysisId), ("d", input.Description));
        var actual = (Guid)rows[0]["id"]!;
        await Database.Execute(db, "INSERT INTO hotcollect.verification_analyses(request_id,analysis_id) VALUES(@r,@a) ON CONFLICT DO NOTHING", ct, ("r",actual), ("a",input.AnalysisId));
        if (actual == id) await Database.Execute(db, "INSERT INTO hotcollect.verification_history(id,request_id,actor,status,notes) VALUES(@id,@r,@u,'Pending',@n)", ct, ("id", Guid.NewGuid()), ("r", id), ("u", user), ("n", input.Description));
        await tx.CommitAsync(ct); return actual;
    }
    public async Task<object> Read(string user, bool admin, int page, CancellationToken ct, string? status = null)
    {
        if (page < 1 || page > 100000) throw new AppError(400, "Geçersiz sayfa.");
        if (!string.IsNullOrEmpty(status) && status is not ("Pending" or "InReview" or "AdditionalInformationRequired" or "Approved" or "Rejected" or "Resolved")) throw new AppError(400,"Geçersiz talep durumu.");
        await using var db = await database.Open(ct);
        return await Database.Query(db, "SELECT r.*,a.result,a.scan_type FROM hotcollect.verifications r JOIN hotcollect.analyses a ON a.id=r.analysis_id WHERE (@admin OR r.user_id=@u) AND (@status='' OR r.status=@status) ORDER BY r.created_at DESC,r.id LIMIT 24 OFFSET @offset", ct, ("admin", admin), ("u", user), ("status",status??""), ("offset", (page - 1) * 24));
    }
    public async Task<object> Options(string? q,CancellationToken ct)
    {
        if(q?.Length>160)throw new AppError(400,"Talep araması çok uzun.");
        await using var db=await database.Open(ct);
        return await Database.Query(db,"SELECT r.id,r.description,r.status,r.created_at,a.result->'ai'->'features'->>'modelName' AS model_name FROM hotcollect.verifications r JOIN hotcollect.analyses a ON a.id=r.analysis_id WHERE @q='' OR r.description ILIKE '%'||@q||'%' OR a.result->'ai'->'features'->>'modelName' ILIKE '%'||@q||'%' ORDER BY r.created_at DESC,r.id LIMIT 25",ct,("q",Database.Like(q)));
    }
    public async Task<object> Detail(string user, bool admin, Guid id, CancellationToken ct)
    {
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db, "SELECT r.*,a.result,a.photos,a.scan_type FROM hotcollect.verifications r JOIN hotcollect.analyses a ON a.id=r.analysis_id WHERE r.id=@id AND (@admin OR r.user_id=@u)", ct, ("id", id), ("admin", admin), ("u", user));
        if (rows.Count == 0) throw new AppError(404, "Talep bulunamadı.");
        var history = await Database.Query(db, "SELECT status,notes,created_at FROM hotcollect.verification_history WHERE request_id=@id ORDER BY created_at", ct, ("id", id));
        var analyses = await Database.Query(db,"SELECT a.id,a.result,a.scan_type,a.created_at FROM hotcollect.verification_analyses va JOIN hotcollect.analyses a ON a.id=va.analysis_id WHERE va.request_id=@id ORDER BY va.created_at",ct,("id",id));
        return new { request = rows[0], history, analyses };
    }
    public async Task Supplement(string user,Guid id,SupplementInput input,CancellationToken ct)
    {
        if(string.IsNullOrWhiteSpace(input.Description)||input.Description.Length>4000)throw new AppError(400,"Ek bilgi açıklaması gereklidir.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var rows=await Database.Query(db,"SELECT status,version FROM hotcollect.verifications WHERE id=@id AND user_id=@u FOR UPDATE",ct,("id",id),("u",user));
        if(rows.Count==0)throw new AppError(404,"Talep bulunamadı.");
        if((int)rows[0]["version"]! !=input.Version)throw new AppError(409,"Talep güncellendi; yenile.");
        if((string)rows[0]["status"]! is not ("Pending" or "InReview" or "AdditionalInformationRequired"))throw new AppError(409,"Kapanmış talebe ek bilgi gönderilemez.");
        if((await Database.Query(db,"SELECT id FROM hotcollect.analyses WHERE id=@a AND user_id=@u AND status='Complete'",ct,("a",input.AnalysisId),("u",user))).Count==0)throw new AppError(404,"Ek analiz bulunamadı.");
        if((await Database.Query(db,"SELECT analysis_id FROM hotcollect.verification_analyses WHERE request_id=@id",ct,("id",id))).Count>=10)throw new AppError(409,"Talep başına ek analiz sınırına ulaşıldı.");
        await Database.Execute(db,"INSERT INTO hotcollect.verification_analyses(request_id,analysis_id) VALUES(@r,@a) ON CONFLICT DO NOTHING",ct,("r",id),("a",input.AnalysisId));
        await Database.Execute(db,"UPDATE hotcollect.verifications SET analysis_id=@a,status='Pending',version=version+1 WHERE id=@id",ct,("a",input.AnalysisId),("id",id));
        await Database.Execute(db,"INSERT INTO hotcollect.verification_history(id,request_id,actor,status,notes) VALUES(@key,@id,@u,'Pending',@n)",ct,("key",Guid.NewGuid()),("id",id),("u",user),("n",input.Description));
        await tx.CommitAsync(ct);
    }
    static string Message(ReviewInput input) => input.Status switch
    {
        "InReview" => "Doğrulama talebin incelemeye alındı: ", "AdditionalInformationRequired" => "Doğrulama talebin için ek bilgi gerekiyor: ",
        "Rejected" => "Doğrulama talebin reddedildi: ", _ => "Doğrulama talebin sonuçlandı: "
    } + input.Notes;
    public async Task Review(string admin, Guid id, ReviewInput input, CancellationToken ct)
    {
        if (input.Status is not ("InReview" or "AdditionalInformationRequired" or "Approved" or "Rejected" or "Resolved") || string.IsNullOrWhiteSpace(input.Notes) || input.Notes.Length > 4000 || (input.Status is "Approved" or "Resolved" && input.VariantId is null)) throw new AppError(400, "Durum, gerekçe ve gerektiğinde doğru katalog çeşidini seç.");
        await using var db = await database.Open(ct); await using var tx = await db.BeginTransactionAsync(ct);
        var rows = await Database.Query(db, "SELECT * FROM hotcollect.verifications WHERE id=@id FOR UPDATE", ct, ("id", id));
        if (rows.Count == 0) throw new AppError(404, "Talep bulunamadı.");
        if ((int)rows[0]["version"]! != input.Version) throw new AppError(409, "Talep güncellendi. Yenile.");
        if (input.RelatedId == id) throw new AppError(400, "Talep kendisiyle ilişkilendirilemez.");
        if(input.RelatedId is not null && (await Database.Query(db,"SELECT id FROM hotcollect.verifications WHERE id=@related",ct,("related",input.RelatedId))).Count==0)throw new AppError(404,"İlişkilendirilecek talep bulunamadı.");
        await Database.Execute(db, "UPDATE hotcollect.verifications SET status=@s,admin_notes=@n,variant_id=@v,related_id=@related,version=version+1 WHERE id=@id", ct, ("s", input.Status), ("n", input.Notes), ("v", input.VariantId), ("related", input.RelatedId), ("id", id));
        await Database.Execute(db, "INSERT INTO hotcollect.verification_history(id,request_id,actor,status,notes) VALUES(@key,@id,@a,@s,@n)", ct, ("key", Guid.NewGuid()), ("id", id), ("a", admin), ("s", input.Status), ("n", input.Notes));
        await Database.Execute(db, "INSERT INTO hotcollect.notifications(id,user_id,request_id,message,variant_id) VALUES(@key,@u,@id,@n,@v)", ct, ("key", Guid.NewGuid()), ("u", rows[0]["user_id"]), ("id", id), ("n", Message(input)), ("v", input.VariantId));
        await Database.Execute(db, "INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,before_value,after_value) VALUES(@key,@a,'verification.review',@id,@n,@before::jsonb,@after::jsonb)", ct, ("key", Guid.NewGuid()), ("a", admin), ("id", id), ("n", input.Notes), ("before", JsonSerializer.Serialize(rows[0])), ("after", JsonSerializer.Serialize(input)));
        await tx.CommitAsync(ct);
    }
}
