using System.Text.Json;
using System.Text.Json.Nodes;
using System.Net.Http.Json;
using HotCollect.Application;
using HotCollect.Infrastructure;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Xunit;

public class MobileFeedbackTests
{
    [Theory]
    [InlineData("JAGUAR MK1","Jaguar MK 1",30)]
    [InlineData("Jaguar Mk.1","jaguar mk-1",30)]
    [InlineData("Jaguar MK1","Jaguar MK2",0)]
    [InlineData("Jaguar MK 1", "'59 JAGUAR MK1",30)]
    [InlineData("1959 Jaguar MK1", "Jaguar Mk. 1",30)]
    public void ModelScoresIgnoreCaseAndFormattingButPreserveModelNumbers(string detected,string catalog,double score)
    {
        var config=new ConfigurationBuilder().Build();
        var result=CatalogMatcher.Score(new(){ModelName=detected},JsonSerializer.SerializeToElement(new{title=catalog}),config);
        Assert.Equal(score,result.Score);
    }
    [PostgresFact]
    public async Task SixVariantsAreSearchableOutsideTheCollectionAndFiveRankedCandidatesRemainDistinct()
    {
        // This integration test never opens the normal catalogue database or calls an AI provider.
        var connection=Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")!;
        Assert.Equal("hotmigrator_test",new NpgsqlConnectionStringBuilder(connection).Database);
        using var factory=new MvpFactory();using var client=factory.Client();
        await client.GetAsync("/api/v1/session");
        var database=factory.Services.GetRequiredService<Database>();
        await using var db=await database.Open(CancellationToken.None);
        var label="Feedback "+Guid.NewGuid().ToString("N");
        var ids=new List<Guid>();
        var titles=new[]{"JAGUAR MK1","Jaguar MK 1","jaguar mk.1","Jaguar MK-1","JAGUAR  MK1","Jaguar Mk1","Jaguar MK2"};
        try
        {
            foreach(var title in titles)
            {
                var id=Guid.NewGuid();ids.Add(id);
                await Database.Execute(db,"INSERT INTO public.catalog_variants(variant_id,source_repository,source_path,source_id,source_commit,source_url,catalog,source_tracking) VALUES(@id,'test-feedback',@path,@id::text,'synthetic','https://example.test',@catalog::jsonb,'{}'::jsonb)",CancellationToken.None,("id",id),("path",label),("catalog",JsonSerializer.Serialize(new{title=label+" "+title,sku="SAME-CODE",body_color="Red",wheel_types="Test",images=Array.Empty<string>()})));
            }
            foreach(var query in new[]{"JAGUAR MK1","jaguar mk 1","Jaguar MK.1"})
            {
                var rows=await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=20&q="+Uri.EscapeDataString(label+" "+query));
                Assert.Equal(6,rows!["total"]!.GetValue<int>());
                Assert.All(rows["items"]!.AsArray(),v=>Assert.False(v!["owned"]!.GetValue<bool>()));
                Assert.Equal(6,rows["items"]!.AsArray().Select(v=>(string)v!["variant_id"]!).Distinct().Count());
            }
            var matcher=factory.Services.GetRequiredService<CatalogMatcher>();
            var matches=await matcher.Match(new(){ModelName=label+" jaguar mk 1"},CancellationToken.None);
            Assert.Equal(5,matches.Length);Assert.Equal(5,matches.Select(v=>v.VariantId).Distinct().Count());
            Assert.All(matches,m=>{Assert.True(m.Score>=30);Assert.NotEqual(ids[^1],m.VariantId);});
        }
        finally
        {
            await Database.Execute(db,"DELETE FROM public.catalog_variants WHERE variant_id=ANY(@ids)",CancellationToken.None,("ids",ids.ToArray()));
        }
    }
}
