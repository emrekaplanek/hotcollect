using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Application;
using HotCollect.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

[Collection("settings")]
public sealed class LocalizationTests
{
    [Theory]
    [InlineData("tr","tr-TR")][InlineData("en-GB","en-US")][InlineData("en_US","en-US")][InlineData("de-DE",null)]
    public void SupportedCultures(string input,string? expected)=>Assert.Equal(expected,LocaleService.Normalize(input));
    [Fact] public void MessageCodesAndCatalogueNamesAreInvariant()
    {
        Assert.Equal("m_9f0fbc9c",LocaleText.Key("Araç Tara"));
        Assert.Equal("Porsche 911 GT3",LocaleText.Message("Porsche 911 GT3","en-US"));
        Assert.Equal("Talep bulunamadı.",LocaleText.Message("Talep bulunamadı.","tr-TR"));
        Assert.DoesNotContain("bulunamadı",LocaleText.Error("Talep bulunamadı.",404,"en-US"));
        Assert.Equal(LocaleText.Code("Talep bulunamadı.",404),LocaleText.Code("Talep bulunamadı.",404));
    }
    [Fact] public void NotificationPrefixesTranslateWithoutChangingAdminNotes()
    {
        const string source="Doğrulama talebin reddedildi: Keep this exact note: Nissan GT-R {{p0}}";
        var result=LocaleText.Message(source,"en-US");
        Assert.DoesNotContain("Doğrulama",result);
        Assert.EndsWith("Keep this exact note: Nissan GT-R {{p0}}",result);
        Assert.Equal(source,LocaleText.Message(source,"tr-TR"));
    }
    [Theory][InlineData("kırmızı","Red")][InlineData("KIRMIZI","Red")][InlineData("blue","Blue")][InlineData("Porsche",null)]
    public void SearchAliasesDoNotRenameModels(string input,string? color)=>Assert.Equal(color,CatalogTerms.Color(input));
    [PostgresFact] public async Task PreferencesAreOwnedVersionedSharedAcrossClientsAndLocalized()
    {
        using var f=new MvpFactory();using var first=f.Client();using var second=f.Client();using var other=f.Client("locale-other-"+Guid.NewGuid());
        await first.GetAsync("/api/v1/session");await other.GetAsync("/api/v1/session");
        first.DefaultRequestHeaders.Add("X-HotCollect-Locale","en-US");
        var save=await first.PutAsJsonAsync("/api/v1/preferences/locale",new{culture="en-US",version=0});Assert.Equal(HttpStatusCode.OK,save.StatusCode);
        var pref=await second.GetFromJsonAsync<JsonObject>("/api/v1/preferences/locale");Assert.Equal("en-US",(string?)pref!["locale"]);Assert.Equal(1,(int)pref["localeVersion"]!);
        var untouched=await other.GetFromJsonAsync<JsonObject>("/api/v1/preferences/locale");Assert.Null(untouched!["locale"]);
        var conflict=await second.PutAsJsonAsync("/api/v1/preferences/locale",new{culture="tr-TR",version=0});Assert.Equal(HttpStatusCode.Conflict,conflict.StatusCode);
        Assert.Equal("locale_conflict",(string?)(await conflict.Content.ReadFromJsonAsync<JsonObject>())!["code"]);
        var bad=await first.PutAsJsonAsync("/api/v1/preferences/locale",new{culture="fr-FR",version=1});Assert.Equal(HttpStatusCode.BadRequest,bad.StatusCode);
        var en=await bad.Content.ReadFromJsonAsync<JsonObject>();Assert.Equal("unsupported_locale",(string?)en!["code"]);Assert.DoesNotContain("Desteklenmeyen",(string)en["error"]!);
        first.DefaultRequestHeaders.Remove("X-HotCollect-Locale");first.DefaultRequestHeaders.Add("X-HotCollect-Locale","tr-TR");
        bad=await first.PutAsJsonAsync("/api/v1/preferences/locale",new{culture="fr-FR",version=1});Assert.Equal("Desteklenmeyen dil.",(string?)(await bad.Content.ReadFromJsonAsync<JsonObject>())!["error"]);
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task AdminContentEnforcesPermissionsFallbackAndConcurrency()
    {
        using var f=new MvpFactory();using var member=f.Client();using var admin=f.Client(admin:true);
        await member.GetAsync("/api/v1/session");await admin.GetAsync("/api/v1/session");
        var key="locale-test-"+Guid.NewGuid();var input=new{kind="color",key,culture="en-US",title="Test color",description="",version=0};
        Assert.Equal(HttpStatusCode.Forbidden,(await member.PutAsJsonAsync("/api/v1/admin/localization",input)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await admin.PutAsJsonAsync("/api/v1/admin/localization",input)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/admin/localization",input)).StatusCode);
        var page=await member.GetFromJsonAsync<JsonObject>("/api/v1/localization/content?culture=tr-TR&kind=color");
        Assert.Contains(page!["items"]!.AsArray(),r=>(string?)r!["key"]==key&&(string?)r["title"]=="Test color");
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task AcceptLanguageWorksWithoutASavedPreferenceAndPublicAliasesRemainPermanent()
    {
        using var f=new MvpFactory();using var user=f.Client();await user.GetAsync("/api/v1/session");
        user.DefaultRequestHeaders.AcceptLanguage.ParseAdd("tr-TR");
        var bad=await user.PutAsJsonAsync("/api/v1/preferences/locale",new{culture="fr-FR"});
        Assert.Equal("Desteklenmeyen dil.",(string?)(await bad.Content.ReadFromJsonAsync<JsonObject>())!["error"]);
        using var guest=f.CreateClient(new(){AllowAutoRedirect=false});
        var redirect=await guest.GetAsync("/en/catalog?q=test");Assert.Equal(HttpStatusCode.MovedPermanently,redirect.StatusCode);Assert.Equal("/en/cars?q=test",redirect.Headers.Location?.OriginalString);
    }
    [PostgresFact] public async Task TranslatedColorSearchReturnsTheSamePermanentVariantIds()
    {
        using var f=new MvpFactory();using var user=f.Client();
        var tr=await user.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=k%C4%B1rm%C4%B1z%C4%B1&sort=name&pageSize=20");
        var en=await user.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=Red&sort=name&pageSize=20");
        Assert.Equal((int)en!["total"]!,(int)tr!["total"]!);
        Assert.NotEmpty(en["items"]!.AsArray());
        foreach(var field in new[]{"title","series_name","sku","oem"})Assert.Equal(en["items"]![0]!["catalog"]![field]?.ToJsonString(),tr["items"]![0]!["catalog"]![field]?.ToJsonString());
        Assert.Equal(en["items"]!.AsArray().Select(x=>(string?)x!["variant_id"]),tr["items"]!.AsArray().Select(x=>(string?)x!["variant_id"]));
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task StoredNotificationsAreTranslatedAtReadTimeWithoutRewritingHistory()
    {
        using var f=new MvpFactory();using var user=f.Client();await user.GetAsync("/api/v1/session");
        using var scope=f.Services.CreateScope();var database=scope.ServiceProvider.GetRequiredService<Database>();
        await using var db=await database.Open(default);
        const string original="Doğrulama talebin sonuçlandı: Exact admin note — Porsche";
        await Database.Execute(db,"INSERT INTO hotcollect.notifications(id,user_id,message) VALUES(@id,@u,@m)",default,("id",Guid.NewGuid()),("u",f.UserId),("m",original));
        user.DefaultRequestHeaders.Add("X-HotCollect-Locale","en-US");
        var en=await user.GetFromJsonAsync<JsonArray>("/api/v1/notifications");Assert.Contains(en!,x=>((string?)x!["message"])?.StartsWith("Your verification request has been resolved: Exact admin note") is true);
        user.DefaultRequestHeaders.Remove("X-HotCollect-Locale");user.DefaultRequestHeaders.Add("X-HotCollect-Locale","tr-TR");
        var tr=await user.GetFromJsonAsync<JsonArray>("/api/v1/notifications");Assert.Contains(tr!,x=>(string?)x!["message"]==original);
        Assert.Equal(original,(string)(await Database.Query(db,"SELECT message FROM hotcollect.notifications WHERE user_id=@u",default,("u",f.UserId)))[0]["message"]!);
    }
    [PostgresFact] public async Task LocalizedAppDocumentsAndManifestUseTheUrlLanguageAndStayOutOfSearch()
    {
        using var f=new MvpFactory();using var guest=f.CreateClient(new(){AllowAutoRedirect=false});
        var environment=f.Services.GetRequiredService<Microsoft.AspNetCore.Hosting.IWebHostEnvironment>();
        var previous=environment.WebRootPath;var directory=Path.Combine(Path.GetTempPath(),"hc-locale-pages-"+Guid.NewGuid());Directory.CreateDirectory(directory);environment.WebRootPath=directory;
        try {
            await File.WriteAllTextAsync(Path.Combine(directory,"index.html"),"<html lang=\"en\"><head><title>fallback</title><meta name=\"description\" content=\"fallback\"><link rel=\"manifest\" href=\"/manifest.webmanifest\"></head><body></body></html>");
            await File.WriteAllTextAsync(Path.Combine(directory,"manifest.webmanifest"),"{\"id\":\"/\",\"name\":\"HotCollect\"}");
            foreach(var lang in new[]{"tr","en"}) {
                var response=await guest.GetAsync("/"+lang+"/app");Assert.Equal(HttpStatusCode.OK,response.StatusCode);Assert.Equal("noindex",response.Headers.GetValues("X-Robots-Tag").Single());
                var html=await response.Content.ReadAsStringAsync();Assert.Contains("lang=\""+(lang=="tr"?"tr-TR":"en-US")+"\"",html);Assert.Contains(lang=="tr"?"Dijital garajın":"Your digital garage",System.Net.WebUtility.HtmlDecode(html));Assert.DoesNotContain("fallback",html);
                var manifest=await guest.GetFromJsonAsync<JsonObject>("/"+lang+"/manifest.webmanifest");Assert.Equal("/"+lang+"/app",(string?)manifest!["start_url"]);Assert.Equal("/",(string?)manifest["id"]);
            }
        } finally {environment.WebRootPath=previous;Directory.Delete(directory,true);}
    }
    [PostgresFact] public async Task DownloadInstructionsFollowTheRequestLanguageWithoutChangingThePackageAddress()
    {
        using var factory=new MvpFactory();using var guest=factory.CreateClient();
        guest.DefaultRequestHeaders.AcceptLanguage.ParseAdd("en-US");
        var en=await guest.GetStringAsync("/indir");Assert.Contains("Download the Android app",en);Assert.Contains("lang=\"en\"",en);
        guest.DefaultRequestHeaders.AcceptLanguage.Clear();guest.DefaultRequestHeaders.AcceptLanguage.ParseAdd("tr-TR");
        var tr=System.Net.WebUtility.HtmlDecode(await guest.GetStringAsync("/indir"));Assert.Contains("Android uygulamasını indir",tr);Assert.Contains("lang=\"tr\"",tr);
        Assert.Contains("/downloads/hotcollect.apk",en);Assert.Contains("/downloads/hotcollect.apk",tr);
    }
    [PostgresFact] public async Task RejectedRequestsKeepAStableCodeAndLocalizedMessage()
    {
        using var root=new MvpFactory();using var limited=root.WithWebHostBuilder(b=>b.UseSetting("RateLimits:AnonymousPerMinute","1"));
        using var guest=limited.CreateClient();guest.DefaultRequestHeaders.AcceptLanguage.ParseAdd("en-US");
        Assert.Equal(HttpStatusCode.OK,(await guest.GetAsync("/api/v1/session")).StatusCode);
        var en=await guest.GetAsync("/api/v1/session");Assert.Equal(HttpStatusCode.TooManyRequests,en.StatusCode);
        var body=await en.Content.ReadFromJsonAsync<JsonObject>();Assert.Equal("rate_limited",(string?)body!["code"]);Assert.Equal("Too many requests. Try again shortly.",(string?)body["error"]);
        guest.DefaultRequestHeaders.AcceptLanguage.Clear();guest.DefaultRequestHeaders.AcceptLanguage.ParseAdd("tr-TR");
        var rejected=await guest.GetAsync("/api/v1/session");Assert.Equal(HttpStatusCode.TooManyRequests,rejected.StatusCode);
        var tr=await rejected.Content.ReadFromJsonAsync<JsonObject>();Assert.Equal("rate_limited",(string?)tr!["code"]);Assert.Equal("Çok fazla istek gönderildi. Biraz sonra tekrar dene.",(string?)tr["error"]);
    }
}
