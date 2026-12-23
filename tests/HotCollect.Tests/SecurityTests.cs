using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
public class SecurityTests
{
    static readonly Guid Category=Guid.Parse("00000000-0000-0000-0000-000000000102");
    static async Task<JsonObject> Mine(HttpClient c)=>(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!;
    static async Task<Guid> Id(HttpResponseMessage r){r.EnsureSuccessStatusCode();return (Guid)(await r.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;}
    static async Task Sql(MvpFactory f,string sql,params (string,object?)[] args){await using var db=await f.Services.GetRequiredService<Database>().Open(default);await Database.Execute(db,sql,default,args);}

    [PostgresFact] public async Task SecondEditCannotRepublishContentAModeratorRemoved()
    {
        using var f=new MvpFactory();using var author=f.Client();using var admin=f.Client("test-held-mod-"+Guid.NewGuid(),true);using var guest=f.CreateClient();
        var me=(Guid)(await Mine(author))["public_id"]!;CommunityTextInput Post(string body,int v)=>new("Topic",body,"Raf",Category:Category,Version:v);
        async Task<int> Shown()=>(await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/content?author="+me))!["items"]!.AsArray().Count;
        var id=await Id(await author.PostAsJsonAsync("/api/v1/community/content",Post("İlk metin.",0)));Assert.Equal(1,await Shown());
        (await admin.PutAsJsonAsync("/api/v1/community/moderation/"+id,new CommunityDecision("Removed","Kural ihlali",1))).EnsureSuccessStatusCode();
        await Id(await author.PutAsJsonAsync("/api/v1/community/content/"+id,Post("Birinci düzenleme.",2)));Assert.Equal(0,await Shown());
        await Id(await author.PutAsJsonAsync("/api/v1/community/content/"+id,Post("İkinci düzenleme.",3)));Assert.Equal(0,await Shown());
        (await admin.PutAsJsonAsync("/api/v1/community/moderation/"+id,new CommunityDecision("Published","Uygun",4))).EnsureSuccessStatusCode();Assert.Equal(1,await Shown());
        await Id(await author.PutAsJsonAsync("/api/v1/community/content/"+id,Post("Onaydan sonra düzenleme.",5)));Assert.Equal(1,await Shown());
        (await author.DeleteAsync($"/api/v1/community/content/{id}?version=6")).EnsureSuccessStatusCode();
        Assert.Empty((await author.GetFromJsonAsync<JsonArray>("/api/v1/community/my-content"))!);
    }
    [PostgresFact] public async Task AdminPermissionsCoverPrivatePhotosAndEveryPathSpelling()
    {
        using var f=new MvpFactory();using var owner=f.Client();var staffId="test-limited-"+Guid.NewGuid();using var staff=f.Client(staffId,true);using var reviewer=f.Client("test-reviewer-"+Guid.NewGuid(),true);
        await staff.GetAsync("/api/v1/session");await Sql(f,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,active,added_by,changed_by,reason) VALUES(@u,'Admin',ARRAY['UsersRead'],true,@u,@u,'Test')",("u",staffId));
        foreach(var path in new[]{"/api/v1/admin/verifications","/api/v1/ADMIN/verifications","/api/v1/Admin/photo-reports/","/api/v1/admin/audit/","/API/v1/admin/catalog/models"})
            Assert.Equal(HttpStatusCode.Forbidden,(await staff.GetAsync(path)).StatusCode);
        var variant=(Guid)(await owner.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97"))!["items"]![0]!["variant_id"]!;
        var list=(Guid)(await owner.GetFromJsonAsync<JsonArray>("/api/v1/lists"))![0]!["id"]!;(await owner.PostAsJsonAsync($"/api/v1/lists/{list}/items",new VariantInput(variant))).EnsureSuccessStatusCode();
        var photo=await Id(await owner.PostAsJsonAsync("/api/v1/photos",new PhotoInput(variant,MvpTests.Image(),ListId:list)));
        Assert.Equal(HttpStatusCode.OK,(await owner.GetAsync("/api/v1/photos/"+photo)).StatusCode);
        foreach(var c in new[]{staff,reviewer})Assert.Equal(HttpStatusCode.NotFound,(await c.GetAsync("/api/v1/photos/"+photo)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await reviewer.DeleteAsync("/api/v1/admin/photos/"+photo)).StatusCode);
    }
    [PostgresFact] public async Task RestrictedAccountsCannotPublishListsButCanAlwaysUndo()
    {
        using var f=new MvpFactory();using var user=f.Client();using var other=f.Client("test-undo-"+Guid.NewGuid());
        var target=(Guid)(await Mine(other))["public_id"]!;await Mine(user);var list=(Guid)(await user.GetFromJsonAsync<JsonArray>("/api/v1/lists"))![0]!["id"]!;
        (await user.PutAsJsonAsync($"/api/v1/community/garages/{target}/follow",new SocialInput(true))).EnsureSuccessStatusCode();
        (await user.PutAsJsonAsync("/api/v1/community/lists/"+list,new PublicListInput(true))).EnsureSuccessStatusCode();
        await Sql(f,"UPDATE hotcollect.users SET community_restricted=true WHERE id=@u",("u",f.UserId));
        await Sql(f,"UPDATE hotcollect.garages g SET public=false FROM hotcollect.users u WHERE u.id=g.user_id AND u.public_id=@id",("id",target));
        Assert.Equal(HttpStatusCode.Forbidden,(await user.PutAsJsonAsync("/api/v1/lists/"+list,new ListInput("Yeni ad"))).StatusCode);
        (await user.PutAsJsonAsync("/api/v1/community/lists/"+list,new PublicListInput(false))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.Forbidden,(await user.PutAsJsonAsync("/api/v1/community/lists/"+list,new PublicListInput(true))).StatusCode);
        (await user.PutAsJsonAsync($"/api/v1/community/garages/{target}/follow",new SocialInput(false))).EnsureSuccessStatusCode();
        await using var db=await f.Services.GetRequiredService<Database>().Open(default);
        Assert.Empty(await Database.Query(db,"SELECT 1 FROM hotcollect.garage_follows WHERE actor=@u AND active",default,("u",f.UserId)));
    }
    [PostgresFact] public async Task ResolvingOwnAppealIsRefusedInsteadOfBlocking()
    {
        using var f=new MvpFactory();using var admin=f.Client(admin:true);await admin.GetAsync("/api/v1/session");
        // FounderReady passes for the synthetic test identity.
        await Sql(f,"UPDATE hotcollect.users SET community_restricted=true WHERE id=@u",("u",f.UserId));
        (await admin.PostAsJsonAsync("/api/v1/access/appeals",new AppealInput("Kendi itirazım"))).EnsureSuccessStatusCode();
        var id=(Guid)(await admin.GetFromJsonAsync<JsonObject>("/api/v1/access/status"))!["appeals"]![0]!["id"]!;
        using var limit=new CancellationTokenSource(TimeSpan.FromSeconds(10));
        Assert.Equal(HttpStatusCode.BadRequest,(await admin.PutAsJsonAsync("/api/v1/access/appeals/"+id,new AccountAppealDecisionInput("Approved","Kendim",1,1),limit.Token)).StatusCode);
    }
    [PostgresFact] public async Task AddressesAreCappedAndMissingBodiesAreBadRequests()
    {
        using var f=new MvpFactory();using var user=f.Client();var s=Guid.NewGuid().ToString("N")[..12];
        async Task<HttpStatusCode> Rename(int i)=>(await user.PutAsJsonAsync("/api/v1/community/mine/username",new UsernameInput($"cap-{s}-{i}"))).StatusCode;
        for(var i=1;i<=9;i++)Assert.Equal(HttpStatusCode.NoContent,await Rename(i));
        Assert.Equal(HttpStatusCode.Conflict,await Rename(10));Assert.Equal(HttpStatusCode.NoContent,await Rename(3));
        var profile=await user.GetFromJsonAsync<JsonObject>($"/api/v1/community/profiles/CAP-{s}-3");Assert.Equal($"cap-{s}-3",(string)profile!["username"]!);
        Assert.Equal(HttpStatusCode.BadRequest,(await user.PostAsJsonAsync("/api/v1/collection",new{variantId=Guid.NewGuid()})).StatusCode);
        Assert.Equal(0,(int)(await user.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=%25%25%25"))!["total"]!);
        Assert.Equal(HttpStatusCode.BadRequest,(await user.GetAsync("/api/v1/catalog?q=%00")).StatusCode);
    }
    [PostgresFact] public async Task RequestCeilingAndSecurityHeadersApply()
    {
        using var f=new MvpFactory();using var limited=f.WithWebHostBuilder(b=>b.UseSetting("RateLimits:AnonymousPerMinute","3"));using var guest=limited.CreateClient();
        var first=await guest.GetAsync("/api/v1/community/categories");Assert.Equal(HttpStatusCode.OK,first.StatusCode);
        Assert.Contains("camera=(self)",first.Headers.GetValues("Permissions-Policy").Single());Assert.Equal("SAMEORIGIN",first.Headers.GetValues("X-Frame-Options").Single());
        await guest.GetAsync("/api/v1/community/categories");await guest.GetAsync("/api/v1/community/categories");
        var blocked=await guest.GetAsync("/api/v1/community/categories");Assert.Equal(HttpStatusCode.TooManyRequests,blocked.StatusCode);Assert.NotNull((await blocked.Content.ReadFromJsonAsync<JsonObject>())!["error"]);
    }
    [Theory]
    [InlineData("htt\u200bps://ornek.test")]
    [InlineData("si\u200dktir")]
    [InlineData("ornek.com adresine bak")]
    [InlineData("t.me/grup")]
    [InlineData("\u200b\u2060")]
    [InlineData("\u3164")]
    public void HiddenCharactersAndBareLinksAreRejected(string text)=>Assert.Throws<AppError>(()=>CommunityRules.Text(text,1,200));
    [Theory]
    [InlineData("Dün aldım.Çok güzel oldu.","Dün aldım.Çok güzel oldu.")]
    [InlineData("Fiyatı 1.250 TL, ölçek 1/64.","Fiyatı 1.250 TL, ölçek 1/64.")]
    [InlineData("\u202eDeniz\u200b","Deniz")]
    public void OrdinaryTextPassesAndHiddenCharactersAreRemoved(string text,string expected)=>Assert.Equal(expected,CommunityRules.Text(text,1,200));
}
