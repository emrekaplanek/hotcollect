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
        app.MapGet("/garaj/{address}",(string address,GarageService s,HttpContext c,IWebHostEnvironment e,CancellationToken ct)=>PublicPage("garaj",address,s,c,e,ct));
        app.MapGet("/u/{address}",(string address,GarageService s,HttpContext c,IWebHostEnvironment e,CancellationToken ct)=>PublicPage("u",address,s,c,e,ct));
        var read=app.MapGroup("/api/v1/community");
        read.MapGet("/explore",(string? q,string? sort,string? currency,int? page,GarageService s,CancellationToken ct)=>s.Explore(q,sort,currency,page??1,ct));
        read.MapGet("/address/{kind}/{address}",(string kind,string address,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.ByAddress(kind,address,Viewer(u),ct));
        read.MapGet("/garages/{id:guid}",(Guid id,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Detail(id,Viewer(u),ct));
        read.MapGet("/garages/{id:guid}/vehicles",(Guid id,string? q,int? page,Guid? list,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Vehicles(id,Viewer(u),q,page??1,list,ct));
        read.MapGet("/compare",(Guid a,Guid b,string? mode,int? page,ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Compare(a,b,Viewer(u),mode??"common",page??1,ct));
        read.MapGet("/categories",(CommunityContentService s,CancellationToken ct)=>s.Categories(ct));
        read.MapGet("/content",(Guid? garage,Guid? parent,Guid? category,int? page,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.Read(garage,parent,category,Viewer(u),page??1,ct));
        read.MapGet("/photos/{id:guid}",async(Guid id,Database d,CancellationToken ct)=>{await using var db=await d.Open(ct);var rows=await Database.Query(db,"SELECT p.bytes FROM hotcollect.photos p JOIN hotcollect.users u ON u.id=p.user_id WHERE p.id=@id AND p.status='Approved' AND p.consent AND u.account_status='Active'",ct,("id",id));return rows.Count==0?Results.NotFound():Results.File((byte[])rows[0]["bytes"]!,"image/jpeg");});
        var write=read.MapGroup("").RequireAuthorization().RequireRateLimiting("community");
        write.MapGet("/mine",(ClaimsPrincipal u,GarageService s,CancellationToken ct)=>s.Mine(AccessService.User(u),ct));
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
        write.MapGet("/notices",async(ClaimsPrincipal u,Database d,CancellationToken ct)=>{await using var db=await d.Open(ct);return await Database.Query(db,"SELECT id,kind,message,created_at,read_at FROM hotcollect.community_notices WHERE user_id=@u ORDER BY created_at DESC,id LIMIT 50",ct,("u",AccessService.User(u)));});
        write.MapPut("/notices/read",async(ClaimsPrincipal u,Database d,CancellationToken ct)=>{await using var db=await d.Open(ct);await Database.Execute(db,"UPDATE hotcollect.community_notices SET read_at=now() WHERE user_id=@u AND read_at IS NULL",ct,("u",AccessService.User(u)));return Results.NoContent();});
        write.MapGet("/moderation/{id:guid}",(Guid id,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.ReviewDetail(u,id,ct));
        write.MapPost("/content/{id:guid}/appeals",async(Guid id,AppealInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.Appeal(AccessService.User(u),id,i.Message,ct);return Results.NoContent();});
        write.MapGet("/content-appeals",(int? page,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>s.Appeals(u,page??1,ct));
        write.MapPut("/content-appeals/{id:guid}",async(Guid id,AppealReviewInput i,ClaimsPrincipal u,CommunityContentService s,CancellationToken ct)=>{await s.ResolveAppeal(u,id,i.Resolution,ct);return Results.NoContent();});
        var access=app.MapGroup("/api/v1/access").RequireAuthorization();
        access.MapGet("/appeals",(int? page,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>s.Appeals(u,page??1,ct));
        access.MapPut("/appeals/{id:guid}",async(Guid id,AppealReviewInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>{await s.ResolveAppeal(u,id,i.Resolution,ct);return Results.NoContent();});
        access.MapDelete("/users/{id:guid}",async(Guid id,[FromBody] DeleteAccountInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>{await s.Delete(u,id,i,ct);return Results.NoContent();});
    }
    static async Task<IResult> PublicPage(string kind,string address,GarageService service,HttpContext context,IWebHostEnvironment environment,CancellationToken ct)
    {
        context.Response.Headers.CacheControl="no-store";
        var profile=(Dictionary<string,object?>)await service.ByAddress(kind,address,null,ct);
        var canonical="/garaj/"+(string)profile["slug"]!;
        if(context.Request.Path!=canonical)return Results.Redirect(canonical+context.Request.QueryString,permanent:true);
        var file=Path.Combine(environment.WebRootPath??Path.Combine(environment.ContentRootPath,"wwwroot"),"index.html");
        if(!File.Exists(file))return Results.NotFound();
        var html=await File.ReadAllTextAsync(file,ct);
        static string E(string? s)=>System.Net.WebUtility.HtmlEncode(s??"");
        var title=E((string)profile["name"]!+" · HotCollect");
        var description=E((string)profile["bio"]!);
        var url=E($"{context.Request.Scheme}://{context.Request.Host}{canonical}");
        html=html.Replace("<head>",$"<head><meta property=\"og:title\" content=\"{title}\"><meta property=\"og:description\" content=\"{description}\"><meta property=\"og:url\" content=\"{url}\"><meta property=\"og:type\" content=\"profile\"><link rel=\"canonical\" href=\"{url}\">");
        return Results.Content(html,"text/html; charset=utf-8");
    }

}
