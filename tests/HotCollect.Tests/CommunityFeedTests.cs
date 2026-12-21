using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using Xunit;
public class CommunityFeedTests
{
    [PostgresFact] public async Task LatestPreviewIsBoundedAndDoesNotReusePinnedForumOrder()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var admin=f.Client("test-feed-mod-"+Guid.NewGuid(),true);using var guest=f.CreateClient();
        var profile=await owner.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");var author=(Guid)profile!["public_id"]!;var category=Guid.Parse("00000000-0000-0000-0000-000000000102");
        async Task<Guid> Create(string title){var r=await owner.PostAsJsonAsync("/api/v1/community/content",new CommunityTextInput("Topic",title+" için paylaşım.",title,Category:category,PostType:"Update"));r.EnsureSuccessStatusCode();return (Guid)(await r.Content.ReadFromJsonAsync<JsonObject>())!["id"]!;}
        var older=await Create("İlk paylaşım");(await admin.PutAsJsonAsync($"/api/v1/community/moderation/{older}",new CommunityDecision("Published","İncelendi",1,Pinned:true))).EnsureSuccessStatusCode();
        var newer=await Create("Yeni paylaşım");(await admin.PutAsJsonAsync($"/api/v1/community/moderation/{newer}",new CommunityDecision("Published","İncelendi",1))).EnsureSuccessStatusCode();await Create("Henüz onaylanmadı");
        var url=$"/api/v1/community/content?author={author}&pageSize=1";
        var latest=await guest.GetFromJsonAsync<JsonObject>(url+"&latest=true");Assert.Single(latest!["items"]!.AsArray());Assert.Equal(newer,(Guid)latest["items"]![0]!["id"]!);Assert.True((bool)latest["hasMore"]!);
        var second=await guest.GetFromJsonAsync<JsonObject>(url+"&latest=true&page=2");Assert.Equal(older,(Guid)second!["items"]![0]!["id"]!);Assert.False((bool)second["hasMore"]!);
        var forum=await guest.GetFromJsonAsync<JsonObject>(url);Assert.Equal(older,(Guid)forum!["items"]![0]!["id"]!);
        Assert.Equal(HttpStatusCode.BadRequest,(await guest.GetAsync(url.Replace("pageSize=1","pageSize=25"))).StatusCode);Assert.Equal(HttpStatusCode.BadRequest,(await guest.GetAsync(url.Replace("pageSize=1","pageSize=0"))).StatusCode);Assert.Equal(0,f.Analyzer.Calls);
    }
    [PostgresFact] public async Task DiscoveryIncludesOnlyExplicitPublicGaragesAndListsOfActivePublicProfiles()
    {
        using var f=new MvpFactory();using var owner=f.Client();using var guest=f.CreateClient();var term="Discover"+Guid.NewGuid().ToString("N");
        var profile=await owner.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");
        var space=(Guid)(await (await owner.PostAsJsonAsync("/api/v1/community/spaces",new SpaceInput(term))).Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        var list=(Guid)(await (await owner.PostAsJsonAsync("/api/v1/lists",new ListInput(term))).Content.ReadFromJsonAsync<JsonObject>())!["id"]!;
        async Task<JsonArray> Find(string kind)=>(await guest.GetFromJsonAsync<JsonObject>($"/api/v1/community/discover?kind={kind}&q={term}"))!["items"]!.AsArray();
        Assert.Single(await Find("spaces"));Assert.Empty(await Find("lists"));
        (await owner.PutAsJsonAsync($"/api/v1/community/lists/{list}",new PublicListInput(true))).EnsureSuccessStatusCode();Assert.Single(await Find("lists"));
        (await owner.PutAsJsonAsync($"/api/v1/community/lists/{list}/space",new ListSpaceInput(space))).EnsureSuccessStatusCode();
        (await owner.PutAsJsonAsync($"/api/v1/community/spaces/{space}",new SpaceInput(term,Public:false,Version:1))).EnsureSuccessStatusCode();Assert.Empty(await Find("spaces"));Assert.Empty(await Find("lists"));
        (await owner.PutAsJsonAsync($"/api/v1/community/spaces/{space}",new SpaceInput(term,Public:true,Version:2))).EnsureSuccessStatusCode();
        var p=profile!;var input=new GarageInput((string)p["username"]!,(string)p["slug"]!,(string)p["display_name"]!,(string)p["name"]!,"","",false,false,false,false,false,false,false,true,[],Version:0);
        (await owner.PutAsJsonAsync("/api/v1/community/mine",input)).EnsureSuccessStatusCode();Assert.Empty(await Find("spaces"));Assert.Empty(await Find("lists"));
        Assert.Equal(HttpStatusCode.BadRequest,(await guest.GetAsync("/api/v1/community/discover?kind=users")).StatusCode);Assert.Equal(0,f.Analyzer.Calls);
    }
}
