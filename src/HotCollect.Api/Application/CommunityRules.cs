using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Npgsql;
namespace HotCollect.Application;
public static partial class CommunityRules
{
    public static string Normalize(string value) => string.Concat(value.ToLower(new CultureInfo("tr-TR")).Normalize(NormalizationForm.FormD).Where(c=>CharUnicodeInfo.GetUnicodeCategory(c)!=UnicodeCategory.NonSpacingMark)).Replace('ı','i').Replace('ş','s').Replace('ğ','g');
    public static string Address(string value,int max)
    {
        var s=Regex.Replace(Normalize(value.Trim()),"[^a-z0-9-]+","-").Trim('-');
        if(s.Length<3||s.Length>max||new[]{"admin","api","auth","garaj","profile","login","u","hotcollect","support","moderator","settings","community"}.Contains(s)) throw new AppError(400,"3–"+max+" karakterlik farklı bir adres seçin.");return s;
    }
    public static string Text(string? value,int min,int max)
    {
        if(value is null||value.Trim().Length<min||value.Length>max)throw new AppError(400,$"Metin {min}–{max} karakter olmalı.");
        var s=value.Trim().Normalize(NormalizationForm.FormKC);
        if(s.Any(c=>char.IsControl(c)&&c!='\n'&&c!='\t')||Regex.IsMatch(s,@"https?://|www\.|<[^>]+>|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s()-]*){10,}",RegexOptions.IgnoreCase))throw new AppError(400,"Bağlantı, HTML veya kişisel iletişim bilgisi paylaşmayın.");
        // Whole tokens, Unicode normalization and human review; never substring-only verdicts.
        var tokens=Regex.Matches(Normalize(s),"[a-z]+").Select(x=>x.Value).ToHashSet();
        if(tokens.Overlaps(new[]{"orospu","siktir","sikeyim","amk","pic","fuck","nigger"}))throw new AppError(400,"Bu metin topluluk kurallarına uygun değil.");return s;
    }
    public static async Task Limit(NpgsqlConnection db,string user,string table,int limit,CancellationToken ct)
    {
        // Table names are compile-time call-site constants, never request input.
        var column=table=="community_reports"?"actor":"author";
        var count=await Database.Query(db,$"SELECT count(*) AS n FROM hotcollect.{table} WHERE {column}=@u AND created_at>now()-interval '1 hour'",ct,("u",user));
        if((long)count[0]["n"]!>=limit)throw new AppError(429,"Biraz ara verip yeniden deneyin.");
    }
    public static async Task Notice(NpgsqlConnection db,string user,string kind,Guid target,string message,CancellationToken ct,Guid? content=null,string? garage=null,Guid? list=null)
    {
        var category=kind is "vote" or "follow"?"social":kind=="response"?"responses":kind.StartsWith("account.",StringComparison.Ordinal)?"account":"moderation";
        await Database.Execute(db,"INSERT INTO hotcollect.community_notices(id,user_id,kind,target,message,content_id,garage_user,list_id) SELECT @id,@u,@k,@t,@m,@content,@garage,@list WHERE EXISTS(SELECT 1 FROM hotcollect.garages WHERE user_id=@u AND social_notifications AND coalesce((notification_preferences->>@category)::boolean,true)) ON CONFLICT DO NOTHING",ct,("id",Guid.NewGuid()),("u",user),("k",kind),("t",target),("m",message),("content",content),("garage",garage),("list",list),("category",category));
    }
}
