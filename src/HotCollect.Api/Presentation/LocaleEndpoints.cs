using System.Text;
using HotCollect.Application;
namespace HotCollect.Presentation;
public static class LocaleEndpoints
{
    public static bool IsAppPath(PathString path)=>path.Value?.TrimEnd('/') is "/tr/app" or "/en/app";
    public static string AppHtml(string html,string culture)
    {
        var lang=LocaleService.Normalize(culture)=="tr-TR"?"tr":"en";
        html=System.Text.RegularExpressions.Regex.Replace(html,"<html[^>]*>","<html lang=\""+(lang=="tr"?"tr-TR":"en-US")+"\">");
        html=html.Replace("href=\"/manifest.webmanifest\"","href=\"/"+lang+"/manifest.webmanifest\"");
        html=System.Text.RegularExpressions.Regex.Replace(html,"<title>.*?</title>","<title>"+System.Net.WebUtility.HtmlEncode(LocaleText.Message("HotCollect · Dijital garajın",culture))+"</title>");
        return System.Text.RegularExpressions.Regex.Replace(html,"(?<=name=\"description\"\\s+content=\")[^\"]*",System.Net.WebUtility.HtmlEncode(LocaleText.Message("Model araç koleksiyonunu kaydet, katalogda ara ve koleksiyoncularla paylaş.",culture)));
    }
    public static void MapLocalePages(this WebApplication app)
    {
        foreach(var lang in new[]{"tr","en"})
        {
            app.MapGet("/"+lang+"/app",async(HttpContext c,IWebHostEnvironment env,CancellationToken ct)=>{
                c.Response.Headers.CacheControl="no-store";c.Response.Headers["X-Robots-Tag"]="noindex";
                var file=Path.Combine(env.WebRootPath,"index.html");
                if(!File.Exists(file))return Results.NotFound();
                var html=await File.ReadAllTextAsync(file,ct);
                html=AppHtml(html,lang=="tr"?"tr-TR":"en-US");
                return Results.Content(html,"text/html; charset=utf-8",Encoding.UTF8);
            });
            app.MapGet("/"+lang+"/manifest.webmanifest",async(HttpContext c,IWebHostEnvironment env,CancellationToken ct)=>{
                var path=Path.Combine(env.WebRootPath,"manifest.webmanifest");if(!File.Exists(path))return Results.NotFound();
                var document=System.Text.Json.Nodes.JsonNode.Parse(await File.ReadAllTextAsync(path,ct))!;
                document["lang"]=lang=="tr"?"tr-TR":"en-US";document["start_url"]="/"+lang+"/app";
                document["description"]=LocaleText.Message("Model araç koleksiyonunu kaydet, katalogda ara ve koleksiyoncularla paylaş.",lang=="tr"?"tr-TR":"en-US");
                c.Response.Headers.CacheControl="public, max-age=3600";
                return Results.Content(document.ToJsonString(),"application/manifest+json; charset=utf-8",Encoding.UTF8);
            });
            // Existing public canonical URLs and backlinks stay valid.
            app.MapGet("/"+lang+"/catalog",(HttpContext c)=>Results.Redirect("/"+lang+"/cars"+c.Request.QueryString,permanent:true));
            app.MapGet("/"+lang+"/vehicles/{slug}",(string slug,HttpContext c)=>Results.Redirect("/"+lang+"/cars/"+Uri.EscapeDataString(slug)+c.Request.QueryString,permanent:true));
        }
    }
}
