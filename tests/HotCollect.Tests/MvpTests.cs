using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Npgsql;
using SkiaSharp;
using Xunit;

public sealed class PostgresFactAttribute : FactAttribute
{
    public PostgresFactAttribute() { if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION"))) Skip = "HOTCOLLECT_TEST_CONNECTION gerekli; production veritabanı kullanılmaz."; }
}
public sealed class FakeAnalyzer : IVehicleAnalyzer
{
    public int Calls;
    public Exception? Error;
    public AiAnalysis Result = new(new Features { ProductCode = "CFH97", ModelName = "'68 COPO Camaro", Color = "Purple", ModerationResult = new("Inconclusive", true, null, true, []) }, false, "fake-test", 10);
    public async Task<AiAnalysis> Analyze(ScanImage[] i, string t, JsonElement? e, CancellationToken ct) { Interlocked.Increment(ref Calls); await Task.Delay(40, ct); if (Error is not null) throw Error; return Result; }
}
public sealed class MvpFactory : WebApplicationFactory<Program>
{
    public readonly FakeAnalyzer Analyzer = new();
    public readonly string UserId = "test-" + Guid.NewGuid();
    readonly string directory = Path.Combine(Path.GetTempPath(), "hc-mvp-" + Guid.NewGuid());
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        var connection = Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")!;
        if (new NpgsqlConnectionStringBuilder(connection).Database != "hotmigrator_test") throw new InvalidOperationException("Testler yalnız hotmigrator_test üzerinde çalışır.");
        builder.UseEnvironment("Testing");
        // Backend CI runs independently of Vite. Give each server its own source HTML,
        // rather than depending on an ignored wwwroot left behind by a local web build.
        var client = Path.GetFullPath(Path.Combine(builder.GetSetting(WebHostDefaults.ContentRootKey)!, "..", "..", "client"));
        var web = Path.Combine(directory, "wwwroot"); Directory.CreateDirectory(web);
        File.Copy(Path.Combine(client, "index.html"), Path.Combine(web, "index.html"), true);
        File.Copy(Path.Combine(client, "public", "privacy.html"), Path.Combine(web, "privacy.html"), true);
        builder.UseWebRoot(web);
        builder.UseSetting("ConnectionStrings:Catalog", connection); builder.UseSetting("Database:AutoMigrate", "true"); builder.UseSetting("DataDirectory", directory);
        builder.ConfigureServices(s => { s.AddAuthentication(o => { o.DefaultAuthenticateScheme = "Test"; o.DefaultChallengeScheme = "Test"; }).AddScheme<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions, MvpAuth>("Test", _ => { }); s.RemoveAll<IVehicleAnalyzer>(); s.AddSingleton<IVehicleAnalyzer>(Analyzer); });
    }
    public HttpClient Client(string? user = null, bool admin = false)
    { var c = CreateClient(); c.DefaultRequestHeaders.Add("Test-User", user ?? UserId); if (admin) c.DefaultRequestHeaders.Add("Test-Admin", "1"); c.DefaultRequestHeaders.Add("X-HotCollect", "1"); return c; }
    protected override void Dispose(bool disposing) { base.Dispose(disposing); if (Directory.Exists(directory)) Directory.Delete(directory,true); }
}
public sealed class MvpAuth(Microsoft.Extensions.Options.IOptionsMonitor<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions> o, Microsoft.Extensions.Logging.ILoggerFactory l, System.Text.Encodings.Web.UrlEncoder e) : Microsoft.AspNetCore.Authentication.AuthenticationHandler<Microsoft.AspNetCore.Authentication.AuthenticationSchemeOptions>(o,l,e)
{
    protected override Task<Microsoft.AspNetCore.Authentication.AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Headers.TryGetValue("Test-User",out var user)) return Task.FromResult(Microsoft.AspNetCore.Authentication.AuthenticateResult.NoResult());
        var claims = new List<System.Security.Claims.Claim> { new(System.Security.Claims.ClaimTypes.NameIdentifier,user.ToString()) };
        if (Request.Headers.TryGetValue("Test-Name",out var name)) claims.Add(new(System.Security.Claims.ClaimTypes.Name,name.ToString()));
        if (Request.Headers.TryGetValue("Test-Email",out var email)) claims.Add(new(System.Security.Claims.ClaimTypes.Email,email.ToString()));
        if (Request.Headers.ContainsKey("Test-Admin")) claims.Add(new(System.Security.Claims.ClaimTypes.Role,"Admin"));
        return Task.FromResult(Microsoft.AspNetCore.Authentication.AuthenticateResult.Success(new(new(new System.Security.Claims.ClaimsIdentity(claims,"Test")),"Test")));
    }
}
public class MvpTests
{
    public static ScanImage Image()
    { using var bitmap = new SKBitmap(300,200);bitmap.Erase(new SKColor(80,100,120));using var image=SKImage.FromBitmap(bitmap);using var encoded=image.Encode(SKEncodedImageFormat.Jpeg,85);return new("image/jpeg",Convert.ToBase64String(encoded.ToArray())); }
    static async Task<Guid> Variant(HttpClient c,string sku="CFH97")
    { var data = await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q="+sku); return Guid.Parse((string)data!["items"]![0]!["variant_id"]!); }
    static async Task<Guid> Wishlist(HttpClient c)
    { var data=await c.GetFromJsonAsync<JsonArray>("/api/v1/lists"); return Guid.Parse((string)data!.Single(l=>(string?)l!["kind"]=="wishlist")!["id"]!); }
    [Fact] public void MatcherDoesNotConfuseSameSkuDifferentWheels()
    {
        var cfg=new ConfigurationBuilder().Build(); var f=new Features{ProductCode="CFH97",WheelType="MC5"};
        var one=CatalogMatcher.Score(f,JsonSerializer.SerializeToElement(new{sku="CFH97",wheel_types="MC5"}),cfg);
        var two=CatalogMatcher.Score(f,JsonSerializer.SerializeToElement(new{sku="CFH97",wheel_types="PR5"}),cfg);
        Assert.True(one.Score>two.Score);Assert.Equal(35,two.Score);Assert.Contains("Jant aynı",one.Reasons);
    }
    [Fact] public async Task FakeImageAndOversizedDimensionsRejected()
    {
        await Assert.ThrowsAsync<AppError>(()=>ImageProcessor.Clean(new("image/png",Convert.ToBase64String(new byte[500])),default));
        using var bitmap=new SKBitmap(100,100);using var image=SKImage.FromBitmap(bitmap);using var encoded=image.Encode(SKEncodedImageFormat.Jpeg,85);using var stream=new MemoryStream(encoded.ToArray());
        await Assert.ThrowsAsync<AppError>(()=>ImageProcessor.Clean(new("image/jpeg",Convert.ToBase64String(stream.ToArray())),default));
    }
    [Fact] public async Task ExifRemovedAndMimeMismatchRejected()
    {
        var original=Image();var input=Convert.FromBase64String(original.Data);
        // Insert a valid JPEG APP1 segment containing synthetic EXIF metadata.
        var marker=System.Text.Encoding.ASCII.GetBytes("Exif\0\0Private Name GPS");
        var bytesWithMetadata=new byte[input.Length+marker.Length+4];input.AsSpan(0,2).CopyTo(bytesWithMetadata);bytesWithMetadata[2]=0xff;bytesWithMetadata[3]=0xe1;bytesWithMetadata[4]=0;bytesWithMetadata[5]=(byte)(marker.Length+2);marker.CopyTo(bytesWithMetadata,6);input.AsSpan(2).CopyTo(bytesWithMetadata.AsSpan(marker.Length+6));
        var bytes=await ImageProcessor.Clean(new("image/jpeg",Convert.ToBase64String(bytesWithMetadata)),default);
        Assert.DoesNotContain("Private Name",System.Text.Encoding.ASCII.GetString(bytes));using var stream=new MemoryStream(input);
        await Assert.ThrowsAsync<AppError>(()=>ImageProcessor.Clean(new("image/png",Convert.ToBase64String(stream.ToArray())),default));
    }
    [Fact] public void IncompleteAiResponseRejected() => Assert.Throws<JsonException>(()=>GeminiAnalyzer.Validate(new Features()));
    [PostgresFact] public async Task CatalogPreservesKnownVariantsAndNullFields()
    {
        using var f=new MvpFactory();using var c=f.Client();var data=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97");
        Assert.Equal(2,data!["items"]!.AsArray().Count);Assert.Equal(2,data["items"]!.AsArray().Select(i=>(string)i!["variant_id"]!).Distinct().Count());
        var hyx=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=HYX26&year=2025");var catalog=hyx!["items"]![0]!["catalog"]!;Assert.Null(catalog["mainline_index"]);Assert.Equal("2/10",(string)catalog["series_index"]!);Assert.Null(catalog["images"]);
        var scales=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=HWT05");Assert.Equal("1/43",(string)scales!["items"]![0]!["catalog"]!["scale"]!);
    }
    [PostgresFact] public async Task CatalogPaginationAndFiltersAreServerSide()
    {
        using var f=new MvpFactory();using var c=f.Client();var data=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?year=2025&brand=Chevrolet&pageSize=2");Assert.Equal(2,data!["items"]!.AsArray().Count);Assert.All(data["items"]!.AsArray(),i=>{Assert.Equal(2025,(int)i!["catalog"]!["release_year"]!);Assert.Equal("Chevrolet",(string)i["catalog"]!["oem"]!);});
        Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync("/api/v1/catalog?pageSize=10000")).StatusCode);
        // Several values of one facet match any of them.
        async Task<int> Total(string query)=>(int)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=10&"+query))!["total"]!;
        var both=await Total("brand=Chevrolet%7CFord&year=2024%7C2025");
        Assert.Equal(await Total("brand=Chevrolet&year=2024")+await Total("brand=Chevrolet&year=2025")+await Total("brand=Ford&year=2024")+await Total("brand=Ford&year=2025"),both);
        Assert.True(both>await Total("brand=Chevrolet&year=2025"));
        var mixed=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=50&brand=Chevrolet%7CFord&year=2025");
        Assert.All(mixed!["items"]!.AsArray(),i=>Assert.Contains((string)i!["catalog"]!["oem"]!,new[]{"Chevrolet","Ford"}));
        Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync("/api/v1/catalog?year=2025%7Cabc")).StatusCode);
        // Random order: the same seed repeats the shuffle across pages, another seed changes it.
        async Task<string> Ids(string query)=>string.Join(",",(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?sort=random&pageSize=20&"+query))!["items"]!.AsArray().Select(i=>(string)i!["variant_id"]!));
        Assert.Equal(await Ids("seed=abc"),await Ids("seed=abc"));
        Assert.NotEqual(await Ids("seed=abc"),await Ids("seed=xyz"));
        Assert.NotEqual(await Ids("seed=abc&page=1"),await Ids("seed=abc&page=2"));
        Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync("/api/v1/catalog?sort=random")).StatusCode);
    }
    [PostgresFact] public async Task ConcurrentAddsCreateOneRootAndCopyMustBeExplicit()
    {
        using var f=new MvpFactory();using var c=f.Client();var v=await Variant(c);var body=new CollectionInput(v,new());var results=await Task.WhenAll(Enumerable.Range(0,6).Select(_=>c.PostAsJsonAsync("/api/v1/collection",body)));
        Assert.Single(results,r=>r.StatusCode==HttpStatusCode.OK);Assert.Equal(5,results.Count(r=>r.StatusCode==HttpStatusCode.Conflict));
        Assert.Equal(HttpStatusCode.OK,(await c.PostAsJsonAsync("/api/v1/collection",body with{AddCopy=true,Instance=new(Packaging:"Loose",Condition:"Worn")})).StatusCode);
        var collection=await c.GetFromJsonAsync<JsonObject>("/api/v1/collection");Assert.Single(collection!["items"]!.AsArray());Assert.Equal(2,(int)collection["items"]![0]!["quantity"]!);
        var instances=await c.GetFromJsonAsync<JsonArray>("/api/v1/collection/"+(string)collection["items"]![0]!["id"]!+"/instances");Assert.Equal(2,instances!.Count);Assert.Contains(instances,i=>(string)i!["packaging"]! == "Loose");
        var detail=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v);Assert.True((bool)detail!["owned"]!);Assert.Equal(2,(int)detail["owned_copies"]!);
        using var other=f.Client(f.UserId+"-other");var foreign=await other.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v);Assert.False((bool)foreign!["owned"]!);Assert.Equal(0,(int)foreign["owned_copies"]!);
    }
    [PostgresFact] public async Task ListsAreIdempotentAndOwnershipIsEnforced()
    {
        using var f=new MvpFactory();using var a=f.Client();using var b=f.Client(f.UserId+"-other");var list=await Wishlist(a);var v=await Variant(a);
        await Task.WhenAll(Enumerable.Range(0,5).Select(_=>a.PostAsJsonAsync($"/api/v1/lists/{list}/items",new VariantInput(v))));
        var items=await a.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{list}/items");Assert.Single(items!["items"]!.AsArray());
        Assert.Equal(HttpStatusCode.NotFound,(await b.GetAsync($"/api/v1/lists/{list}/items")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await b.PostAsJsonAsync($"/api/v1/lists/{list}/items",new VariantInput(v))).StatusCode);
        Assert.Equal(3,(await a.GetFromJsonAsync<JsonArray>("/api/v1/lists"))!.Count);
        var duplicate=await a.PostAsJsonAsync("/api/v1/lists",new ListInput("Porsche Koleksiyonum","Özel seçki"));Assert.Equal(HttpStatusCode.OK,duplicate.StatusCode);
    }
    [PostgresFact] public async Task CollectionRarityFilterBacksTheRareVehicleCard()
    {
        using var f=new MvpFactory();using var c=f.Client();var v=await Variant(c);
        (await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(v,new()))).EnsureSuccessStatusCode();
        var all=(await c.GetFromJsonAsync<JsonObject>("/api/v1/collection"))!["items"]!.AsArray();Assert.NotEmpty(all);
        foreach(var r in new[]{"rare","Treasure Hunt","Super Treasure Hunt"})
            Assert.All((await c.GetFromJsonAsync<JsonObject>("/api/v1/collection?rarity="+Uri.EscapeDataString(r)))!["items"]!.AsArray(),i=>Assert.Contains((string?)i!["catalog"]!["rarity"],new[]{"Treasure Hunt","Super Treasure Hunt"}));
        Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync("/api/v1/collection?rarity="+new string('x',81))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync("/api/v1/collection?packaging=Box")).StatusCode);
    }
    [PostgresFact] public async Task CatalogCollectionAndListsHonourChosenPageSize()
    {
        using var f=new MvpFactory();using var c=f.Client();var w=await Wishlist(c);
        var cat=(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=3"))!["items"]!.AsArray();Assert.Equal(3,cat.Count);
        var big=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=200");Assert.Equal(200,(int)big!["pageSize"]!);
        var vs=cat.Select(i=>Guid.Parse((string)i!["variant_id"]!)).ToArray();
        foreach(var v in vs){(await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(v,new()))).EnsureSuccessStatusCode();(await c.PostAsJsonAsync($"/api/v1/lists/{w}/items",new VariantInput(v))).EnsureSuccessStatusCode();}
        var col=await c.GetFromJsonAsync<JsonObject>("/api/v1/collection?pageSize=2&page=2");Assert.Single(col!["items"]!.AsArray());Assert.Equal(2,(int)col["pageSize"]!);Assert.Equal(3,(int)col["total"]!);
        var list=await c.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{w}/items?pageSize=2");Assert.Equal(2,list!["items"]!.AsArray().Count);Assert.Equal(2,(int)list["pageSize"]!);
        foreach(var url in new[]{"/api/v1/catalog?pageSize=201","/api/v1/collection?pageSize=0","/api/v1/collection?pageSize=201",$"/api/v1/lists/{w}/items?pageSize=500"})
            Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync(url)).StatusCode);
    }
    [PostgresFact] public async Task CollectionFiltersLikeTheCatalogAndOffersOnlyOwnFacets()
    {
        using var f=new MvpFactory();using var c=f.Client();using var o=f.Client(f.UserId+"-other");
        var cat=(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=40"))!["items"]!.AsArray();
        var a=cat.First(i=>!string.IsNullOrEmpty((string?)i!["catalog"]!["oem"]))!;var brand=(string)a["catalog"]!["oem"]!;
        var b=cat.First(i=>(string?)i!["catalog"]!["oem"]!=brand)!;
        foreach(var i in new[]{a,b})(await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(Guid.Parse((string)i["variant_id"]!),new()))).EnsureSuccessStatusCode();
        var items=(await c.GetFromJsonAsync<JsonObject>("/api/v1/collection?brand="+Uri.EscapeDataString(brand)))!["items"]!.AsArray();
        Assert.NotEmpty(items);Assert.All(items,i=>Assert.Equal(brand,(string?)i!["catalog"]!["oem"]));
        var year=a["catalog"]!["release_year"]?.ToString();
        if(year is not null) Assert.All((await c.GetFromJsonAsync<JsonObject>($"/api/v1/collection?brand={Uri.EscapeDataString(brand)}&year={year}"))!["items"]!.AsArray(),i=>Assert.Equal(year,i!["catalog"]!["release_year"]!.ToString()));
        var facets=await c.GetFromJsonAsync<JsonObject>("/api/v1/collection/facets");
        Assert.Contains(facets!["oem"]!.AsArray(),x=>(string?)x!["value"]==brand);
        Assert.Empty((await o.GetFromJsonAsync<JsonObject>("/api/v1/collection/facets"))!["oem"]!.AsArray());
        Assert.Equal(HttpStatusCode.BadRequest,(await c.GetAsync("/api/v1/collection?series="+new string('x',161))).StatusCode);
    }
    [PostgresFact] public async Task CollectionItemsRemoveAndMoveToListsAndBetweenListsAtomically()
    {
        using var f=new MvpFactory();using var c=f.Client();using var o=f.Client(f.UserId+"-other");var v=await Variant(c);var w=await Wishlist(c);
        var other=Guid.Parse((string)(await (await c.PostAsJsonAsync("/api/v1/lists",new ListInput("Taşıma testi","")) ).Content.ReadFromJsonAsync<JsonObject>())!["id"]!);
        async Task<Guid> Add(){var r=await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(v,new()));r.EnsureSuccessStatusCode();return Guid.Parse((string)(await r.Content.ReadFromJsonAsync<JsonObject>())!["id"]!);}
        async Task<int> Owned()=>(await c.GetFromJsonAsync<JsonObject>("/api/v1/collection"))!["items"]!.AsArray().Count(i=>(string?)i!["variant_id"]==v.ToString());
        async Task<int> InList(Guid l)=>(await c.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{l}/items"))!["items"]!.AsArray().Count;
        var id=await Add();
        Assert.Equal(HttpStatusCode.NotFound,(await o.DeleteAsync($"/api/v1/collection/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await c.PostAsJsonAsync($"/api/v1/collection/{id}/move",new MoveInput(Guid.NewGuid()))).StatusCode);
        Assert.Equal(1,await Owned());
        Assert.Equal(HttpStatusCode.NoContent,(await c.DeleteAsync($"/api/v1/collection/{id}")).StatusCode);Assert.Equal(0,await Owned());
        id=await Add();
        Assert.Equal(HttpStatusCode.NoContent,(await c.PostAsJsonAsync($"/api/v1/collection/{id}/move",new MoveInput(w))).StatusCode);
        Assert.Equal(0,await Owned());Assert.Equal(1,await InList(w));
        Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync($"/api/v1/lists/{w}/items/{v}/move",new MoveInput(w))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await o.PostAsJsonAsync($"/api/v1/lists/{w}/items/{v}/move",new MoveInput(other))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await c.PostAsJsonAsync($"/api/v1/lists/{w}/items/{v}/move",new MoveInput(other))).StatusCode);
        Assert.Equal(0,await InList(w));Assert.Equal(1,await InList(other));
        Assert.Equal(HttpStatusCode.NotFound,(await c.PostAsJsonAsync($"/api/v1/lists/{w}/items/{v}/move",new MoveInput(other))).StatusCode);
    }
    [PostgresFact] public async Task WishlistTransferRollsBackOnDuplicateAndKeepsCollectionWhenListDeleted()
    {
        using var f=new MvpFactory();using var c=f.Client();var v=await Variant(c);var l=await Wishlist(c);await c.PostAsJsonAsync($"/api/v1/lists/{l}/items",new VariantInput(v));await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(v,new()));
        Assert.Equal(HttpStatusCode.Conflict,(await c.PostAsJsonAsync($"/api/v1/lists/{l}/purchase",new CollectionInput(v,new()))).StatusCode);
        Assert.Single((await c.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{l}/items"))!["items"]!.AsArray());
        Assert.Equal(HttpStatusCode.OK,(await c.PostAsJsonAsync($"/api/v1/lists/{l}/purchase",new CollectionInput(v,new(),true))).StatusCode);
        Assert.Empty((await c.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{l}/items"))!["items"]!.AsArray());await c.DeleteAsync($"/api/v1/lists/{l}");Assert.Single((await c.GetFromJsonAsync<JsonObject>("/api/v1/collection"))!["items"]!.AsArray());
    }
    [PostgresFact] public async Task StatisticsUseInstancesAndSeparateCurrencies()
    {
        using var f=new MvpFactory();using var c=f.Client();var empty=await c.GetFromJsonAsync<JsonObject>("/api/v1/statistics");Assert.Equal(0,(int)empty!["totals"]!["physical_count"]!);
        var v=await Variant(c);foreach(var i in new[]{new InstanceInput(PurchasePrice:100,Currency:"TRY",PurchaseDate:new(2025,1,1)),new InstanceInput(PurchasePrice:10,Currency:"USD"),new InstanceInput()})await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(v,i,true));
        var data=await c.GetFromJsonAsync<JsonObject>("/api/v1/statistics");Assert.Equal(3,(int)data!["totals"]!["physical_count"]!);Assert.Equal(1,(int)data["totals"]!["variant_count"]!);Assert.Equal(1,(int)data["totals"]!["unpriced"]!);Assert.Equal(2,data["spending"]!.AsArray().Count);Assert.Contains(data["charts"]!["monthly"]!.AsArray(),r=>(string)r!["label"]! == "2025-01");
    }
    [PostgresFact] public async Task RecognitionDeduplicatesAndAdminResolutionNotifiesWithoutAutoCollection()
    {
        using var f=new MvpFactory();using var c=f.Client();using var admin=f.Client(f.UserId+"-admin",true);var body=new RecognitionInput("Loose",[Image()],true);
        var response=await c.PostAsJsonAsync("/api/v1/recognitions",body);Assert.Equal(HttpStatusCode.OK,response.StatusCode);var analysis=await response.Content.ReadFromJsonAsync<JsonObject>();
        await c.PostAsJsonAsync("/api/v1/recognitions",body);Assert.Equal(1,f.Analyzer.Calls);Assert.InRange(analysis!["result"]!["matches"]!.AsArray().Count,1,5);
        var created=await c.PostAsJsonAsync("/api/v1/verifications",new VerificationInput(Guid.Parse((string)analysis["id"]!),"Hiçbiri"));var id=(string)(await created.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        Assert.Equal(HttpStatusCode.Forbidden,(await c.GetAsync("/api/v1/admin/verifications")).StatusCode);
        var v=await Variant(c);Assert.Equal(HttpStatusCode.NoContent,(await admin.PutAsJsonAsync("/api/v1/admin/verifications/"+id,new ReviewInput("Resolved","Katalog çeşidiyle eşleştirildi",v,1))).StatusCode);
        Assert.Single((await c.GetFromJsonAsync<JsonArray>("/api/v1/notifications"))!);Assert.Empty((await c.GetFromJsonAsync<JsonObject>("/api/v1/collection"))!["items"]!.AsArray());var audit=(await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/audit?page=1&pageSize=1"))!;Assert.Single(audit["items"]!.AsArray());Assert.True((long)audit["total"]!>=1);Assert.Equal(1,(int)audit["pageSize"]!);
    }
    [PostgresFact] public async Task AiConsentAndTimeoutFailSafely()
    {
        using var f=new MvpFactory();using var c=f.Client();Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync("/api/v1/recognitions",new RecognitionInput("Carded",[Image()],false))).StatusCode);Assert.Equal(0,f.Analyzer.Calls);
        f.Analyzer.Error=new AppError(504,"Gemini zaman aşımı");Assert.Equal(HttpStatusCode.GatewayTimeout,(await c.PostAsJsonAsync("/api/v1/recognitions",new RecognitionInput("Carded",[Image()],true))).StatusCode);
    }
    [PostgresFact] public async Task PhotoApprovalAwardsExactlyOnePointAndRequiresUserAndAdminConfirmation()
    {
        using var f=new MvpFactory(); using var c=f.Client(); using var other=f.Client(f.UserId+"-other"); using var admin=f.Client(f.UserId+"-admin",true);
        var v=await Variant(c,"HWT05"); var photo=new PhotoInput(v,Image(),true,VariantConfirmed:true);
        Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync("/api/v1/photo-contributions",photo with {Consent=false})).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync("/api/v1/photo-contributions",photo with {VariantConfirmed=false})).StatusCode);
        async Task<string> Submit() { var r=await c.PostAsJsonAsync("/api/v1/photo-contributions",photo);r.EnsureSuccessStatusCode();var data=(await r.Content.ReadFromJsonAsync<JsonObject>())!;Assert.Equal("Pending",(string)data["status"]!);return (string)data["id"]!; }
        async Task<int> Points() => (int)(await c.GetFromJsonAsync<JsonObject>("/api/v1/hot-points"))!["total"]!;
        var id=await Submit();
        try {
            Assert.Equal(0,await Points()); Assert.Equal(0,f.Analyzer.Calls);
            Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/v1/photos/"+id)).StatusCode);
            Assert.Equal(HttpStatusCode.OK,(await admin.GetAsync("/api/v1/photos/"+id)).StatusCode);
            Assert.Equal(HttpStatusCode.Forbidden,(await c.GetAsync("/api/v1/admin/photo-contributions")).StatusCode);
            var review=new PhotoReviewInput("Approved",null,true); var path="/api/v1/admin/photo-contributions/"+id+"/review";
            Assert.Equal(HttpStatusCode.Forbidden,(await c.PutAsJsonAsync(path,review)).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest,(await admin.PutAsJsonAsync(path,review with{Confirmed=false})).StatusCode);
            Assert.Contains((await admin.GetFromJsonAsync<JsonArray>("/api/v1/admin/photo-contributions"))!,p=>(string?)p!["id"]==id);
            var results=await Task.WhenAll(Enumerable.Range(0,4).Select(_=>admin.PutAsJsonAsync(path,review)));
            Assert.Single(results,r=>r.StatusCode==HttpStatusCode.OK);Assert.Equal(3,results.Count(r=>r.StatusCode==HttpStatusCode.Conflict));
            Assert.Equal(1,await Points());Assert.Equal(HttpStatusCode.OK,(await other.GetAsync("/api/v1/photos/"+id)).StatusCode);
            var history=await c.GetFromJsonAsync<JsonObject>("/api/v1/hot-points/history?page=1");
            var reward=Assert.Single(history!["items"]!.AsArray());Assert.Equal(v.ToString(),(string)reward!["variant_id"]!);Assert.Equal(1,(int)reward["points"]!);Assert.False((bool)history["hasMore"]!);
            Assert.Empty((await other.GetFromJsonAsync<JsonObject>("/api/v1/hot-points/history"))!["items"]!.AsArray());
            Assert.Single((await c.GetFromJsonAsync<JsonArray>("/api/v1/notifications"))!);
            Assert.Contains((await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/audit"))!["items"]!.AsArray(),a=>(string?)a!["record_id"]==id && (string?)a["action"]=="photo.review");
            await c.DeleteAsync("/api/v1/photos/"+id);
            id=await Submit();
            var repeat=await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+id+"/review",review);repeat.EnsureSuccessStatusCode();Assert.Equal(0,(int)(await repeat.Content.ReadFromJsonAsync<JsonObject>())!["hotPointsAwarded"]!);Assert.Equal(1,await Points());
            await c.DeleteAsync("/api/v1/photos/"+id); id=await Submit();
            Assert.Equal(HttpStatusCode.BadRequest,(await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+id+"/review",new PhotoReviewInput("Rejected","  "))).StatusCode);
            var rejected=await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+id+"/review",new PhotoReviewInput("Rejected","Yanlış varyant"));rejected.EnsureSuccessStatusCode();Assert.Equal(1,await Points());Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/v1/photos/"+id)).StatusCode);
            id=await Submit();await c.DeleteAsync("/api/v1/photos/"+id);
            Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+id+"/review",review)).StatusCode);
            Assert.Equal(1,await Points());Assert.Equal(0,f.Analyzer.Calls);
        } finally { var own=await c.GetFromJsonAsync<JsonArray>("/api/v1/my-photos");foreach(var p in own!)await c.DeleteAsync("/api/v1/photos/"+(string)p!["id"]!); }
    }
    [PostgresFact] public async Task ApprovedPhotoCanBeReplacedThroughReviewWithOneWaitingContribution()
    {
        using var f=new MvpFactory(); using var c=f.Client(); using var other=f.Client(f.UserId+"-other"); using var admin=f.Client(f.UserId+"-admin",true);
        var v=await Variant(c,"HWT06"); var photo=new PhotoInput(v,Image(),true,VariantConfirmed:true);
        async Task<string> Submit(HttpClient who) { var r=await who.PostAsJsonAsync("/api/v1/photo-contributions",photo);r.EnsureSuccessStatusCode();return (string)(await r.Content.ReadFromJsonAsync<JsonObject>())!["id"]!; }
        var review=new PhotoReviewInput("Approved",null,true);
        var first=await Submit(c);
        try {
            (await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+first+"/review",review)).EnsureSuccessStatusCode();
            Assert.False((bool)(await other.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["contribution_reserved"]!);
            var second=await Submit(other);
            Assert.True((bool)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["contribution_reserved"]!);
            Assert.Equal(HttpStatusCode.Conflict,(await c.PostAsJsonAsync("/api/v1/photo-contributions",photo)).StatusCode);
            // The old photo stays public until the new one is approved.
            Assert.Equal(first,(string)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["photo_id"]!);
            (await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+second+"/review",review)).EnsureSuccessStatusCode();
            Assert.Equal(second,(string)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["photo_id"]!);
            Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/v1/photos/"+first)).StatusCode);
        } finally {
            foreach(var who in new[]{c,other}) foreach(var p in (await who.GetFromJsonAsync<JsonArray>("/api/v1/my-photos"))!) await who.DeleteAsync("/api/v1/photos/"+(string)p!["id"]!);
        }
    }
    [PostgresFact] public async Task AdminReportsShowTheVehicleAndRemovalReasonIsOptional()
    {
        using var f=new MvpFactory(); using var c=f.Client(); using var other=f.Client(f.UserId+"-other"); using var admin=f.Client(f.UserId+"-admin",true);
        var v=await Variant(c,"HWT07");
        var r=await c.PostAsJsonAsync("/api/v1/photo-contributions",new PhotoInput(v,Image(),true,VariantConfirmed:true));r.EnsureSuccessStatusCode();
        var id=(string)(await r.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        try {
            (await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+id+"/review",new PhotoReviewInput("Approved",null,true))).EnsureSuccessStatusCode();
            (await other.PostAsJsonAsync("/api/v1/photos/"+id+"/reports",new ReportInput("WrongVehicle","Görsel uyumsuz"))).EnsureSuccessStatusCode();
            c.DefaultRequestHeaders.Add("Test-Name","Ayşe Koleksiyoncu");other.DefaultRequestHeaders.Add("Test-Name","Mehmet Şikâyetçi");admin.DefaultRequestHeaders.Add("Test-Name","Yönetici");
            await c.GetAsync("/api/v1/lists");await other.GetAsync("/api/v1/lists");await admin.GetAsync("/api/v1/lists");
            var report=(await admin.GetFromJsonAsync<JsonArray>("/api/v1/admin/photo-reports"))!.First(x=>(string?)x!["photo_id"]==id)!;
            Assert.Equal(v.ToString(),(string)report["variant_id"]!);Assert.False(string.IsNullOrEmpty((string?)report["catalog"]!["title"]));
            Assert.Equal("Ayşe Koleksiyoncu",(string?)report["photo_owner_name"]);Assert.Equal("Mehmet Şikâyetçi",(string?)report["reporter_name"]);Assert.Equal("Yönetici",(string?)report["reviewer_name"]);
            Assert.NotNull(report["photo_created_at"]);Assert.NotNull(report["reviewed_at"]);Assert.Null(report["moderation"]);
            var remove=new HttpRequestMessage(HttpMethod.Delete,"/api/v1/admin/photos/"+id){Content=JsonContent.Create(new{reason=(string?)null})};
            Assert.Equal(HttpStatusCode.NoContent,(await admin.SendAsync(remove)).StatusCode);
            Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/v1/photos/"+id)).StatusCode);
            Assert.Contains((await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/audit"))!["items"]!.AsArray(),a=>(string?)a!["record_id"]==id && (string?)a["action"]=="photo.remove" && !string.IsNullOrWhiteSpace((string?)a["reason"]));
        } finally { foreach(var p in (await c.GetFromJsonAsync<JsonArray>("/api/v1/my-photos"))!) await c.DeleteAsync("/api/v1/photos/"+(string)p!["id"]!); }
    }
    [PostgresFact] public async Task CatalogChangeRequestsAreReviewedAndApprovedValuesOverlayTheCatalog()
    {
        using var f=new MvpFactory(); using var c=f.Client(); using var other=f.Client(f.UserId+"-other"); using var admin=f.Client(f.UserId+"-admin",true);
        c.DefaultRequestHeaders.AcceptLanguage.ParseAdd("tr-TR");
        var v=await Variant(c,"BDR64"); var url="/api/v1/catalog/"+v+"/change-requests";
        try {
            var before=(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["catalog"]!;
            Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync(url,new CatalogChangeInput(new(){["photo_id"]="x"}))).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync(url,new CatalogChangeInput(new(){["release_year"]="1850"}))).StatusCode);
            Assert.Equal(HttpStatusCode.BadRequest,(await c.PostAsJsonAsync(url,new CatalogChangeInput(new(){["release_year"]=before["release_year"]!.ToString(),["oem"]=""}))).StatusCode);
            (await c.PostAsJsonAsync(url,new CatalogChangeInput(new(){["release_year"]="2016",["wheel_types"]="PR5",["oem"]=""},"Kartonette yazıyor"))).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.Conflict,(await c.PostAsJsonAsync(url,new CatalogChangeInput(new(){["scale"]="1:64"}))).StatusCode);
            Assert.True((bool)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["change_pending"]!);
            Assert.Equal(HttpStatusCode.Forbidden,(await c.GetAsync("/api/v1/admin/catalog-changes")).StatusCode);
            var pending=(await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/catalog-changes"))!["items"]!.AsArray().First(x=>(string?)x!["variant_id"]==v.ToString())!;
            var changes=pending["changes"]!.AsObject(); Assert.Equal(2,changes.Count); Assert.Equal(2016,(int)changes["release_year"]!["to"]!); Assert.Equal("Kartonette yazıyor",(string?)pending["note"]);
            var id=(string)pending["id"]!;
            Assert.Equal(HttpStatusCode.BadRequest,(await admin.PutAsJsonAsync("/api/v1/admin/catalog-changes/"+id+"/review",new CatalogChangeReviewInput("Rejected"))).StatusCode);
            (await admin.PutAsJsonAsync("/api/v1/admin/catalog-changes/"+id+"/review",new CatalogChangeReviewInput("Approved"))).EnsureSuccessStatusCode();
            Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/admin/catalog-changes/"+id+"/review",new CatalogChangeReviewInput("Approved"))).StatusCode);
            var after=(await other.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!;
            Assert.Equal(2016,(int)after["catalog"]!["release_year"]!); Assert.Equal("PR5",(string?)after["catalog"]!["wheel_types"]); Assert.Equal((string?)before["title"],(string?)after["catalog"]!["title"]);
            Assert.False((bool)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["change_pending"]!);
            Assert.Contains((await c.GetFromJsonAsync<JsonArray>("/api/v1/notifications"))!,n=>((string?)n!["message"])!.Contains("onaylandı"));
            Assert.Contains((await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=BDR64&year=2016"))!["items"]!.AsArray(),x=>(string?)x!["variant_id"]==v.ToString());
            (await c.PostAsJsonAsync(url,new CatalogChangeInput(new(){["scale"]="1:64"}))).EnsureSuccessStatusCode();
            var second=(string)(await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/catalog-changes"))!["items"]!.AsArray().First(x=>(string?)x!["variant_id"]==v.ToString())!["id"]!;
            (await admin.PutAsJsonAsync("/api/v1/admin/catalog-changes/"+second+"/review",new CatalogChangeReviewInput("Rejected","Kaynak yok"))).EnsureSuccessStatusCode();
            Assert.NotEqual("1:64",(string?)(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/"+v))!["catalog"]!["scale"]);
        } finally {
            await using var db=new NpgsqlConnection(Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")); await db.OpenAsync();
            await using var cmd=new NpgsqlCommand("DELETE FROM hotcollect.catalog_corrections WHERE variant_id=@v; DELETE FROM hotcollect.catalog_change_requests WHERE variant_id=@v",db); cmd.Parameters.AddWithValue("v",v); await cmd.ExecuteNonQueryAsync();
        }
    }
    [PostgresFact] public async Task SupplementsStayOnSameRequestAndOldAnalysisRemainsAvailable()
    {
        using var f=new MvpFactory();using var c=f.Client();using var other=f.Client(f.UserId+"-other");
        var analysis=await (await c.PostAsJsonAsync("/api/v1/recognitions",new RecognitionInput("Loose",[Image()],true))).Content.ReadFromJsonAsync<JsonObject>();var a=Guid.Parse((string)analysis!["id"]!);
        var created=await (await c.PostAsJsonAsync("/api/v1/verifications",new VerificationInput(a))).Content.ReadFromJsonAsync<JsonObject>();var id=(string)created!["id"]!;
        Assert.Equal(HttpStatusCode.NoContent,(await c.PostAsJsonAsync($"/api/v1/verifications/{id}/supplements",new SupplementInput(a,"Tabanda farklı bir kod var",1))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await other.PostAsJsonAsync($"/api/v1/verifications/{id}/supplements",new SupplementInput(a,"Yetkisiz",2))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/v1/recognitions/"+a)).StatusCode);
        var detail=await c.GetFromJsonAsync<JsonObject>("/api/v1/verifications/"+id);Assert.Equal(2,(int)detail!["request"]!["version"]!);Assert.Single(detail["analyses"]!.AsArray());Assert.Equal(2,detail["history"]!.AsArray().Count);
    }
    [PostgresFact] public async Task PersonalPhotosAreNotSharedAndConcurrentContributionsAreReserved()
    {
        using var f=new MvpFactory();using var c=f.Client();using var other=f.Client(f.UserId+"-other");var v=await Variant(c,"HYX26");var list=await Wishlist(c);await c.PostAsJsonAsync($"/api/v1/lists/{list}/items",new VariantInput(v));
        var personal=await (await c.PostAsJsonAsync("/api/v1/photos",new PhotoInput(v,Image(),ListId:list))).Content.ReadFromJsonAsync<JsonObject>();var privateId=(string)personal!["id"]!;
        Assert.Equal(HttpStatusCode.OK,(await c.GetAsync("/api/v1/photos/"+privateId)).StatusCode);Assert.Equal(HttpStatusCode.NotFound,(await other.GetAsync("/api/v1/photos/"+privateId)).StatusCode);
        f.Analyzer.Result=new(new Features{ModerationResult=new("Approved",true,true,true,[])},false,"fake",10);
        var contribution=new PhotoInput(v,Image(),true,VariantConfirmed:true);var results=await Task.WhenAll(Enumerable.Range(0,4).Select(_=>c.PostAsJsonAsync("/api/v1/photo-contributions",contribution)));Assert.Single(results,r=>r.StatusCode==HttpStatusCode.OK);Assert.Equal(0,f.Analyzer.Calls);
        var own=await c.GetFromJsonAsync<JsonArray>("/api/v1/my-photos");foreach(var p in own!)await c.DeleteAsync("/api/v1/photos/"+(string)p!["id"]!);
    }
    [Fact] public void AdminCatalogRequiresManufacturerSource()
    {Assert.Throws<AppError>(()=>AdminCatalogService.VerifySource("https://example.com/mattel.com"));Assert.Throws<AppError>(()=>AdminCatalogService.VerifySource("http://mattel.com/test"));AdminCatalogService.VerifySource("https://shop.mattel.com/test");}
    [PostgresFact] public async Task MatcherReturnsAtMostFiveRelevantVariantsAndNoneForUnknownCode()
    {
        using var f=new MvpFactory();using var c=f.Client();f.Analyzer.Result=new(new Features{ProductCode="JHW42",ModerationResult=new("Inconclusive",null,null,null,[])},false,"fake",10);
        var response=await c.PostAsJsonAsync("/api/v1/recognitions",new RecognitionInput("Loose",[Image()],true));Assert.Equal(HttpStatusCode.OK,response.StatusCode);var data=await response.Content.ReadFromJsonAsync<JsonObject>();Assert.Equal(5,data!["result"]!["matches"]!.AsArray().Count);Assert.All(data["result"]!["matches"]!.AsArray(),m=>Assert.Equal("JHW42",(string)m!["catalog"]!["sku"]!));
        f.Analyzer.Result=new(new Features{ProductCode="NOT-IN-ANY-CATALOG",ModerationResult=new("Inconclusive",null,null,null,[])},false,"fake",10);
        var unknown=await (await c.PostAsJsonAsync("/api/v1/recognitions",new RecognitionInput("Carded",[Image()],true))).Content.ReadFromJsonAsync<JsonObject>();Assert.Empty(unknown!["result"]!["matches"]!.AsArray());
    }
    [PostgresFact] public async Task AdminCanFilterAndRelateRequestsWithoutMergingAndRejectsStaleWrites()
    {
        using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client(f.UserId+"-admin",true);
        async Task<Guid> Create(string type,string description)
        {
            var a=await (await user.PostAsJsonAsync("/api/v1/recognitions",new RecognitionInput(type,[Image()],true))).Content.ReadFromJsonAsync<JsonObject>();
            var r=await (await user.PostAsJsonAsync("/api/v1/verifications",new VerificationInput(Guid.Parse((string)a!["id"]!),description))).Content.ReadFromJsonAsync<JsonObject>();return Guid.Parse((string)r!["id"]!);
        }
        var label=Guid.NewGuid().ToString();var one=await Create("Loose","İlişkili deneme "+label);var two=await Create("Carded","İlişkili deneme "+label);
        Assert.Equal(HttpStatusCode.Forbidden,(await user.GetAsync("/api/v1/admin/verifications/options")).StatusCode);
        var options=await admin.GetFromJsonAsync<JsonArray>("/api/v1/admin/verifications/options?q="+label);Assert.Equal(2,options!.Count);
        var input=new ReviewInput("InReview","Birbirinden ayrı çeşit olasılıkları inceleniyor.",null,1,two);
        Assert.Equal(HttpStatusCode.NoContent,(await admin.PutAsJsonAsync("/api/v1/admin/verifications/"+one,input)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/admin/verifications/"+one,input)).StatusCode);
        var detail=await admin.GetFromJsonAsync<JsonObject>("/api/v1/admin/verifications/"+one);Assert.Equal(two.ToString(),(string)detail!["request"]!["related_id"]!);
        var filtered=await user.GetFromJsonAsync<JsonArray>("/api/v1/verifications?status=InReview");Assert.Single(filtered!);Assert.Equal(one.ToString(),(string)filtered![0]!["id"]!);
        var pending=await user.GetFromJsonAsync<JsonArray>("/api/v1/verifications?status=Pending");Assert.Single(pending!);Assert.Equal(two.ToString(),(string)pending![0]!["id"]!);
        Assert.Equal(HttpStatusCode.BadRequest,(await admin.PutAsJsonAsync("/api/v1/admin/verifications/"+one,input with{Version=2,RelatedId=one})).StatusCode);
    }
}
