using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using Xunit;
using HotCollect.Domain;
public class SocialProfileTests
{
    static async Task<JsonObject> Mine(HttpClient c)=>(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!;
    static async Task<JsonArray> Items(HttpClient c,string path)=>(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/"+path))!["items"]!.AsArray();
    static async Task<Guid> Space(HttpClient c)=>(Guid)(await Items(c,"spaces"))[0]!["id"]!;
    static async Task<Guid[]> Variants(HttpClient c)=>(await c.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97"))!["items"]!.AsArray().Select(x=>(Guid)x!["variant_id"]!).ToArray();
    [PostgresFact] public async Task PrivateInventoryIsNeverAutomaticallySharedAndSelectedMembershipIsIdempotent()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var other=f.Client("test-space-other-"+Guid.NewGuid());using var guest=f.CreateClient();
        var variants=await Variants(owner);foreach(var v in variants)(await owner.PostAsJsonAsync("/api/v1/collection",new CollectionInput(v,new(Notes:"private note",PurchasePrice:42)))).EnsureSuccessStatusCode();
        var mine=await Mine(owner);var profile=(Guid)mine["public_id"]!;var space=await Space(owner);
        Assert.Empty(await Items(guest,$"garages/{profile}/vehicles"));Assert.Empty(await Items(guest,$"spaces/{space}/vehicles"));
        Assert.Empty(await Items(owner,"feed"));
        Assert.Equal(HttpStatusCode.NotFound,(await other.PutAsJsonAsync($"/api/v1/community/spaces/{space}/members",new SpaceMemberInput(variants[0],true))).StatusCode);
        await Task.WhenAll(Enumerable.Range(0,4).Select(_=>owner.PostAsJsonAsync($"/api/v1/community/spaces/{space}/members",new BulkListInput([variants[0]]))));
        var publicCars=await Items(guest,$"spaces/{space}/vehicles");Assert.Single(publicCars);Assert.DoesNotContain("private note",publicCars.ToJsonString());Assert.DoesNotContain("purchase",publicCars.ToJsonString());
        var second=(Guid)(await (await owner.PostAsJsonAsync("/api/v1/community/spaces",new SpaceInput("JDM Garajım"))).Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        (await owner.PutAsJsonAsync($"/api/v1/community/spaces/{second}/members",new SpaceMemberInput(variants[0],true))).EnsureSuccessStatusCode();
        Assert.Single(await Items(guest,$"garages/{profile}/vehicles"));
        (await owner.PutAsJsonAsync($"/api/v1/community/spaces/{space}/members",new SpaceMemberInput(variants[0],false))).EnsureSuccessStatusCode();
        Assert.Single(await Items(guest,$"garages/{profile}/vehicles"));
        (await owner.DeleteAsync($"/api/v1/community/spaces/{second}?version=1")).EnsureSuccessStatusCode();Assert.Empty(await Items(guest,$"garages/{profile}/vehicles"));
        Assert.Equal(2,(int)(await owner.GetFromJsonAsync<JsonObject>("/api/v1/collection"))!["total"]!);Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task SpaceVisibilityListAssociationAndStaleWritesAreEnforced()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var other=f.Client("test-list-space-"+Guid.NewGuid());using var guest=f.CreateClient();var mine=await Mine(owner);var profile=(Guid)mine["public_id"]!;var space=await Space(owner);
        var lists=await owner.GetFromJsonAsync<JsonArray>("/api/v1/lists");var list=(Guid)lists![0]!["id"]!;
        (await owner.PutAsJsonAsync($"/api/v1/community/lists/{list}/space",new ListSpaceInput(space))).EnsureSuccessStatusCode();Assert.Empty(await Items(guest,$"profiles/{profile}/lists"));
        (await owner.PutAsJsonAsync($"/api/v1/community/lists/{list}",new PublicListInput(true))).EnsureSuccessStatusCode();Assert.Single(await Items(guest,$"profiles/{profile}/lists?space={space}"));
        Assert.Equal(HttpStatusCode.NotFound,(await other.PutAsJsonAsync($"/api/v1/community/lists/{list}/space",new ListSpaceInput(null))).StatusCode);
        (await owner.PutAsJsonAsync($"/api/v1/community/spaces/{space}",new SpaceInput("Özel garaj",Public:false,Version:1))).EnsureSuccessStatusCode();
        Assert.Empty(await Items(guest,$"profiles/{profile}/spaces"));Assert.Empty(await Items(guest,$"profiles/{profile}/lists"));
        Assert.Equal(HttpStatusCode.NotFound,(await guest.GetAsync($"/api/v1/community/spaces/{space}/vehicles")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,(await guest.GetAsync($"/api/v1/community/garages/{profile}/vehicles?list={list}")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await owner.PutAsJsonAsync($"/api/v1/community/spaces/{space}",new SpaceInput("Eski",Version:1))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await owner.DeleteAsync($"/api/v1/community/spaces/{space}?version=2")).StatusCode);
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task PhotographicPostRequiresConsentHumanReviewAndCurrentVersion()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var reader=f.Client("test-post-reader-"+Guid.NewGuid());using var admin=f.Client("test-post-mod-"+Guid.NewGuid(),true);using var guest=f.CreateClient();
        var mine=await Mine(owner);var author=(Guid)mine["public_id"]!;
        var input=new CommunityTextInput("Topic","Yeni rafım tamamlandı.","Rafımdan bir kare",Category:Guid.Parse("00000000-0000-0000-0000-000000000102"),PostType:"Update",Image:MvpTests.Image(),RulesAccepted:true);
        Assert.Equal(HttpStatusCode.BadRequest,(await owner.PostAsJsonAsync("/api/v1/community/content",input)).StatusCode);
        var created=await owner.PostAsJsonAsync("/api/v1/community/content",input with{PhotoConsent=true});created.EnsureSuccessStatusCode();var id=(Guid)(await created.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        Assert.Empty(await Items(guest,$"content?author={author}"));Assert.Equal(HttpStatusCode.NotFound,(await guest.GetAsync($"/api/v1/community/content/{id}/image")).StatusCode);
        Assert.Equal(HttpStatusCode.OK,(await admin.GetAsync($"/api/v1/community/content/{id}/image")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,(await admin.PutAsJsonAsync($"/api/v1/community/moderation/{id}",new CommunityDecision("Published","İncelendi",1))).StatusCode);
        (await admin.PutAsJsonAsync($"/api/v1/community/moderation/{id}",new CommunityDecision("Published","Fotoğraf ve metin incelendi",1,PhotoReviewed:true))).EnsureSuccessStatusCode();
        Assert.Single(await Items(guest,$"content?author={author}"));Assert.Equal(HttpStatusCode.OK,(await guest.GetAsync($"/api/v1/community/content/{id}/image")).StatusCode);
        await Task.WhenAll(Enumerable.Range(0,3).Select(_=>reader.PutAsJsonAsync($"/api/v1/community/content/{id}/like",new SocialInput(true))));
        Assert.Equal(1,(int)(await Items(reader,$"content?author={author}"))[0]!["likes"]!);
        (await reader.PutAsJsonAsync($"/api/v1/community/garages/{author}/follow",new SocialInput(true))).EnsureSuccessStatusCode();Assert.Single(await Items(reader,"content?following=true"));
        (await owner.PutAsJsonAsync($"/api/v1/community/content/{id}",input with{Body="Yeni düzenleme.",Image=null,Version=2})).EnsureSuccessStatusCode();
        // The photo was already reviewed: a text-only edit stays published.
        Assert.Equal("Yeni düzenleme.",(string)(await Items(guest,$"content?author={author}"))[0]!["body"]!);Assert.Equal(HttpStatusCode.OK,(await guest.GetAsync($"/api/v1/community/content/{id}/image")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync($"/api/v1/community/moderation/{id}",new CommunityDecision("Published","Eski karar",2,PhotoReviewed:true))).StatusCode);
        (await owner.DeleteAsync($"/api/v1/community/content/{id}?version=3")).EnsureSuccessStatusCode();Assert.Equal(HttpStatusCode.NotFound,(await owner.GetAsync($"/api/v1/community/content/{id}/image")).StatusCode);Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task LinksDoNotRevealPrivateSpacesAndNewCollectionWritesDoNotCreateEvents()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var admin=f.Client("test-links-mod-"+Guid.NewGuid(),true);using var guest=f.CreateClient();var mine=await Mine(owner);var author=(Guid)mine["public_id"]!;var space=await Space(owner);
        var i=new CommunityTextInput("Topic","Japon klasikleri seçkim.","Garajım",Category:Guid.Parse("00000000-0000-0000-0000-000000000102"),PostType:"Showcase",Space:space,RulesAccepted:true);
        var id=(Guid)(await (await owner.PostAsJsonAsync("/api/v1/community/content",i)).Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        Assert.NotNull((await Items(guest,$"content?author={author}"))[0]!["space_id"]);
        (await owner.PutAsJsonAsync($"/api/v1/community/spaces/{space}",new SpaceInput("Özel",Public:false,Version:1))).EnsureSuccessStatusCode();Assert.Null((await Items(guest,$"content?author={author}"))[0]!["space_id"]);
        Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task FirstSignInRequiresChoosingAUniqueUsername()
    {
        using var f=new MvpFactory();using var first=f.Client("test-username-a-"+Guid.NewGuid());using var second=f.Client("test-username-b-"+Guid.NewGuid());
        Assert.True((bool)(await Mine(first))["generated"]!);
        var name="koleksiyoncu-"+Unique.Word(10);
        Assert.Equal(HttpStatusCode.BadRequest,(await first.PutAsJsonAsync("/api/v1/community/mine/username",new UsernameInput("ab"))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await first.PutAsJsonAsync("/api/v1/community/mine/username",new UsernameInput("@"+name))).StatusCode);
        var mine=await Mine(first);Assert.False((bool)mine["generated"]!);Assert.Equal(name,(string)mine["username"]!);
        Assert.Equal(HttpStatusCode.Conflict,(await second.PutAsJsonAsync("/api/v1/community/mine/username",new UsernameInput(name))).StatusCode);
        Assert.True((bool)(await Mine(second))["generated"]!);
    }
    [PostgresFact] public async Task PrivateProfileShowsOnlyThePostingIdentityAndPostsLinkToIt()
    {
        using var f=new MvpFactory();using var owner=f.Client("test-private-"+Guid.NewGuid());using var guest=f.CreateClient();
        var mine=await Mine(owner);var name="gizli-"+Unique.Word(10);
        (await owner.PutAsJsonAsync("/api/v1/community/mine",new GarageInput(name,name,"Gizli Kişi","Garaj","Özel bio","",false,false,false,false,false,false,false,true,[],(int)mine["version"]!))).EnsureSuccessStatusCode();
        var profile=await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/profiles/"+name);
        Assert.NotEqual(HttpStatusCode.InternalServerError,(await guest.GetAsync("/u/"+name)).StatusCode);Assert.True((bool)profile!["private"]!);Assert.Equal(name,(string)profile["username"]!);Assert.Null(profile["public_id"]);Assert.Null(profile["bio"]);
        (await owner.PostAsJsonAsync("/api/v1/community/content",new CommunityTextInput("Topic","Merhaba topluluk.","Selam",Category:Guid.Parse("00000000-0000-0000-0000-000000000102"),PostType:"Update",RulesAccepted:true))).EnsureSuccessStatusCode();
        var feed=(await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/content?latest=true&pageSize=24"))!["items"]!.AsArray();
        Assert.Contains(feed,x=>(string?)x!["author_username"]==name);
    }
    [PostgresFact] public async Task CollectionTabIsOptInAndListsTabCanBeHidden()
    {
        using var f=new MvpFactory();using var owner=f.Client("test-sections-"+Guid.NewGuid());using var guest=f.CreateClient();
        var mine=await Mine(owner);var id=(Guid)mine["public_id"]!;var name="bolum-"+Unique.Word(10);
        var input=new GarageInput(name,name,"Bölüm","Garaj","","",true,false,false,false,false,false,false,true,[],(int)mine["version"]!);
        (await owner.PutAsJsonAsync("/api/v1/community/mine",input)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.NotFound,(await guest.GetAsync($"/api/v1/community/profiles/{id}/collection")).StatusCode);
        (await owner.PutAsJsonAsync("/api/v1/community/mine",input with{Version=(int)mine["version"]!+1,ShowCollection=true,ShowLists=false})).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.OK,(await guest.GetAsync($"/api/v1/community/profiles/{id}/collection")).StatusCode);
        var profile=await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/profiles/"+name);Assert.True((bool)profile!["show_collection"]!);Assert.False((bool)profile["show_lists"]!);
        Assert.Empty((await guest.GetFromJsonAsync<JsonObject>($"/api/v1/community/profiles/{id}/lists"))!["items"]!.AsArray());
    }
    [PostgresFact] public async Task NewProfileGetsABuiltInCoverAndOwnerCanSwitchIt()
    {
        using var f=new MvpFactory();using var owner=f.Client("test-cover-"+Guid.NewGuid());using var guest=f.CreateClient();
        var mine=await Mine(owner);Assert.Contains((string)mine["cover"]!,HotCollect.Application.GarageService.Covers);
        var name="kapak-"+Unique.Word(10);
        (await owner.PutAsJsonAsync("/api/v1/community/mine",new GarageInput(name,name,"Kapak","Garaj","","",true,false,false,false,false,false,false,true,[],(int)mine["version"]!))).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.BadRequest,(await owner.PutAsJsonAsync("/api/v1/community/mine/cover",new{cover="../evil"})).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,(await owner.PutAsJsonAsync("/api/v1/community/mine/cover",new{cover="le-mans"})).StatusCode);
        var profile=await guest.GetFromJsonAsync<JsonObject>("/api/v1/community/profiles/"+name);Assert.Equal("le-mans",(string)profile!["cover"]!);
    }
    [PostgresFact] public async Task GuideNoticeIsOfferedOncePerAccount()
    {
        using var f=new MvpFactory();var account="test-guide-"+Guid.NewGuid();using var first=f.Client(account);using var laterSignIn=f.Client(account);using var other=f.Client("test-guide-"+Guid.NewGuid());
        async Task<bool> Seen(HttpClient c)=>(bool)(await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!["guide_seen"]!;
        Assert.False(await Seen(first));
        for(var i=0;i<2;i++)Assert.Equal(HttpStatusCode.NoContent,(await first.PutAsJsonAsync("/api/v1/community/mine/guide-seen",new{})).StatusCode);
        Assert.True(await Seen(laterSignIn));Assert.False(await Seen(other));
    }
}
