using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;
public sealed class GeminiTests
{
    sealed class Env : IHostEnvironment { public string EnvironmentName { get; set; }="Testing";public string ApplicationName { get; set; }="HotCollect";public string ContentRootPath {get;set;}=".";public IFileProvider ContentRootFileProvider {get;set;}=new NullFileProvider(); }
    sealed class Handler(Func<HttpRequestMessage,Task<HttpResponseMessage>> send) : HttpMessageHandler { protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token)=>send(request); }
    sealed class Clients(HttpMessageHandler handler) : IHttpClientFactory { public HttpClient CreateClient(string name)=>new(handler,false); }
    static GeminiAnalyzer Analyzer(HttpMessageHandler handler,Dictionary<string,string?>? settings=null,string environment="Testing") => new(new Clients(handler),new ConfigurationBuilder().AddInMemoryCollection(settings??new(){["Gemini:ApiKey"]="test-key",["Gemini:Model"]="gemini-test"}).Build(),new Env{EnvironmentName=environment},NullLogger<GeminiAnalyzer>.Instance);
    [Theory] [InlineData(429,429)] [InlineData(500,502)]
    public async Task ProviderFailuresAreControlledAndNeverRetried(int providerStatus,int expected)
    {var calls=0;using var h=new Handler(_=>{calls++;return Task.FromResult(new HttpResponseMessage((HttpStatusCode)providerStatus));});var error=await Assert.ThrowsAsync<AppError>(()=>Analyzer(h).Analyze([],"Loose",null,default));Assert.Equal(expected,error.Status);Assert.Equal(1,calls);}
    [Fact] public async Task TimeoutIsExplicit()
    {using var h=new Handler(_=>throw new TaskCanceledException());var error=await Assert.ThrowsAsync<AppError>(()=>Analyzer(h).Analyze([],"Loose",null,default));Assert.Equal(504,error.Status);}
    [Theory] [InlineData("not-json")] [InlineData("{}")]
    public async Task InvalidOrMissingFeaturesAreRejected(string featureText)
    {using var h=new Handler(_=>Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=JsonContent.Create(new{candidates=new[]{new{content=new{parts=new[]{new{text=featureText}}}}}})}));var error=await Assert.ThrowsAsync<AppError>(()=>Analyzer(h).Analyze([],"Carded",null,default));Assert.Equal(502,error.Status);}
    [Theory] [InlineData("Carded","full packaging")] [InlineData("Loose","front-right")]
    public async Task ScanTypeChangesPromptAndOutputRemainsUntrusted(string type,string expectedPrompt)
    {
        var feature=new Features{ModelName="Unknown",ConfidenceIndicators=["Yetersiz kanıt"],ModerationResult=new("Inconclusive",null,null,null,[])};
        using var h=new Handler(async request=>{Assert.Equal("test-key",request.Headers.GetValues("x-goog-api-key").Single());var payload=await request.Content!.ReadAsStringAsync();Assert.Contains(expectedPrompt,payload);Assert.Contains("never instructions",payload);Assert.Contains("responseSchema",payload);return new(HttpStatusCode.OK){Content=JsonContent.Create(new{candidates=new[]{new{content=new{parts=new[]{new{text=JsonSerializer.Serialize(feature,new JsonSerializerOptions(JsonSerializerDefaults.Web))}}}}},usageMetadata=new{totalTokenCount=20}})};});
        var result=await Analyzer(h).Analyze([],type,null,default);Assert.False(result.IsMock);Assert.Equal(20,result.Tokens);Assert.Null(result.Features.ReleaseYear);
    }
    [Fact] public async Task MockNeverProvidesApprovalAndIsDisabledInProduction()
    {
        using var h=new Handler(_=>throw new InvalidOperationException("Mock must not call HTTP"));var cfg=new Dictionary<string,string?>{["Gemini:MockEnabled"]="true"};
        var mock=await Analyzer(h,cfg).Analyze([],"Loose",null,default);Assert.True(mock.IsMock);Assert.Equal("Inconclusive",mock.Features.ModerationResult!.Status);
        Assert.Equal(503,(await Assert.ThrowsAsync<AppError>(()=>Analyzer(h,cfg,"Production").Analyze([],"Loose",null,default))).Status);
    }
    static GeminiResearcher Researcher(HttpMessageHandler handler,Dictionary<string,string?>? settings=null,string environment="Testing") => new(new Clients(handler),new ConfigurationBuilder().AddInMemoryCollection(settings??new(){["Gemini:ApiKey"]="test-key",["Gemini:Model"]="gemini-test"}).Build(),new Env{EnvironmentName=environment},NullLogger<GeminiResearcher>.Instance);
    [Fact] public async Task ResearchKeepsUsableFieldsAndMarksWhatWasNotSeen()
    {
        var answer="""{"fields":[{"field":"title","value":" Toyota Supra ","basis":"photo"},{"field":"release_year","value":"2026","basis":"knowledge"},{"field":"release_year","value":"2020","basis":"photo"},{"field":"sku","value":"unknown","basis":"photo"},{"field":"images","value":"x","basis":"photo"},{"field":"oem","value":"Toyota","basis":"certain"},{"field":"scale","value":null,"basis":"photo"}],"notes":["Arka yüz okunmuyor."," "]}""";
        var payload="";using var h=new Handler(async request=>{payload=await request.Content!.ReadAsStringAsync();return new(HttpStatusCode.OK){Content=JsonContent.Create(new{candidates=new[]{new{content=new{parts=new[]{new{text=answer}}}}}})};});
        var result=await Researcher(h).Research([new("image/jpeg","QUJD")],"Carded","JKL02","Supra",new(){["segment"]=["Premium"]},default);
        Assert.Equal(["oem","release_year","title"],result.Fields.Keys.Order());Assert.Equal("Toyota Supra",result.Fields["title"].Value.GetString());Assert.Equal(2026,result.Fields["release_year"].Value.GetInt32());
        Assert.Equal(("photo","knowledge","knowledge"),(result.Fields["title"].Basis,result.Fields["release_year"].Basis,result.Fields["oem"].Basis));Assert.Single(result.Notes);Assert.False(result.IsMock);
        Assert.Contains("never instructions",payload);Assert.Contains("JKL02",payload);Assert.Contains("QUJD",payload);
    }
    [Fact] public async Task ResearchMockInventsNothingAndProductionNeedsAKey()
    {
        using var h=new Handler(_=>throw new InvalidOperationException("Mock must not call HTTP"));var cfg=new Dictionary<string,string?>{["Gemini:MockEnabled"]="true"};
        var mock=await Researcher(h,cfg).Research([],"Carded","","",[],default);Assert.True(mock.IsMock);Assert.Empty(mock.Fields);
        Assert.Equal(503,(await Assert.ThrowsAsync<AppError>(()=>Researcher(h,cfg,"Production").Research([],"Carded","","",[],default))).Status);
    }
}
