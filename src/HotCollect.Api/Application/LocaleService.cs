using System.Globalization;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Application;

public sealed record LocalePreference(string? Locale, int LocaleVersion);
public sealed record LocaleInput(string Culture, int? Version = null);
public sealed record LocalizedContentInput(string Kind, string Key, string Culture, string Title, string Description, int Version);
public sealed class LocaleService(Database database)
{
    public static readonly string[] Supported = ["en-US", "tr-TR"];
    public static string? Normalize(string? value) => value?.Replace('_','-').ToLowerInvariant() switch
    { "tr" or "tr-tr" => "tr-TR", "en" or "en-us" or "en-gb" => "en-US", _ => null };
    public async Task<LocalePreference> Read(string? user, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(user)) return new LocalePreference(null,0);
        await using var db = await database.Open(ct);
        var rows = await Database.Query(db,"SELECT locale,locale_version FROM hotcollect.users WHERE id=@u",ct,("u",user));
        return new LocalePreference(rows.FirstOrDefault()?.GetValueOrDefault("locale") as string, rows.Count==0?0:Convert.ToInt32(rows[0]["locale_version"]));
    }
    public async Task<object> Save(string user, LocaleInput input, CancellationToken ct)
    {
        if(!Supported.Contains(input.Culture) || input.Version < 0) throw new AppError(400,"Desteklenmeyen dil.","unsupported_locale");
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"UPDATE hotcollect.users SET locale=@l,locale_version=locale_version+1 WHERE id=@u AND (@v::integer IS NULL OR locale_version=@v::integer) RETURNING locale,locale_version",ct,("u",user),("l",input.Culture),("v",(object?)input.Version??DBNull.Value));
        if(rows.Count==0)throw new AppError(409,"Dil tercihin başka bir cihazda değişti. Yenile ve tekrar dene.","locale_conflict");
        return new { locale=(string)rows[0]["locale"]!,localeVersion=Convert.ToInt32(rows[0]["locale_version"]) };
    }
    public async Task<object> Content(string culture, string? kind, int page, CancellationToken ct)
    {
        if(!Supported.Contains(culture)|| page is <1 or >10000 || kind is not (null or "color" or "vehicle-type" or "notification"))throw new AppError(400,"Geçersiz çeviri sorgusu.","invalid_translation_query");
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT DISTINCT ON (kind,key) kind,key,culture,title,description,version FROM hotcollect.localized_content WHERE (culture=@c OR culture='en-US') AND title<>'' AND (@k='' OR kind=@k) ORDER BY kind,key,(culture=@c) DESC LIMIT 101 OFFSET @o",ct,("c",culture),("k",kind??""),("o",(page-1)*100));
        return new { items=rows.Take(100),hasMore=rows.Count>100,page };
    }
    public static async Task TranslateMessages(Npgsql.NpgsqlConnection db,IEnumerable<Dictionary<string,object?>> rows,CancellationToken ct)
    {
        var culture=Normalize(CultureInfo.CurrentUICulture.Name)??"en-US";
        var overrides=await Database.Query(db,"SELECT DISTINCT ON (key) key,title FROM hotcollect.localized_content WHERE kind='notification' AND title<>'' AND (culture=@c OR culture='en-US') ORDER BY key,(culture=@c) DESC",ct,("c",culture));
        var texts=overrides.ToDictionary(x=>(string)x["key"]!,x=>(string)x["title"]!);
        foreach(var row in rows)if(row.GetValueOrDefault("message") is string message) {
            var key=LocaleText.Key(message); row["message_key"]=key;
            row["message"]=texts.TryGetValue(key,out var text)&&!text.Contains("{{")?text:LocaleText.Message(message,culture);
        }
    }
    public async Task<object> All(int page, bool missing, CancellationToken ct)
    {
        if(page is <1 or >10000)throw new AppError(400,"Geçersiz sayfa.");
        await using var db=await database.Open(ct);
        var rows=await Database.Query(db,"SELECT kind,key,jsonb_object_agg(culture,jsonb_build_object('title',title,'description',description,'version',version)) AS translations FROM hotcollect.localized_content GROUP BY kind,key HAVING NOT @missing OR count(*) FILTER (WHERE title<>'')<2 ORDER BY kind,key LIMIT 51 OFFSET @o",ct,("missing",missing),("o",(page-1)*50));
        return new {items=rows.Take(50),hasMore=rows.Count>50,page};
    }
    public async Task SaveContent(string admin, LocalizedContentInput input,CancellationToken ct)
    {
        if(input.Kind is not ("color" or "vehicle-type" or "notification") || !Supported.Contains(input.Culture) || input.Key is not {Length:>0 and <=160} || input.Title is not {Length:<=300} || input.Description is not {Length:<=2000} || input.Version<0)
            throw new AppError(400,"Çeviri alanlarını kontrol et.","invalid_translation");
        await using var db=await database.Open(ct);await using var tx=await db.BeginTransactionAsync(ct);
        var args=new (string,object?)[]{("k",input.Kind),("key",input.Key),("c",input.Culture),("t",input.Title.Trim()),("d",input.Description.Trim()),("v",input.Version),("u",admin)};
        var n=input.Version==0 ? await Database.Execute(db,"INSERT INTO hotcollect.localized_content(kind,key,culture,title,description,updated_by) VALUES(@k,@key,@c,@t,@d,@u) ON CONFLICT DO NOTHING",ct,args)
            : await Database.Execute(db,"UPDATE hotcollect.localized_content SET title=@t,description=@d,updated_by=@u,updated_at=now(),version=version+1 WHERE kind=@k AND key=@key AND culture=@c AND version=@v",ct,args);
        if(n==0)throw new AppError(409,"Çeviri değişti. Yenile ve tekrar dene.","translation_conflict");
        await AccessService.Audit(db,admin,admin,"localization.update","Translation updated",new{},new{input.Kind,input.Key,input.Culture},ct);await tx.CommitAsync(ct);
    }
}
