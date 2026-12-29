using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public record AdminCatalogInput(string SourceUrl,string SourceRecordId,string Evidence,bool ManufacturerVerified,Dictionary<string,JsonElement> Catalog,Guid ModelId);
public record VehicleModelInput(string? Brand,string ModelName,string? VehicleType,string SourceUrl);
public sealed class AdminCatalogService(Database database)
{
    public static void VerifySource(string url)
    {
        if (url is null || url.Length>2000 || !Uri.TryCreate(url,UriKind.Absolute,out var uri) || uri.Scheme!="https" || !(uri.Host=="mattel.com" || uri.Host.EndsWith(".mattel.com",StringComparison.OrdinalIgnoreCase))) throw new AppError(400,"Üretici doğrulaması için HTTPS Mattel belge bağlantısı gereklidir.");
    }
    // The catalog contract shared with HotMigrator; "images" is always written by the server.
    public static readonly string[] Fields=["title","sku","release_year","series_name","assortment","segment","rarity","mainline_index","series_index","scale","country_of_origin","body_color","base_material","base_color","wheel_types","oem","interior_colors","casting_number"];
    public static void ValidateCatalog(Dictionary<string,JsonElement>? catalog)
    {
        if(catalog is null||!catalog.TryGetValue("title",out var title)||title.ValueKind!=JsonValueKind.String||string.IsNullOrWhiteSpace(title.GetString())||catalog.Keys.Any(k=>!Fields.Contains(k)))throw new AppError(400,"Katalog alanları veri sözleşmesine uymuyor.");
        foreach(var (key,value) in catalog)
        {
            if(value.ValueKind==JsonValueKind.Null)continue;
            if(key=="release_year") { if(value.ValueKind!=JsonValueKind.Number||!value.TryGetInt32(out var year)||year is <1968 or >2100)throw new AppError(400,"Çıkış yılı sayı olmalıdır."); }
            else if(value.ValueKind!=JsonValueKind.String||value.GetString()!.Length>500)throw new AppError(400,"Katalog metin alanı geçersiz.");
        }
    }
    public async Task<Guid> CreateModel(string admin,VehicleModelInput input,CancellationToken ct)
    {
        VerifySource(input.SourceUrl);
        if(string.IsNullOrWhiteSpace(input.ModelName)||input.ModelName.Length>160||input.Brand?.Length>100||input.VehicleType?.Length>100)throw new AppError(400,"Model bilgileri geçersiz.");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);var id=Guid.NewGuid();
        await Database.Execute(db,"INSERT INTO hotcollect.vehicle_models(id,brand,model_name,vehicle_type,source_url) VALUES(@id,@b,@n,@t,@url)",ct,("id",id),("b",input.Brand),("n",input.ModelName),("t",input.VehicleType),("url",input.SourceUrl));
        await Audit(db,admin,id,"catalog.model.create",input.SourceUrl,input,ct);await tx.CommitAsync(ct);return id;
    }
    public async Task<Guid> CreateVariant(string admin,AdminCatalogInput input,CancellationToken ct)
    {
        VerifySource(input.SourceUrl);
        if(!input.ManufacturerVerified||string.IsNullOrWhiteSpace(input.SourceRecordId)||input.SourceRecordId.Length>160||string.IsNullOrWhiteSpace(input.Evidence)||input.Evidence.Length>4000||input.ModelId==Guid.Empty)throw new AppError(400,"Üreticinin verdiği çeşit kimliği, model, doğrulama gerekçesi ve açık üretici doğrulaması gereklidir. Gemini önerisi yeterli değildir.");
        ValidateCatalog(input.Catalog);
        var catalog=new Dictionary<string,JsonElement>(input.Catalog){["images"]=JsonSerializer.SerializeToElement(Array.Empty<string>())};
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);var id=Guid.NewGuid();
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","admin-catalog:"+input.SourceRecordId));
        var canonical=JsonSerializer.Serialize(catalog.OrderBy(p=>p.Key).ToDictionary(p=>p.Key,p=>p.Value));
        await Database.Execute(db,"SELECT pg_advisory_xact_lock(hashtextextended(@key,0))",ct,("key","catalog-content:"+canonical));
        if((await Database.Query(db,"SELECT variant_id FROM public.catalog_variants WHERE source_repository='hotcollect-admin' AND source_path='verified-manufacturer' AND source_id=@s",ct,("s",input.SourceRecordId))).Count>0)throw new AppError(409,"Bu üreticiye ait çeşit zaten katalogda. SKU tek başına kimlik değildir.");
        // Flag identical attribute sets for human review; never merge existing variants.
        if((await Database.Query(db,"SELECT variant_id FROM public.catalog_variants WHERE catalog - 'images' = @catalog::jsonb - 'images' LIMIT 1",ct,("catalog",JsonSerializer.Serialize(catalog)))).Count>0)throw new AppError(409,"Aynı katalog özellikleri zaten mevcut. Çeşitler arasındaki farkı üretici belgesinden kontrol et.");
        await Database.Execute(db,"INSERT INTO public.catalog_variants(variant_id,source_repository,source_path,source_id,source_commit,source_url,catalog,source_tracking) VALUES(@id,'hotcollect-admin','verified-manufacturer',@s,'manual-verified',@url,@catalog::jsonb,@tracking::jsonb)",ct,("id",id),("s",input.SourceRecordId),("url",input.SourceUrl),("catalog",JsonSerializer.Serialize(catalog)),("tracking",JsonSerializer.Serialize(new{origin="admin",manufacturerRecord=input.SourceRecordId})));
        await Database.Execute(db,"INSERT INTO hotcollect.model_variants(variant_id,model_id) VALUES(@id,@model)",ct,("id",id),("model",input.ModelId));
        await Database.Execute(db,"INSERT INTO hotcollect.catalog_provenance(variant_id,created_by,verification_status,evidence) VALUES(@id,@admin,'AdminVerifiedManufacturer',@e)",ct,("id",id),("admin",admin),("e",input.Evidence));
        await Audit(db,admin,id,"catalog.variant.create",input.Evidence,input,ct);await tx.CommitAsync(ct);return id;
    }
    static Task<int> Audit(Npgsql.NpgsqlConnection db,string admin,Guid id,string action,string reason,object after,CancellationToken ct)=>Database.Execute(db,"INSERT INTO hotcollect.audit(id,admin_id,action,record_id,reason,after_value) VALUES(@key,@a,@action,@id,@r,@v::jsonb)",ct,("key",Guid.NewGuid()),("a",admin),("action",action),("id",id),("r",reason),("v",JsonSerializer.Serialize(after)));
}
