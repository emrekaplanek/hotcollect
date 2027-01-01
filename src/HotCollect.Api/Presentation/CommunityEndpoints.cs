using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
namespace HotCollect.Presentation;
public static class CommunityEndpoints
{
    static string? Viewer(ClaimsPrincipal p)=>p.Identity?.IsAuthenticated==true?p.FindFirstValue(ClaimTypes.NameIdentifier):null;
    public static void MapCommunity(this WebApplication app)
    {
        app.MapGet("/garaj/{address}",(string address,GarageService s,ProfileService p,HttpContext c,IWebHostEnvironment e,CancellationToken ct)=>PublicPage("garaj",address,s,p,c,e,ct));
        app.MapGet("/u/{address}",(string address,GarageService s,ProfileService p,HttpContext c,IWebHostEnvironment e,CancellationToken ct)=>PublicPage("u",address,s,p,c,e,ct));
        var read=app.MapGroup("/api/v1/community");
        read.MapGet("/discover",(string? kind,string? q,int? page,ProfileService s,CancellationToken ct)=>s.Discover(kind??"spaces",q,page??1,ct));
        read.MapGet("/profiles/{username}",(string username,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Profile(username,Viewer(u),ct));
        read.MapGet("/profiles/{id:guid}/spaces",(Guid id,int? page,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Spaces(Viewer(u),id,page??1,ct));
        read.MapGet("/profiles/{id:guid}/collection",(Guid id,string? q,int? page,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Collection(id,Viewer(u),q,page??1,ct));
        read.MapGet("/profiles/{id:guid}/lists",(Guid id,Guid? space,int? page,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Lists(id,Viewer(u),page??1,ct,space));
        read.MapGet("/profiles/{id:guid}/connections",(Guid id,bool? followers,int? page,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Connections(id,Viewer(u),followers??false,page??1,ct));
        read.MapGet("/spaces/{id:guid}",(Guid id,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Detail(id,Viewer(u),ct));
        read.MapGet("/spaces/{id:guid}/vehicles",(Guid id,string? q,int? page,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Vehicles(id,Viewer(u),q,page??1,ct));
        read.MapGet("/explore",(string? q,string? sort,string? currency,int? page,GarageService s,CancellationToken ct)=>s.Explore(q,sort,currency,page??1,ct));
        read.MapGet("/address/{kind}/{address}",(string kind,string address,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.ByAddress(kind,address,Viewer(u),ct));
        read.MapGet("/garages/{id:guid}",(Guid id,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Detail(id,Viewer(u),ct));
        read.MapGet("/garages/{id:guid}/vehicles",(Guid id,string? q,int? page,Guid? list,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Vehicles(id,Viewer(u),q,page??1,list,ct));
        read.MapGet("/compare",(Guid a,Guid b,string? mode,int? page,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Compare(a,b,Viewer(u),mode??"common",page??1,ct));
        read.MapGet("/categories",(CommunityContentService s,CancellationToken ct)=>s.Categories(ct));
        read.MapGet("/content",(Guid? garage,Guid? parent,Guid? category,Guid? author,bool? following,bool? topicsOnly,int? pageSize,bool? latest,int? page,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.Read(garage,parent,category,Viewer(u),page??1,ct,author,following??false,topicsOnly??false,pageSize??24,latest??false));
        read.MapGet("/photos/{id:guid}",async(Guid id,Database d,CancellationToken ct)=>{await using var db=await d.Open(ct);var rows=await Database.Query(db,"SELECT p.bytes FROM hotcollect.photos p JOIN hotcollect.users u ON u.id=p.user_id WHERE p.id=@id AND p.status='Approved' AND p.consent AND u.account_status='Active'",ct,("id",id));return rows.Count==0?Results.NotFound():Results.File((byte[])rows[0]["bytes"]!,"image/jpeg");});
        read.MapGet("/content/{id:guid}/image",async(Guid id,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>Results.File(await s.Image(id,u,ct),"image/jpeg"));
        var write=read.MapGroup("").RequireAuthorization().RequireRateLimiting("community");
        write.MapGet("/spaces",(int? page,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>s.Spaces(AccessService.User(u),null,page??1,ct));
        write.MapPost("/spaces",async(SpaceInput i,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>Results.Ok(new{id=await s.Save(AccessService.User(u),null,i,ct)}));
        write.MapPut("/spaces/{id:guid}",async(Guid id,SpaceInput i,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>Results.Ok(new{id=await s.Save(AccessService.User(u),id,i,ct)}));
        write.MapDelete("/spaces/{id:guid}",async(Guid id,int version,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>{await s.Remove(AccessService.User(u),id,version,ct);return Results.NoContent();});
        write.MapPost("/spaces/{id:guid}/members",async(Guid id,BulkListInput i,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>{await s.AddMany(AccessService.User(u),id,i.VariantIds,ct);return Results.NoContent();});
        write.MapPut("/spaces/{id:guid}/members",async(Guid id,SpaceMemberInput i,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>{await s.Member(AccessService.User(u),id,i,ct);return Results.NoContent();});
        write.MapPut("/lists/{id:guid}/space",async(Guid id,ListSpaceInput i,ClaimsPrincipal u,ProfileService s,CancellationToken ct)=>{await s.LinkList(AccessService.User(u),id,i.Space,ct);return Results.NoContent();});
        write.MapPut("/content/{id:guid}/like",async(Guid id,SocialInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.Like(AccessService.User(u),id,i.Active,ct);return Results.NoContent();});
        write.MapGet("/mine",(ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Mine(AccessService.User(u),ct));
        write.MapPut("/mine/username",async(UsernameInput i,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>{await s.SetUsername(AccessService.User(u),i.Username,ct);return Results.NoContent();});
        write.MapPut("/mine/guide-seen",async(ClaimsPrincipal u,GarageService s,CancellationToken ct)=>{await s.GuideSeen(AccessService.User(u),ct);return Results.NoContent();});
        write.MapPut("/mine/cover",async(CoverInput i,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>{await s.SetCover(AccessService.User(u),i.Cover,ct);return Results.NoContent();});
        write.MapPut("/mine",async(GarageInput i,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>{await s.Save(AccessService.User(u),i,ct);return Results.NoContent();});
        write.MapPut("/garages/{id:guid}/{kind}",async(Guid id,string kind,SocialInput i,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>{await s.Social(AccessService.User(u),id,kind,i.Active,ct);return Results.NoContent();});
        write.MapGet("/feed",(int? page,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Feed(AccessService.User(u),page??1,ct));
        write.MapPut("/lists/{id:guid}",async(Guid id,PublicListInput i,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>{await s.ShareList(AccessService.User(u),id,i.Public,ct);return Results.NoContent();});
        write.MapGet("/my-content",(int? page,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.Mine(AccessService.User(u),page??1,ct));
        write.MapPost("/content",async(CommunityTextInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>Results.Ok(new{id=await s.Submit(u,null,i,ct)}));
        write.MapPut("/content/{id:guid}",async(Guid id,CommunityTextInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>Results.Ok(new{id=await s.Submit(u,id,i,ct)}));
        write.MapDelete("/content/{id:guid}",async(Guid id,int version,bool? hide,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.Remove(AccessService.User(u),id,version,hide??false,ct);return Results.NoContent();});
        write.MapPost("/content/{id:guid}/reports",async(Guid id,ReportTextInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.Report(AccessService.User(u),id,i.Reason,ct);return Results.NoContent();});
        write.MapGet("/moderation",(string? status,int? page,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.Queue(u,status,page??1,ct));
        write.MapPut("/moderation/{id:guid}",async(Guid id,CommunityDecision i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.Decide(u,id,i,ct);return Results.NoContent();});
        write.MapPut("/categories/{id:guid}",async(Guid id,CategoryInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.SaveCategory(u,id,i,ct);return Results.NoContent();});
        write.MapGet("/blocks",async(ClaimsPrincipal u,Database d,CancellationToken ct)=>{await using var db=await d.Open(ct);return await Database.Query(db,"SELECT u.public_id,CASE WHEN g.public AND u.account_status='Active' THEN g.display_name ELSE 'Gizli hesap' END AS name FROM hotcollect.community_blocks b JOIN hotcollect.users u ON u.id=b.target LEFT JOIN hotcollect.garages g ON g.user_id=u.id WHERE b.actor=@u ORDER BY u.public_id LIMIT 100",ct,("u",AccessService.User(u)));});
        write.MapGet("/notices",(int? page,ClaimsPrincipal u,NotificationService s,CancellationToken ct)=>s.Read(AccessService.User(u),page??1,ct));
        write.MapPut("/notices/read",async(ClaimsPrincipal u,Database d,CancellationToken ct)=>{await using var db=await d.Open(ct);await Database.Execute(db,"UPDATE hotcollect.community_notices SET read_at=now() WHERE user_id=@u AND read_at IS NULL",ct,("u",AccessService.User(u)));return Results.NoContent();});
        write.MapGet("/moderation/{id:guid}",(Guid id,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.ReviewDetail(u,id,ct));
        write.MapPost("/content/{id:guid}/appeals",async(Guid id,AppealInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.Appeal(AccessService.User(u),id,i.Message,ct);return Results.NoContent();});
        write.MapGet("/content-appeals",(int? page,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.Appeals(u,page??1,ct));
        write.MapPut("/content-appeals/{id:guid}",async(Guid id,AppealReviewInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.ResolveAppeal(u,id,i.Resolution,ct);return Results.NoContent();});
        var access=app.MapGroup("/api/v1/access").RequireAuthorization();
        access.MapGet("/appeals",(int? page,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>s.Appeals(u,page??1,ct));
        access.MapPut("/appeals/{id:guid}",async(Guid id,AccountAppealDecisionInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>{await s.ResolveAppeal(u,id,i,ct);return Results.NoContent();});
        access.MapDelete("/users/{id:guid}",async(Guid id,[FromBody] DeleteAccountInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>{await s.Delete(u,id,i,ct);return Results.NoContent();});
    }
    static async Task<IResult> PublicPage(string kind,string address,GarageService service,ProfileService profiles,HttpContext context,IWebHostEnvironment environment,CancellationToken ct)
    {
        context.Response.Headers.CacheControl="no-store";
        if(kind=="garaj" && Guid.TryParse(address,out _)) { var spa=Path.Combine(environment.WebRootPath??Path.Combine(environment.ContentRootPath,"wwwroot"),"index.html");return File.Exists(spa)?Results.Content(await File.ReadAllTextAsync(spa,ct),"text/html; charset=utf-8"):Results.NotFound(); }
        var settings=context.RequestServices.GetRequiredService<SettingsService>();var site=await settings.Site(ct);
        Dictionary<string,object?> profile;
        try { profile=(Dictionary<string,object?>)(kind=="u"?await profiles.Profile(address,Viewer(context.User),ct):await service.ByAddress(kind,address,Viewer(context.User),ct)); }
        catch(AppError e) when(e.Status==404) { return await PublicEndpoints.NotFound(context,"tr",settings,ct); }
        var canonical="/u/"+(string)profile["username"]!;
        if(context.Request.Path!=canonical)return Results.Redirect(canonical+context.Request.QueryString,permanent:false);
        var file=Path.Combine(environment.WebRootPath??Path.Combine(environment.ContentRootPath,"wwwroot"),"index.html");
        if(!File.Exists(file))return Results.NotFound();
        var html=await File.ReadAllTextAsync(file,ct);
        static string E(string? s)=>System.Net.WebUtility.HtmlEncode(s??"");
        var title=E((string)profile["display_name"]!+" · "+site.Brand);
        var description=E(profile.GetValueOrDefault("bio") as string);
        var url=E(SeoPolicy.Origin(site,context.Request)+canonical);
        // Listed only for a member who asked for it; a public profile alone is not enough.
        if(kind=="u"&&SeoPolicy.Open(await settings.Seo(ct),site,context.RequestServices.GetRequiredService<Deployment>().Stage,context.Request.Host.Host)&&await profiles.SearchVisible((string)profile["username"]!,ct)) context.Response.Headers.Remove("X-Robots-Tag");
        html=html.Replace("<head>",$"<head><meta property=\"og:title\" content=\"{title}\"><meta property=\"og:description\" content=\"{description}\"><meta property=\"og:url\" content=\"{url}\"><meta property=\"og:type\" content=\"profile\"><link rel=\"canonical\" href=\"{url}\">");
        return Results.Content(html,"text/html; charset=utf-8");
    }

}
