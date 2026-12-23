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
        if(value is null)throw new AppError(400,"3–"+max+" karakterlik bir adres yaz.");
        var s=Regex.Replace(Normalize(value.Trim()),"[^a-z0-9-]+","-").Trim('-');
        if(s.Length<3||s.Length>max||new[]{"admin","api","auth","garaj","profile","login","u","hotcollect","support","moderator","settings","community"}.Contains(s)) throw new AppError(400,"3–"+max+" karakterlik farklı bir adres seç.");return s;
    }
    public static string Text(string? value,int min,int max)
    {
        if(value is null||value.Length>max)throw new AppError(400,$"Metin {min}–{max} karakter olmalı.");
        var s=Visible(value.Normalize(NormalizationForm.FormKC)).Trim();
        if(s.Length<min||s.Length>max)throw new AppError(400,$"Metin {min}–{max} karakter olmalı.");
        // Emoji may keep their joiner, but it must not hide a link or a word from the checks.
        var plain=s.Replace("\u200d","");
        if(plain.Any(c=>char.IsControl(c)&&c!='\n'&&c!='\t')||Links().IsMatch(plain))throw new AppError(400,"Bağlantı, HTML veya kişisel iletişim bilgisi paylaşma.");
        // Whole tokens after Unicode normalization; reports and moderators still handle what slips through.
        if(Profane(plain))throw new AppError(400,"Bu metin topluluk kurallarına uygun değil.");return s;
    }
    // Zero-width, direction-override and blank filler characters let text look different from what is checked.
    static string Visible(string value)=>string.Concat(value.Where(c=>c=='\u200d'||(CharUnicodeInfo.GetUnicodeCategory(c)!=UnicodeCategory.Format&&c is not('\u115f' or '\u1160' or '\u3164' or '\uffa0' or '\u2800'))));
    [GeneratedRegex(@"https?://|www\.|<[^>]+>|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\d[\s()-]*){10,}|\b[\w-]+\.(?:com|org|xyz|info|gg|io|ly)\b|\b(?:t|wa)\.me/|\b[\w-]+\.[a-z]{2,6}/\w",RegexOptions.IgnoreCase|RegexOptions.CultureInvariant)]
    private static partial Regex Links();
    // Whole words plus stems that do not start ordinary Turkish/English words (no "sik"/"got"/"pic": they collide with "sık", "sıkıştır", English "got"/"pic").
    static readonly HashSet<string> Words=["amk","aq","amq","ibne","gotu","yarak","sikik","sikim","kahpe","gavat","fuck","shit","bitch","cunt","nigger","nigga"];
    static readonly string[] Stems=["orospu","siktir","sikey","sikerim","sikiyim","sikicem","sikeceg","amina","amcik","yarrak","yarag","pezeven","serefsiz","kaltak","gotver","gotlek","ibneli","fuck","motherfuck","bullshit","bitches"];
    public static bool Profane(string text)
    {
        // Letters repeated for emphasis ("siiiktir") and separators inside a word ("s.i.k.t.i.r") are folded.
        var folded=Regex.Replace(Normalize(text),@"(?<=[a-z])[._*\-]+(?=[a-z])","");
        folded=Regex.Replace(folded,@"([a-z])\1{2,}","$1");
        foreach(System.Text.RegularExpressions.Match m in Regex.Matches(folded,"[a-z]+"))
        {
            var w=m.Value;
            if(Words.Contains(w)||Stems.Any(x=>w.StartsWith(x,StringComparison.Ordinal)))return true;
        }
        return false;
    }
    public static async Task Limit(NpgsqlConnection db,string user,string table,int limit,CancellationToken ct)
    {
        // Table names are compile-time call-site constants, never request input.
        var column=table=="community_reports"?"actor":"author";
        var count=await Database.Query(db,$"SELECT count(*) AS n FROM hotcollect.{table} WHERE {column}=@u AND created_at>now()-interval '1 hour'",ct,("u",user));
        if((long)count[0]["n"]!>=limit)throw new AppError(429,"Biraz ara verip yeniden dene.");
    }
    public static async Task Notice(NpgsqlConnection db,string user,string kind,Guid target,string message,CancellationToken ct,Guid? content=null,string? garage=null,Guid? list=null)
    {
        var category=kind is "vote" or "follow"?"social":kind=="response"?"responses":kind.StartsWith("account.",StringComparison.Ordinal)?"account":"moderation";
        await Database.Execute(db,"INSERT INTO hotcollect.community_notices(id,user_id,kind,target,message,content_id,garage_user,list_id) SELECT @id,@u,@k,@t,@m,@content,@garage,@list WHERE EXISTS(SELECT 1 FROM hotcollect.garages WHERE user_id=@u AND social_notifications AND coalesce((notification_preferences->>@category)::boolean,true)) ON CONFLICT DO NOTHING",ct,("id",Guid.NewGuid()),("u",user),("k",kind),("t",target),("m",message),("content",content),("garage",garage),("list",list),("category",category));
    }
}
