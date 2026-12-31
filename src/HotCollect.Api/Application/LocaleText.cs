using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
namespace HotCollect.Application;

// Only server-owned message templates are translated. Captured names, notes and catalogue fields stay intact.
public static class LocaleText
{
    static readonly Dictionary<string,string> English = Read("en-US");
    static readonly (string Source, string Target, Regex Pattern, string[] Tokens)[] Templates = English
        .Where(x => x.Key.Contains("{{p"))
        .OrderByDescending(x => x.Key.Length)
        .Select(x => {
            var tokens = Regex.Matches(x.Key, @"\{\{p[0-9]+\}\}").Select(m => m.Value).ToArray();
            var pattern = Regex.Escape(x.Key);
            foreach (var token in tokens.Distinct()) pattern = pattern.Replace(Regex.Escape(token), "(.*?)");
            return (x.Key, x.Value, new Regex("\\A" + pattern + "\\z", RegexOptions.Singleline | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(30)), tokens);
        }).ToArray();
    static Dictionary<string,string> Read(string language)
    {
        using var stream = typeof(LocaleText).Assembly.GetManifestResourceStream("HotCollect.Localization."+language+".json");
        return stream is null ? [] : JsonSerializer.Deserialize<Dictionary<string,string>>(stream) ?? [];
    }
    public static string Key(string value)
    {
        uint hash=2166136261;
        foreach(var c in value) { hash ^= c; hash=unchecked(hash*16777619); }
        return "m_"+hash.ToString("x8",CultureInfo.InvariantCulture);
    }
    static (string Source, string Text) Resolve(string source)
    {
        if(English.TryGetValue(source,out var direct)) return (source,direct);
        if(source.Length > 8000) return (source,source);
        foreach(var prefix in English.Where(x=>x.Key.Length>=12 && x.Key.EndsWith(": ")).OrderByDescending(x=>x.Key.Length))
            if(source.StartsWith(prefix.Key,StringComparison.Ordinal))return (prefix.Key,prefix.Value + source[prefix.Key.Length..]);
        foreach(var template in Templates)
        {
            Match match;
            try { match=template.Pattern.Match(source); } catch(RegexMatchTimeoutException) { continue; }
            if(!match.Success) continue;
            var text=template.Target;
            // One replacement pass: captured user content cannot become another template token.
            text=Regex.Replace(text,@"\{\{p[0-9]+\}\}",m => {
                var index=Array.IndexOf(template.Tokens,m.Value);
                return index>=0 ? match.Groups[index+1].Value : m.Value;
            });
            return (template.Source,text);
        }
        return (source,source);
    }
    public static string Message(string source,string? culture=null) =>
        (LocaleService.Normalize(culture??CultureInfo.CurrentUICulture.Name)??"en-US")=="tr-TR" ? source : Resolve(source).Text;
    public static string Error(string source,int status,string? culture=null)
    {
        var translated=Message(source,culture);
        if(translated==source && (LocaleService.Normalize(culture??CultureInfo.CurrentUICulture.Name)??"en-US")=="en-US" && source.Any(c=>"çğıöşüÇĞİÖŞÜ".Contains(c)))
            return status==401?"Sign in to continue.":status==403?"You do not have permission to perform this action.":status==404?"The requested item was not found.":status==409?"This item changed. Refresh and try again.":status==429?"The usage limit has been reached. Please try again later.":status>=500?"The request could not be completed. Please try again.":"Please check the submitted information.";
        return translated;
    }
    public static string Code(string source,int status) { var resolved=Resolve(source); return English.ContainsKey(resolved.Source)?Key(resolved.Source):"request_"+status; }
    public static void TranslateRows(IEnumerable<Dictionary<string,object?>> rows,string field="message")
    {
        foreach(var row in rows) if(row.GetValueOrDefault(field) is string message) row[field]=Message(message);
    }
}
