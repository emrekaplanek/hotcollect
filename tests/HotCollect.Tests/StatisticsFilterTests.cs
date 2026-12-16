using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using Npgsql;
using Xunit;

public class StatisticsFilterTests
{
    [PostgresFact]
    public async Task DrilldownsMatchChartScopeAndTheSamePhysicalCopyAndRemainPrivate()
    {
        using var factory = new MvpFactory(); using var user = factory.Client(); using var other = factory.Client(factory.UserId + "-other");
        var connection = Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")!;
        Assert.Equal("hotmigrator_test", new NpgsqlConnectionStringBuilder(connection).Database);
        await using var db = new NpgsqlConnection(connection); await db.OpenAsync();
        var ids = new[] { Guid.NewGuid(), Guid.NewGuid(), Guid.NewGuid() }; var scope = Guid.NewGuid(); var name = "FILTER TEST " + scope;
        async Task Sql(string sql, params (string, object?)[] args)
        {
            await using var cmd = new NpgsqlCommand(sql, db);
            foreach (var (k,v) in args) cmd.Parameters.AddWithValue(k,v ?? DBNull.Value);
            await cmd.ExecuteNonQueryAsync();
        }
        async Task<JsonArray> Read(string query, HttpClient? client = null)
            => (await (client ?? user).GetFromJsonAsync<JsonObject>("/api/v1/collection?" + query))!["items"]!.AsArray();
        async Task Add(int index, InstanceInput instance, bool copy = false)
            => (await user.PostAsJsonAsync("/api/v1/collection",new CollectionInput(ids[index],instance,copy))).EnsureSuccessStatusCode();
        void Is(JsonArray actual, params int[] expected) => Assert.Equal(expected.Select(i=>ids[i].ToString()).Order(),actual.Select(i=>(string)i!["variant_id"]!).Order());
        try
        {
            for(var i=0;i<3;i++)
            {
                // Synthetic fixtures exist only in the separate test database; no manufacturer claims.
                var catalog=JsonSerializer.Serialize(new { title="FILTER TEST " + i,sku=i<2?"TST01":"TST02",oem=i==0?"Porsche":i==1?null:"",series_name=name,release_year=i<2?(int?)2026:null,segment=i<2?"FilterTest":"",images=Array.Empty<string>() });
                await Sql("INSERT INTO public.catalog_variants(variant_id,source_repository,source_path,source_id,source_commit,source_url,catalog,source_tracking) VALUES(@id,'hotcollect-test','statistics',@source,'test','https://example.invalid/test-fixture',@catalog::jsonb,'{}')",("id",ids[i]),("source",ids[i].ToString()),("catalog",catalog));
            }
            await Sql("INSERT INTO hotcollect.series_scopes(id,name,release_year,segment,completeness_verified,evidence) VALUES(@id,@name,2026,'FilterTest',true,'Synthetic test scope')",("id",scope),("name",name));
            await Add(0,new(Packaging:"Carded",PurchasePrice:100,Currency:"TRY",PurchaseDate:new(2024,2,15)));
            await Add(0,new(Packaging:"Loose",PurchasePrice:90,Currency:"USD",PurchaseDate:new(2025,3,10)),true);
            await Add(2,new(Packaging:"Unknown",PurchasePrice:50,Currency:"USD",PurchaseDate:new(2024,3,10)));
            Is(await Read("stat=completedSeries"));
            await Add(1,new(Packaging:"Carded",Currency:"EUR"));
            Is(await Read(""),0,1,2);
            Is(await Read("stat=brand&value=Porsche"),0);
            Is(await Read("stat=brand&missing=true"),1);
            Is(await Read("stat=brand&value="),2);
            Is(await Read("stat=brand&value="+Uri.EscapeDataString("Porsche' OR TRUE--")));
            Is(await Read("stat=year&value=2026"),0,1);
            Is(await Read("stat=year&missing=true"),2);
            Is(await Read("stat=series&value="+Uri.EscapeDataString(name)),0,1,2);
            Is(await Read("stat=monthly&value=2024-02"),0);
            Is(await Read("stat=monthly&value=2024-02&packaging=Loose"));
            Is(await Read("stat=monthly&value=2024-02&packaging=Carded"),0);
            var matched=(await Read("stat=spending&value=USD")); Is(matched,0,2);
            var a=matched.Single(i=>(string)i!["variant_id"]! == ids[0].ToString());
            Assert.Equal(2,(int)a!["quantity"]!);Assert.Equal(1,(int)a["matching_quantity"]!);
            Is(await Read("stat=spending&value=USD&packaging=Carded"));
            Is(await Read("stat=yearly&value=2024"),0,2);
            Is(await Read("stat=unpriced"),1); Is(await Read("stat=dateFallback"),1);
            Is(await Read("packaging=Unknown"),2);
            Is(await Read("stat=completedSeries"),0,1);
            Is(await Read("stat=seriesScope&value="+Uri.EscapeDataString(name)+"&scopeYear=2026&scopeSegment=FilterTest"),0,1);
            Is(await Read("stat=seriesScope&value="+Uri.EscapeDataString(name)+"&scopeSegment="),2);
            Is(await Read("stat=seriesScope&value="+Uri.EscapeDataString(name)));
            var stats=(await user.GetFromJsonAsync<JsonObject>("/api/v1/statistics"))!;
            Assert.Equal(1,(int)stats["totals"]!["completed_series"]!);
            Assert.Equal(4,(int)stats["totals"]!["physical_count"]!);
            Assert.Equal(3,stats["charts"]!["brand"]!.AsArray().Count);
            var currentMonth=DateTime.UtcNow.ToString("yyyy-MM");
            Is(await Read("stat=monthly&value="+currentMonth),1);
            foreach(var query in new[]{"", "stat=unpriced", "stat=completedSeries", "stat=brand&value=Porsche"}) Is(await Read(query,other));
            foreach(var query in new[]{"stat=invalid", "stat=monthly&value=2024-99", "stat=yearly&value=no-year", "packaging=Box"})
                Assert.Equal(HttpStatusCode.BadRequest,(await user.GetAsync("/api/v1/collection?"+query)).StatusCode);
        }
        finally
        {
            foreach(var item in await Read("")) (await user.DeleteAsync("/api/v1/collection/"+(string)item!["id"]!)).EnsureSuccessStatusCode();
            await Sql("DELETE FROM hotcollect.series_scopes WHERE id=@id",("id",scope));
            foreach(var id in ids) await Sql("DELETE FROM public.catalog_variants WHERE variant_id=@id",("id",id));
        }
    }
}
