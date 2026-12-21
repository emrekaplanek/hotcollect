using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
[CollectionDefinition("Founder pin",DisableParallelization=true)]public sealed class FounderPinCollection{}
[Collection("Founder pin")]
public class FounderAndFeedbackTests
{
    [PostgresFact]public async Task FounderRequiresVerifiedProviderAndPinCannotMoveOrBeManaged()
    {
        using var f=new MvpFactory();using var client=f.Client();await client.GetAsync("/api/v1/session");var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
        Assert.Equal("hotmigrator_test",db.Database);
        var previous=await Database.Query(db,"SELECT user_id,pinned_at FROM hotcollect.owner_identity",default);
        await Database.Execute(db,"DELETE FROM hotcollect.owner_identity",default);
        try{
            var config=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["Authentication:OwnerAdminEmail"]="founder@example.test"}).Build();var service=new AccessService(database,config,f.Services.GetRequiredService<IWebHostEnvironment>());
            ClaimsPrincipal Principal(string subject,bool verified){var identity=new ClaimsIdentity([new(ClaimTypes.NameIdentifier,subject),new(ClaimTypes.Email,"founder@example.test")],"Cookies");GoogleAdminAuthorization.Apply(identity,JsonSerializer.SerializeToElement(new{id=subject,email="founder@example.test",verified_email=verified}),config);return new(identity);}
            var subject="founder-"+Guid.NewGuid();var unverified=Principal(subject,false);await service.Refresh(unverified,default);Assert.False(unverified.IsInRole("Owner"));
            var founder=Principal(subject,true);await service.Refresh(founder,default);Assert.True(founder.IsInRole("Owner"));
            var publicId=(Guid)(await Database.Query(db,"SELECT public_id FROM hotcollect.users WHERE id=@u",default,("u",subject)))[0]["public_id"]!;
            var impostor=Principal("changed-subject-"+Guid.NewGuid(),true);await service.Refresh(impostor,default);Assert.False(impostor.IsInRole("Owner"));
            var error=await Assert.ThrowsAsync<AppError>(()=>service.Restrict(founder,publicId,new("Banned","Attempt",1),default));Assert.Equal(403,error.Status);
            await Assert.ThrowsAsync<AppError>(()=>service.Grant(founder,publicId,new("Admin",[],false,"Attempt"),default));
            await Assert.ThrowsAsync<AppError>(()=>service.Delete(founder,publicId,new(publicId.ToString(),"Attempt",1),default));
            var noConfig=new AccessService(database,new ConfigurationBuilder().Build(),f.Services.GetRequiredService<IWebHostEnvironment>());var persisted=Principal(subject,false);await noConfig.Refresh(persisted,default);Assert.True(persisted.IsInRole("Owner"));
        }finally{
            await Database.Execute(db,"DELETE FROM hotcollect.owner_identity",default);
            foreach(var row in previous)await Database.Execute(db,"INSERT INTO hotcollect.owner_identity(singleton,user_id,pinned_at) VALUES(true,@u,@at)",default,("u",row["user_id"]),("at",row["pinned_at"]));
        }
    }
    [PostgresFact]public async Task DirectoryFiltersDefaultsAndSeriesOwnershipOrder()
    {
        using var f=new MvpFactory();using var c=f.Client();using var admin=f.Client("staff-"+Guid.NewGuid(),true);
        var mine=await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");Assert.True((bool)mine!["public"]!);Assert.StartsWith("hc-",(string)mine["slug"]!);Assert.DoesNotContain("@",(string)mine["display_name"]!);
        var uid=(Guid)mine["public_id"]!;var name=(string)mine["username"]!;
        var result=await admin.GetFromJsonAsync<JsonObject>("/api/v1/access/users?visibility=public&q="+name);Assert.Contains(result!["items"]!.AsArray(),r=>(Guid)r!["public_id"]! == uid);
        Assert.Empty((await admin.GetFromJsonAsync<JsonObject>("/api/v1/access/users?visibility=private&q="+name))!["items"]!.AsArray());
        Assert.Equal(HttpStatusCode.BadRequest,(await admin.GetAsync("/api/v1/access/users?from=bad")).StatusCode);Assert.Equal(HttpStatusCode.BadRequest,(await admin.GetAsync("/api/v1/access/users?from=2027-01-01&to=2026-01-01")).StatusCode);
        var variants=(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97"))!["items"]!.AsArray();var picked=variants[^1]!;var variant=(Guid)picked["variant_id"]!;var cat=picked["catalog"]!;
        (await c.PostAsJsonAsync("/api/v1/collection",new CollectionInput(variant,new()))).EnsureSuccessStatusCode();
        var query="/api/v1/collection/series/vehicles?name="+Uri.EscapeDataString((string)cat["series_name"]!)+"&year="+cat["release_year"]+"&segment="+Uri.EscapeDataString((string)cat["segment"]!);
        var series=await c.GetFromJsonAsync<JsonObject>(query);Assert.Equal(1,(int)series!["owned"]!);Assert.True((int)series["total"]!>=2);Assert.Equal(variant,(Guid)series["items"]![0]!["variant_id"]!);Assert.True((bool)series["items"]![0]!["owned"]!);Assert.Contains(series["items"]!.AsArray(),r=>!(bool)r!["owned"]!);
        var search=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97&withImage=true");Assert.Equal(2,search!["items"]!.AsArray().Count);
        var facets=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog/facets");var years=facets!["release_year"]!.AsArray().Select(v=>int.Parse((string)v!["value"]!)).ToArray();Assert.Equal(years.OrderDescending(),years);
    }
    [PostgresFact]public async Task ApprovedResponsesNotifyOnceAndPrivateOrRemovedContentDisappears()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var author=f.Client("reply-"+Guid.NewGuid());using var admin=f.Client("mod-"+Guid.NewGuid(),true);
        var profile=await owner.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");var id=(Guid)profile!["public_id"]!;
        var input=new GarageInput((string)profile["username"]!,(string)profile["slug"]!,"Collector","Garage","","",true,false,false,false,false,false,true,true,[],0);
        (await owner.PutAsJsonAsync("/api/v1/community/mine",input)).EnsureSuccessStatusCode();
        var post=await author.PostAsJsonAsync("/api/v1/community/content",new CommunityTextInput("Comment","Harika koleksiyon",Garage:id));post.EnsureSuccessStatusCode();var content=(Guid)(await post.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        async Task<JsonArray> Notices()=>(await owner.GetFromJsonAsync<JsonObject>("/api/v1/community/notices"))!["items"]!.AsArray();Assert.Empty(await Notices());
        (await admin.PutAsJsonAsync("/api/v1/community/moderation/"+content,new CommunityDecision("Published","Kontrol edildi",1))).EnsureSuccessStatusCode();Assert.Single(await Notices());
        Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/community/moderation/"+content,new CommunityDecision("Published","Tekrar",1))).StatusCode);Assert.Single(await Notices());
        (await owner.PutAsJsonAsync("/api/v1/community/mine",input with{Public=false,Version=1})).EnsureSuccessStatusCode();Assert.Empty(await Notices());
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact]public async Task PhotoOnlyBrowseUsesReadyImagesAndSearchKeepsUnpicturedVariants()
    {
        using var f=new MvpFactory();using var c=f.Client();using var admin=f.Client("image-mod-"+Guid.NewGuid(),true);
        var data=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=HWT05");var variant=(Guid)data!["items"]![0]!["variant_id"]!;
        var submit=await c.PostAsJsonAsync("/api/v1/photo-contributions",new PhotoInput(variant,MvpTests.Image(),true,VariantConfirmed:true));submit.EnsureSuccessStatusCode();var photo=(Guid)(await submit.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        try{
            (await admin.PutAsJsonAsync("/api/v1/admin/photo-contributions/"+photo+"/review",new PhotoReviewInput("Approved",null,true))).EnsureSuccessStatusCode();
            var browse=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?withImage=true&pageSize=200");Assert.Contains(browse!["items"]!.AsArray(),r=>(Guid)r!["variant_id"]! == variant);Assert.All(browse["items"]!.AsArray(),r=>Assert.NotNull(r!["photo_id"]));
            var search=await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97&withImage=true");Assert.Equal(2,search!["items"]!.AsArray().Count);Assert.Equal(0,f.Analyzer.Calls);
        }finally{(await c.DeleteAsync("/api/v1/photos/"+photo)).EnsureSuccessStatusCode();}
    }

    [Fact]public void ReusedProviderIdentityDoesNotRetainStaleVerificationProof()
    {
        var identity=new ClaimsIdentity([new(ClaimTypes.NameIdentifier,"synthetic"),new(ClaimTypes.Email,"founder@example.test")],"Cookies");var config=new ConfigurationBuilder().Build();
        GoogleAdminAuthorization.Apply(identity,JsonSerializer.SerializeToElement(new{id="synthetic",email="founder@example.test",verified_email=true}),config);Assert.True(identity.HasClaim(AccessService.VerifiedEmail,"true"));
        GoogleAdminAuthorization.Apply(identity,JsonSerializer.SerializeToElement(new{id="synthetic",email="founder@example.test",verified_email=false}),config);Assert.False(identity.HasClaim(AccessService.VerifiedEmail,"true"));
    }
    [PostgresFact]public async Task NotificationTypePreferencesSuppressOnlySelectedKinds()
    {
        using var f=new MvpFactory();using var c=f.Client();var mine=await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");
        var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
        await Database.Execute(db,"UPDATE hotcollect.garages SET notification_preferences='{\"social\":false}'::jsonb WHERE user_id=@u",default,("u",f.UserId));
        await CommunityRules.Notice(db,f.UserId,"vote",Guid.NewGuid(),"Synthetic vote",default);
        await CommunityRules.Notice(db,f.UserId,"account.Warning",Guid.NewGuid(),"Synthetic account",default);
        var rows=(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/notices"))!["items"]!.AsArray();Assert.Single(rows);Assert.Equal("account.Warning",(string)rows[0]!["kind"]!);
    }

    [PostgresFact]public async Task PublicDiscoverySupportsHandleAndSeparatesProfileLabels()
    {
        using var f=new MvpFactory();using var c=f.Client();var suffix=Guid.NewGuid().ToString("N")[..10];
        var input=new GarageInput("cagri-"+suffix,"jdm-"+suffix,"Çağrı","JDM Garajı "+suffix,"Koleksiyon hikâyem","japon",true,false,false,false,false,false,false,true,[],0);
        (await c.PutAsJsonAsync("/api/v1/community/mine",input)).EnsureSuccessStatusCode();
        using var guest=f.CreateClient();var result=await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/explore?q="+Uri.EscapeDataString("@Çağrı-"+suffix));var item=Assert.Single(result!["items"]!.AsArray());Assert.Equal(input.Username,(string)item!["username"]!);Assert.Equal(input.DisplayName,(string)item["display_name"]!);Assert.Equal(input.Name,(string)item["name"]!);Assert.Empty(item["featured"]!.AsArray());Assert.Null(item["email"]);
        (await c.PutAsJsonAsync("/api/v1/community/mine",input with{Public=false,Version=1})).EnsureSuccessStatusCode();Assert.Empty((await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/explore?q="+input.Username))!["items"]!.AsArray());Assert.Equal(0,f.Analyzer.Calls);
    }

}
