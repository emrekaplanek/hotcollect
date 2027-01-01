using Microsoft.Extensions.Configuration;
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json.Nodes;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
public sealed class PostgresTheoryAttribute : TheoryAttribute
{ public PostgresTheoryAttribute(){if(string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")))Skip="HOTCOLLECT_TEST_CONNECTION gerekli.";} }
public class CommunityTests
{
    static GarageInput Profile(string suffix,bool publish=false)=>new("user-"+suffix,"garage-"+suffix,"Koleksiyoncu","Test Garajı","Küçük araçlar","porsche",publish,false,false,false,false,false,true,true,[]);
    static async Task<Guid> PublicId(HttpClient c)=>(Guid)(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!["public_id"]!;
    [Fact] public void AddressesNormalizeAndRejectReservedNames(){Assert.Equal("cagri-isik",CommunityRules.Address("Çağrı Işık",60));Assert.Throws<AppError>(()=>CommunityRules.Address("ADMIN",60));Assert.Throws<AppError>(()=>CommunityRules.Text("https://example.org",1,100));Assert.Equal("Piccolo modeli",CommunityRules.Text("Piccolo modeli",1,100));}
    [PostgresFact] public async Task PrivateDefaultAliasesAndSocialAreSafe()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var other=f.Client("test-social-"+Guid.NewGuid());using var guest=f.CreateClient();var suffix=Unique.Word();var p=Profile(suffix);
        Assert.Equal(HttpStatusCode.NoContent,(await owner.PutAsJsonAsync("/api/v1/community/mine",p)).StatusCode);var id=await PublicId(owner);
        Assert.Equal(HttpStatusCode.NotFound,(await guest.GetAsync("/api/v1/community/garages/"+id)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await owner.PutAsJsonAsync("/api/v1/community/mine",p with{Public=true,Version=1})).StatusCode);
        var data=await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/garages/"+id);Assert.Null(data!["email"]);Assert.Null(data["physical_count"]);Assert.Null(data["spending"]);Assert.DoesNotContain(f.UserId,data.ToJsonString());
        Assert.Equal(HttpStatusCode.BadRequest,(await owner.PutAsJsonAsync($"/api/v1/community/garages/{id}/vote",new SocialInput(true))).StatusCode);
        await Task.WhenAll(Enumerable.Range(0,4).Select(_=>other.PutAsJsonAsync($"/api/v1/community/garages/{id}/vote",new SocialInput(true))));
        Assert.Equal(1,(int)(await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/garages/"+id))!["votes"]!);
        await other.PutAsJsonAsync($"/api/v1/community/garages/{id}/vote",new SocialInput(false));await other.PutAsJsonAsync($"/api/v1/community/garages/{id}/vote",new SocialInput(true));
        await owner.PutAsJsonAsync("/api/v1/community/mine",p with{Public=true,Slug="changed-"+suffix,Version=2});Assert.Equal(HttpStatusCode.OK,(await guest.GetAsync("/api/v1/community/address/garaj/"+p.Slug)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await other.PutAsJsonAsync("/api/v1/community/mine",p with{Username="other-"+suffix})).StatusCode);
        await owner.PutAsJsonAsync("/api/v1/community/mine",p with{Slug="changed-"+suffix,Version=3});Assert.Equal(HttpStatusCode.NotFound,(await guest.GetAsync("/api/v1/community/garages/"+id)).StatusCode);
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task TextPublishesAtOnceProfanityIsBlockedAndRemovedEditsNeedReview()
    {
        using var f=new MvpFactory();using var author=f.Client();using var admin=f.Client("test-mod-"+Guid.NewGuid(),true);using var guest=f.CreateClient();var p=Profile(Unique.Word(),true);await author.PutAsJsonAsync("/api/v1/community/mine",p);var garage=await PublicId(author);
        var created=await author.PostAsJsonAsync("/api/v1/community/content",new CommunityTextInput("Comment","Çok güzel bir koleksiyon.",Garage:garage,RulesAccepted:true));Assert.Equal(HttpStatusCode.OK,created.StatusCode);var id=(Guid)(await created.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        async Task<JsonArray> Comments()=> (await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/content?garage="+garage))!["items"]!.AsArray();Assert.Single(await Comments());
        Assert.Equal(HttpStatusCode.BadRequest,(await author.PostAsJsonAsync("/api/v1/community/content",new CommunityTextInput("Comment","Siiiktir git buradan.",Garage:garage,RulesAccepted:true))).StatusCode);
        Assert.Equal(HttpStatusCode.OK,(await author.PutAsJsonAsync("/api/v1/community/content/"+id,new CommunityTextInput("Comment","Yeni düzenleme.",Garage:garage,Version:1))).StatusCode);
        var comments=await Comments();Assert.Single(comments);Assert.Equal("Yeni düzenleme.",(string)comments[0]!["body"]!);
        Assert.Equal(HttpStatusCode.NoContent,(await admin.PutAsJsonAsync("/api/v1/community/moderation/"+id,new CommunityDecision("Removed","Kural ihlali",2))).StatusCode);Assert.Empty(await Comments());
        Assert.Equal(HttpStatusCode.OK,(await author.PutAsJsonAsync("/api/v1/community/content/"+id,new CommunityTextInput("Comment","Düzelttim.",Garage:garage,Version:3))).StatusCode);Assert.Empty(await Comments());
        Assert.Equal(HttpStatusCode.Forbidden,(await author.GetAsync("/api/v1/community/moderation")).StatusCode);
    }
    [PostgresFact] public async Task PostsNeedTheRulesAndAReportIsResolvedByAModerator()
    {
        using var f=new MvpFactory();using var author=f.Client();using var member=f.Client("test-member-"+Guid.NewGuid());using var admin=f.Client("test-mod-"+Guid.NewGuid(),true);using var guest=f.CreateClient();guest.DefaultRequestHeaders.Add("X-HotCollect","1");
        await author.PutAsJsonAsync("/api/v1/community/mine",Profile(Unique.Word(),true));await member.PutAsJsonAsync("/api/v1/community/mine",Profile(Unique.Word(),true));var garage=await PublicId(author);
        var post=new CommunityTextInput("Comment","Kural denemesi "+Unique.Word(),Garage:garage);
        // Without the acceptance nothing is stored, for a new member or an old one.
        var refused=await author.PostAsJsonAsync("/api/v1/community/content",post);Assert.Equal(HttpStatusCode.BadRequest,refused.StatusCode);Assert.Contains("community rules",(string)(await refused.Content.ReadFromJsonAsync<JsonObject>())!["error"]!);
        async Task<JsonArray> Seen(HttpClient c)=>(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/content?garage="+garage))!["items"]!.AsArray();Assert.Empty(await Seen(guest));
        var created=await author.PostAsJsonAsync("/api/v1/community/content",post with{RulesAccepted=true});created.EnsureSuccessStatusCode();var id=(Guid)(await created.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;Assert.Single(await Seen(member));
        Assert.Equal(HttpStatusCode.BadRequest,(await member.PostAsJsonAsync("/api/v1/community/content",new CommunityTextInput("Reply","Yanıt",Parent:id))).StatusCode);

        var report=new ReportTextInput("Hakaret içeriyor");Assert.Equal(HttpStatusCode.Unauthorized,(await guest.PostAsJsonAsync($"/api/v1/community/content/{id}/reports",report)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await member.PostAsJsonAsync($"/api/v1/community/content/{id}/reports",report)).StatusCode);Assert.Equal(HttpStatusCode.Conflict,(await member.PostAsJsonAsync($"/api/v1/community/content/{id}/reports",report)).StatusCode);
        // The queue is oldest first and shared with other tests, so every page is read.
        async Task<JsonNode?> Waiting(){for(var page=1;;page++){var items=(await admin.GetFromJsonAsync<JsonArray>("/api/v1/community/moderation?status=Reported&page="+page))!;if(items.FirstOrDefault(x=>id==(Guid)x!["id"]!) is {} hit)return hit;if(items.Count==0)return null;}}
        Assert.Equal(1,(int)(await Waiting())!["reports"]!);var detail=await admin.GetFromJsonAsync<JsonObject>("/api/v1/community/moderation/"+id);Assert.Equal("Hakaret içeriyor",(string)detail!["reports"]![0]!["reason"]!);
        Assert.Equal(HttpStatusCode.NoContent,(await admin.PutAsJsonAsync("/api/v1/community/moderation/"+id,new CommunityDecision("Removed","Kural ihlali",1))).StatusCode);
        Assert.Null(await Waiting());Assert.Empty(await Seen(guest));detail=await admin.GetFromJsonAsync<JsonObject>("/api/v1/community/moderation/"+id);Assert.True((bool)detail!["reports"]![0]!["resolved"]!);

        // Blocking hides the author's posts from the member at once.
        var second=await author.PostAsJsonAsync("/api/v1/community/content",post with{Body="İkinci paylaşım "+Unique.Word(),RulesAccepted=true});second.EnsureSuccessStatusCode();Assert.Single(await Seen(member));
        Assert.Equal(HttpStatusCode.NoContent,(await member.PutAsJsonAsync($"/api/v1/community/garages/{garage}/block",new SocialInput(true))).StatusCode);
        var hidden=await member.GetAsync("/api/v1/community/content?garage="+garage);Assert.True(hidden.StatusCode==HttpStatusCode.NotFound||(await hidden.Content.ReadFromJsonAsync<JsonObject>())!["items"]!.AsArray().Count==0);Assert.Single((await member.GetFromJsonAsync<JsonArray>("/api/v1/community/blocks"))!);
    }
    [Theory]
    [InlineData("Bu araç sıkıştırılmış kutuda geldi.",false)]
    [InlineData("I got a pic of the Mk2 Golf.",false)]
    [InlineData("Sık sık pazara gidiyorum.",false)]
    [InlineData("s.i.k.t.i.r",true)]
    [InlineData("AMK ne güzel",true)]
    [InlineData("orospu çocuğu",true)]
    public void ProfanityFilterAvoidsCommonWords(string text,bool blocked)=>Assert.Equal(blocked,CommunityRules.Profane(text));
    [PostgresFact] public async Task AuthoritativeAccessRevokesOldAdminAndProtectedOwnerCannotBeTargeted()
    {
        using var f=new MvpFactory();using var admin=f.Client("test-access-admin-"+Guid.NewGuid(),true);using var user=f.Client();await user.GetAsync("/api/v1/session");await admin.GetAsync("/api/v1/session");
        var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
        var id=await PublicId(user);var adminId=(string)(await Database.Query(db,"SELECT id FROM hotcollect.users WHERE public_id=@id",default,("id",await PublicId(admin))))[0]["id"]!;
        await Database.Execute(db,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,active,added_by,changed_by,reason) VALUES(@u,'Admin',ARRAY['UsersRead'],true,@u,@u,'Test')",default,("u",adminId));
        Assert.Equal(HttpStatusCode.OK,(await admin.GetAsync("/api/v1/access/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await admin.PutAsJsonAsync("/api/v1/access/users/"+id+"/status",new AccountActionInput("Banned","Test",1))).StatusCode);
        await Database.Execute(db,"UPDATE hotcollect.admin_grants SET active=false WHERE user_id=@u",default,("u",adminId));Assert.Equal(HttpStatusCode.Forbidden,(await admin.GetAsync("/api/v1/access/users")).StatusCode);
        // Pin an isolated synthetic owner; restore existing pin after this isolated test.
        var identity=new ClaimsIdentity([new(ClaimTypes.NameIdentifier,f.UserId),new(ClaimTypes.Role,"Owner")],"Test");var actor=new ClaimsPrincipal(identity);
        var service=f.Services.GetRequiredService<AccessService>();await Assert.ThrowsAsync<AppError>(()=>service.Restrict(actor,id,new("Banned","Test",1),default));
    }
    [PostgresFact] public async Task OwnerProtectionAndAccountDeactivationPreservesPrivateData()
    {
        using var f=new MvpFactory();using var target=f.Client();using var staff=f.Client("test-owner-"+Guid.NewGuid(),true);await target.GetAsync("/api/v1/session");await staff.GetAsync("/api/v1/session");var id=await PublicId(target);
        var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
        var config=new Microsoft.Extensions.Configuration.ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["Authentication:OwnerAdminEmail"]="founder@example.test"}).Build();
        var service=new AccessService(database,config,f.Services.GetRequiredService<Microsoft.AspNetCore.Hosting.IWebHostEnvironment>(),f.Services.GetRequiredService<SettingsService>());
        var actor=new ClaimsPrincipal(new ClaimsIdentity([new(ClaimTypes.NameIdentifier,"synthetic-actor"),new(ClaimTypes.Role,"Owner")],"Test"));
        await Database.Execute(db,"UPDATE hotcollect.users SET verified_email='founder@example.test' WHERE id=@u",default,("u",f.UserId));
        await Assert.ThrowsAsync<AppError>(()=>service.Grant(actor,id,new("Admin",[],false,"Protected target"),default));
        await Assert.ThrowsAsync<AppError>(()=>service.Restrict(actor,id,new("Banned","Protected target",1),default));
        await Assert.ThrowsAsync<AppError>(()=>service.Delete(actor,id,new(id.ToString(),"Protected target",1),default));
        await Database.Execute(db,"UPDATE hotcollect.users SET verified_email='collector@example.test' WHERE id=@u",default,("u",f.UserId));
        var variants=await target.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97");var variant=(Guid)variants!["items"]![0]!["variant_id"]!;
        Assert.Equal(HttpStatusCode.OK,(await target.PostAsJsonAsync("/api/v1/collection",new CollectionInput(variant,new(Notes:"private target note")))).StatusCode);
        await target.PutAsJsonAsync("/api/v1/community/mine",Profile(Unique.Word(),true));
        await service.Delete(actor,id,new(id.ToString(),"Synthetic deletion test",1),default);
        Assert.Equal(HttpStatusCode.Forbidden,(await target.GetAsync("/api/v1/collection")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await f.CreateClient().GetAsync("/api/v1/community/garages/"+id)).StatusCode);
        var remaining=await Database.Query(db,"SELECT (SELECT count(*) FROM hotcollect.collection_items WHERE user_id=@u) AS items,(SELECT count(*) FROM hotcollect.lists WHERE user_id=@u) AS lists,(SELECT count(*) FROM public.catalog_variants WHERE variant_id=@v) AS catalog",default,("u",f.UserId),("v",variant));
        Assert.Equal(1L,remaining[0]["items"]);Assert.Equal(3L,remaining[0]["lists"]);Assert.Equal(1L,remaining[0]["catalog"]);
        await Assert.ThrowsAsync<AppError>(()=>service.Delete(actor,id,new(id.ToString(),"Stale deactivation",1),default));
    }

    [PostgresFact] public async Task SeriesCardsCountVariantsRatherThanPhysicalCopiesAndStayPrivate()
    {
        using var f=new MvpFactory();using var user=f.Client();using var other=f.Client("test-series-"+Guid.NewGuid());using var guest=f.CreateClient();
        var data=await user.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97");var variant=(Guid)data!["items"]![0]!["variant_id"]!;
        (await user.PostAsJsonAsync("/api/v1/collection",new CollectionInput(variant,new()))).EnsureSuccessStatusCode();
        (await user.PostAsJsonAsync("/api/v1/collection",new CollectionInput(variant,new(),AddCopy:true))).EnsureSuccessStatusCode();
        var result=await user.GetFromJsonAsync<JsonObject>("/api/v1/collection/series");Assert.Single(result!["items"]!.AsArray());var series=result["items"]![0]!;Assert.Equal(1,(int)series["owned"]!);Assert.True((int)series["total"]!>=1);
        if(!(bool)series["verified"]!)Assert.Null(series["progress"]);
        Assert.Empty((await other.GetFromJsonAsync<JsonObject>("/api/v1/collection/series"))!["items"]!.AsArray());
        Assert.Equal(HttpStatusCode.Unauthorized,(await guest.GetAsync("/api/v1/collection/series")).StatusCode);Assert.Equal(HttpStatusCode.BadRequest,(await user.GetAsync("/api/v1/collection/series?page=0")).StatusCode);
        Assert.Equal(0,f.Analyzer.Calls);
    }

}
