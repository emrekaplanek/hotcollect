using System.Security.Claims;
using HotCollect.Application;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Mvc;
namespace HotCollect.Presentation;

public static class MvpEndpoints
{
    static string User(ClaimsPrincipal user) => user.FindFirstValue(ClaimTypes.NameIdentifier)!;
    // The Admin role alone is not enough to open other people's pending photos.
    static bool Reviewer(ClaimsPrincipal user) => user.IsInRole("Owner") || user.IsInRole("Admin") && user.HasClaim("hc:permission", "ModerationReview");
    public static void AddMvp(this WebApplicationBuilder b)
    {
        b.Services.AddSingleton(TimeProvider.System);
        b.Services.AddSingleton<ReleaseInfo>();
        b.Services.AddHostedService(s => s.GetRequiredService<ReleaseInfo>());
        b.Services.AddSingleton<OcrDiagnostics>();
        b.Services.AddSingleton<LocalImages>();
        b.Services.AddHostedService(sp => sp.GetRequiredService<LocalImages>());
        b.Services.AddHttpClient("local-images", client =>
        {
            client.BaseAddress = new Uri(b.Configuration["LocalImages:Router"] ?? "http://localhost:8097/");
            client.Timeout = TimeSpan.FromSeconds(5);
            client.MaxResponseContentBufferSize = 12 * 1024 * 1024;
        }).ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
        b.Services.AddScoped<NotificationService>(); b.Services.AddScoped<GarageService>(); b.Services.AddScoped<ProfileService>(); b.Services.AddScoped<CommunityContentService>(); b.Services.AddScoped<AccessService>(); b.Services.AddScoped<AdminCatalogService>(); b.Services.AddScoped<CatalogChangeService>(); b.Services.AddScoped<ProblemReportService>(); b.Services.AddSingleton<Database>(); b.Services.AddScoped<CatalogService>(); b.Services.AddScoped<CollectionService>(); b.Services.AddScoped<ListService>();
        b.Services.AddScoped<LocaleService>();
        b.Services.AddScoped<ScanService>(); if (!b.Environment.IsEnvironment("Testing")) b.Services.AddHostedService<ScanCleanup>();
        b.Services.AddScoped<StatisticsService>(); b.Services.AddScoped<CatalogMatcher>(); b.Services.AddScoped<RecognitionService>(); b.Services.AddScoped<VerificationService>(); b.Services.AddScoped<PhotoService>(); b.Services.AddSingleton<PhotoStorage>(); b.Services.AddScoped<AiUsage>(); b.Services.AddScoped<IVehicleAnalyzer, GeminiAnalyzer>(); b.Services.AddScoped<IVehicleResearcher, GeminiResearcher>(); b.Services.AddScoped<MissingVehicleService>();
    }
    public static void MapMvp(this WebApplication app)
    {
        app.MapGet("/health", async (Database database, CancellationToken ct) => { await using var db = await database.Open(ct); await Database.Query(db, "SELECT 1 FROM public.catalog_variants LIMIT 1", ct); return Results.Ok(new { status = "healthy" }); });
        app.MapGet("/api/v1/session", async (ClaimsPrincipal u, IConfiguration c, HttpContext context, AdService ads, LocaleService locales, CancellationToken ct) => { var preference=await locales.Read(u.Identity?.IsAuthenticated==true?User(u):null,ct); return new { locale=preference.Locale,localeVersion=preference.LocaleVersion,plan = u.FindFirstValue("hc:plan") ?? "Standard", ads = await ads.View(u, context.Request.Host.Host, ct), aiTrial = c["Gemini:Tier"] != "Paid", authenticated = u.Identity?.IsAuthenticated ?? false, name = u.FindFirstValue(ClaimTypes.Name), email = u.FindFirstValue(ClaimTypes.Email), picture = GooglePicture(u.FindFirstValue("picture")), admin = u.IsInRole("Admin"), owner = u.IsInRole("Owner"), moderator = u.IsInRole("Moderator"), permissions = u.FindAll("hc:permission").Select(x => x.Value), publicId = u.FindFirstValue("hc:public-id"), accountStatus = u.FindFirstValue("hc:status") ?? "Active", developmentLogin = DevelopmentProfiles.CanSwitch(context), developmentProfile = DevelopmentProfiles.Current(context), mock = string.IsNullOrWhiteSpace(c["Gemini:ApiKey"]) && c.GetValue<bool>("Gemini:MockEnabled"), googleEnabled = c.GetValue<bool>("Authentication:Google:Enabled"), google = GoogleSettings.IsConfigured(c), apple = AppleSignIn.IsConfigured(c) }; });
        if (app.Environment.IsDevelopment() && app.Configuration.GetValue<bool>("Development:LoginEnabled"))
            app.MapPost("/api/v1/development-login/{profile}", DevelopmentProfiles.Switch).RequireAuthorization();
        // No EnsureUser write or PostgreSQL round-trip per thumbnail.
        var images = app.MapGroup("/api/v1/local-images").RequireAuthorization();
        images.MapPost("/lookup", (Guid[] ids, LocalImages index) =>
        {
            if (ids is null || ids.Length > 100) return Results.BadRequest();
            return Results.Ok(ids.Distinct().ToDictionary(id => id, index.Find));
        });
        images.MapGet("/gallery/{id:guid}", (Guid id, LocalImages index) => Results.Ok(index.Gallery(id)));
        images.MapGet("/{id:guid}/{hash}", async (Guid id, string hash, LocalImages index,
            IHttpClientFactory clients, HttpContext context, CancellationToken ct) =>
        {
            if (!index.Gallery(id).Contains(hash)) return Results.NotFound();
            using var client = clients.CreateClient("local-images");
            var bytes = await LocalImages.Fetch(client, hash, ct);
            if (bytes is null) return Results.NotFound();
            context.Response.Headers.CacheControl = "private, max-age=3600, immutable";
            return Results.File(bytes, "image/webp");
        });
        var api = app.MapGroup("/api/v1").RequireAuthorization();
        api.AddEndpointFilter(async (context, next) => { await context.HttpContext.RequestServices.GetRequiredService<Database>().EnsureUser(User(context.HttpContext.User), context.HttpContext.RequestAborted, context.HttpContext.User.FindFirstValue(ClaimTypes.Name), GooglePicture(context.HttpContext.User.FindFirstValue("picture"))); return await next(context); });
        api.MapPost("/ocr-diagnostics", async (OcrDiagnostic input, ClaimsPrincipal u, OcrDiagnostics diagnostics, Activity activity, CancellationToken ct) => { await diagnostics.Save(input, ct); await activity.Scanned(User(u), ct); return Results.NoContent(); }).RequireRateLimiting("ocr-diagnostics");
        api.MapGet("/preferences/locale", (ClaimsPrincipal u, LocaleService s, CancellationToken ct) => s.Read(User(u),ct));
        api.MapPut("/preferences/locale", (LocaleInput i, ClaimsPrincipal u, LocaleService s, CancellationToken ct) => s.Save(User(u),i,ct));
        api.MapGet("/localization/content", (string? culture,string? kind,int? page,LocaleService s,CancellationToken ct)=>s.Content(LocaleService.Normalize(culture)??"en-US",kind,page??1,ct));
        api.MapPost("/logout", async (HttpContext context) => { await context.SignOutAsync(); return Results.NoContent(); });
        api.MapGet("/sessions", (ClaimsPrincipal u, UserSessions s, HttpContext c, CancellationToken ct) => s.Read(User(u), c, ct));
        api.MapDelete("/sessions/{id:guid}", async (Guid id, ClaimsPrincipal u, UserSessions s, CancellationToken ct) => { await s.Revoke(User(u), id, ct); return Results.NoContent(); });
        api.MapPost("/sessions/revoke-others", (ClaimsPrincipal u, UserSessions s, HttpContext c, CancellationToken ct) => s.RevokeOthers(User(u), c, ct));
        api.MapPost("/account/delete", async (AccountDeletionInput i, ClaimsPrincipal u, AccountDeletion s, HttpContext c, CancellationToken ct) => { await s.Delete(u, i.Confirmation, ct); await c.SignOutAsync(); return Results.NoContent(); });
        api.MapGet("/access/founder",(ClaimsPrincipal u,AccessService s,CancellationToken ct)=>s.Founder(u,ct));
        api.MapGet("/access/users", (string? q, string? status, string? role, int? page,string? from,string? to,string? visibility,string? plan, ClaimsPrincipal u, AccessService s, CancellationToken ct) => s.Directory(u,q,status,role,page??1,false,ct,from,to,visibility,plan));
        api.MapGet("/access/admins", (string? q, string? status, string? role, int? page,string? from,string? to,string? visibility, ClaimsPrincipal u, AccessService s, CancellationToken ct) => s.Directory(u,q,status,role,page??1,true,ct,from,to,visibility));
        api.MapPut("/access/admins/{id:guid}", async (Guid id,AdminGrantInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct) => { await s.Grant(u,id,i,ct);return Results.NoContent(); });
        api.MapPut("/access/users/{id:guid}/status", async(Guid id,AccountActionInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct) => {await s.Restrict(u,id,i,ct);return Results.NoContent();});
        api.MapGet("/access/users/{id:guid}/history", (Guid id,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>s.History(u,id,ct));
        api.MapGet("/access/status",(ClaimsPrincipal u,AccessService s,CancellationToken ct)=>s.Status(User(u),ct));
        api.MapPost("/access/appeals",async(AppealInput i,ClaimsPrincipal u,AccessService s,CancellationToken ct)=>{await s.Appeal(User(u),i.Message,ct);return Results.NoContent();});
        api.MapGet("/catalog", ([AsParameters] CatalogQuery q, ClaimsPrincipal u, CatalogService s, CancellationToken ct) => s.Search(q, User(u), ct));
        api.MapGet("/catalog/facets", (CatalogService s, CancellationToken ct) => s.Facets(ct));
        api.MapGet("/catalog/{id:guid}", (Guid id, ClaimsPrincipal u, CatalogService s, CancellationToken ct) => s.Detail(id, User(u), ct));
        api.MapPost("/catalog/{id:guid}/change-requests", (Guid id, CatalogChangeInput i, ClaimsPrincipal u, CatalogChangeService s, CancellationToken ct) => s.Submit(User(u), id, i, ct));
        api.MapPost("/problem-reports", (ProblemReportInput i, ClaimsPrincipal u, ProblemReportService s, CancellationToken ct) => s.Submit(User(u), i, ct)).RequireRateLimiting("community");
        api.MapPost("/missing-vehicles", (MissingVehicleInput i, ClaimsPrincipal u, MissingVehicleService s, CancellationToken ct) => s.Submit(User(u), i, ct)).RequireRateLimiting("scan");
        api.MapGet("/collection/series/vehicles",(string name,string? year,string? segment,int? page,ClaimsPrincipal u,CollectionService s,CancellationToken ct)=>s.SeriesVehicles(User(u),name,year,segment,page??1,ct));
        api.MapGet("/collection/series",(int? page,ClaimsPrincipal u,CollectionService s,CancellationToken ct)=>s.Series(User(u),page??1,ct));
        api.MapGet("/collection/facets", (ClaimsPrincipal u, CollectionService s, CancellationToken ct) => s.Facets(User(u), ct));
        api.MapGet("/collection", ([AsParameters] CollectionQuery query, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => s.Read(User(u), query, ct));
        api.MapPost("/collection", async (CollectionInput i, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => Results.Ok(new { id = await s.Add(User(u), i, null, ct) }));
        api.MapDelete("/collection/{id:guid}", async (Guid id, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => { await s.Remove(User(u), id, null, ct); return Results.NoContent(); });
        api.MapPost("/collection/{id:guid}/move", async (Guid id, MoveInput i, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => { await s.Remove(User(u), id, i.TargetListId, ct); return Results.NoContent(); });
        api.MapGet("/collection/{id:guid}/instances", (Guid id, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => s.Instances(User(u), id, ct));
        api.MapPut("/instances/bulk", async (BulkInstanceInput i, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => { await s.BulkUpdate(User(u), i, ct); return Results.NoContent(); });
        api.MapPost("/lists/{id:guid}/items/bulk", async (Guid id, BulkListInput i, ClaimsPrincipal u, ListService s, CancellationToken ct) => { await s.AddMany(User(u), id, i, ct); return Results.NoContent(); });
        api.MapGet("/hot-points/history", async (int? page, ClaimsPrincipal u, Database d, CancellationToken ct) => {
            var p = page ?? 1; if (p is < 1 or > 100000) return Results.BadRequest();
            await using var db = await d.Open(ct);
            var rows = await Database.Query(db, """
                SELECT variant_id,points,created_at,title FROM (
                  SELECT r.variant_id,r.points,r.created_at,v.catalog->>'title' AS title,r.photo_id AS id FROM hotcollect.photo_rewards r JOIN hotcollect.catalog_effective v USING(variant_id) WHERE r.user_id=@u
                  UNION ALL SELECT NULL,-s.points,s.created_at,'Yapay zekâ taraması',s.usage_id FROM hotcollect.ai_point_spends s JOIN hotcollect.ai_usage a ON a.id=s.usage_id
                    WHERE a.user_id=@u AND NOT EXISTS(SELECT 1 FROM hotcollect.ai_refunds f WHERE f.usage_id=s.usage_id)
                  UNION ALL SELECT NULL,b.amount,b.created_at,CASE b.type WHEN 'HotPointConversion' THEN 'Tarama hakkına dönüştürüldü' WHEN 'AdminGrant' THEN 'Yönetici ekledi' WHEN 'RewardedAdReward' THEN 'Reklam ödülü' WHEN 'PromotionReward' THEN 'Kampanya ödülü' ELSE 'Yönetici düzeltmesi' END,b.id
                    FROM hotcollect.balance_entries b WHERE b.user_id=@u AND b.account='point'
                ) h ORDER BY created_at DESC,id LIMIT 21 OFFSET @offset
                """, ct, ("u", User(u)), ("offset", (p-1)*20));
            return Results.Ok(new { items = rows.Take(20), hasMore = rows.Count > 20, page = p });
        });
        api.MapPut("/instances/{id:guid}", async (Guid id, InstanceInput i, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => { await s.UpdateInstance(User(u), id, i, ct); return Results.NoContent(); });
        api.MapDelete("/instances/{id:guid}", async (Guid id, int version, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => { await s.DeleteInstance(User(u), id, version, ct); return Results.NoContent(); });
        api.MapGet("/lists", (ClaimsPrincipal u, ListService s, CancellationToken ct) => s.Read(User(u), ct));
        api.MapPost("/lists", async (ListInput i, ClaimsPrincipal u, ListService s, CancellationToken ct) => Results.Ok(new { id = await s.Save(User(u), null, i, ct) }));
        api.MapPut("/lists/{id:guid}", async (Guid id, ListInput i, ClaimsPrincipal u, ListService s, CancellationToken ct) => { await s.Save(User(u), id, i, ct); return Results.NoContent(); });
        api.MapDelete("/lists/{id:guid}", async (Guid id, ClaimsPrincipal u, ListService s, CancellationToken ct) => { await s.Delete(User(u), id, ct); return Results.NoContent(); });
        api.MapGet("/lists/{id:guid}/items", (Guid id, int? page, int? pageSize, ClaimsPrincipal u, ListService s, CancellationToken ct) => s.Items(User(u), id, page ?? 1, ct, pageSize ?? 24));
        api.MapPost("/lists/{id:guid}/items", async (Guid id, VariantInput i, ClaimsPrincipal u, ListService s, CancellationToken ct) => { await s.ChangeItem(User(u), id, i.VariantId, false, ct); return Results.NoContent(); });
        api.MapDelete("/lists/{id:guid}/items/{variant:guid}", async (Guid id, Guid variant, ClaimsPrincipal u, ListService s, CancellationToken ct) => { await s.ChangeItem(User(u), id, variant, true, ct); return Results.NoContent(); });
        api.MapPost("/lists/{id:guid}/items/{variant:guid}/move", async (Guid id, Guid variant, MoveInput i, ClaimsPrincipal u, ListService s, CancellationToken ct) => { await s.MoveItem(User(u), id, variant, i.TargetListId, ct); return Results.NoContent(); });
        api.MapPost("/lists/{id:guid}/purchase", async (Guid id, CollectionInput i, ClaimsPrincipal u, CollectionService s, CancellationToken ct) => Results.Ok(new { id = await s.Add(User(u), i, id, ct) }));
        api.MapGet("/statistics", (ClaimsPrincipal u, StatisticsService s, CancellationToken ct) => s.Read(User(u), ct));
        api.MapPost("/recognitions", (RecognitionInput i, ClaimsPrincipal u, RecognitionService s, CancellationToken ct) => s.Analyze(User(u), i, ct)).RequireRateLimiting("scan");
        api.MapGet("/recognitions", (int? page, ClaimsPrincipal u, ScanService s, CancellationToken ct) => s.Mine(User(u), page, ct));
        api.MapGet("/recognitions/{id:guid}", async (Guid id, ClaimsPrincipal u, Database d, CancellationToken ct) => { await using var db = await d.Open(ct); var rows = await Database.Query(db,"SELECT id,result,photos,scan_type,status FROM hotcollect.analyses a WHERE id=@id AND (user_id=@u OR (@admin AND EXISTS(SELECT 1 FROM hotcollect.verification_analyses va WHERE va.analysis_id=a.id)))",ct,("id",id),("u",User(u)),("admin",Reviewer(u))); return rows.Count==0?Results.NotFound():Results.Ok(rows[0]); });
        api.MapPost("/verifications", async (VerificationInput i, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => Results.Ok(new { id = await s.Create(User(u), i, ct) }));
        api.MapGet("/verifications", (int? page, string? status, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => s.Read(User(u), false, page ?? 1, ct,status));
        api.MapGet("/verifications/{id:guid}", (Guid id, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => s.Detail(User(u), false, id, ct));
        api.MapPost("/verifications/{id:guid}/supplements", async (Guid id, SupplementInput i, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => { await s.Supplement(User(u), id, i, ct); return Results.NoContent(); });
        api.MapPost("/photos", (PhotoInput i, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => s.Upload(User(u), i, false, ct)).RequireRateLimiting("scan");
        api.MapPost("/photo-contributions", (PhotoInput i, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => s.Upload(User(u), i, true, ct)).RequireRateLimiting("scan");
        api.MapGet("/photos/{id:guid}", async (Guid id, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => Results.File(await s.Get(User(u), Reviewer(u), id, ct), "image/jpeg"));
        api.MapDelete("/photos/{id:guid}", async (Guid id, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => { await s.Remove(User(u), false, id, "Kullanıcı iznini geri çekti veya kişisel fotoğrafı sildi.", ct); return Results.NoContent(); });
        api.MapPost("/photos/{id:guid}/reports", async (Guid id, ReportInput i, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => { await s.Report(User(u), id, i, ct); return Results.NoContent(); }).RequireRateLimiting("scan");
        api.MapGet("/hot-points", async (ClaimsPrincipal u, Database d, CancellationToken ct) => { await using var db = await d.Open(ct); var rows = await Database.Query(db, $"SELECT {MembershipService.HotPoints} AS total FROM hotcollect.users u WHERE u.id=@u", ct, ("u", User(u))); return rows[0]; });
        api.MapGet("/my-photos", async (ClaimsPrincipal u, Database d, CancellationToken ct) => { await using var db = await d.Open(ct); return await Database.Query(db, "SELECT id,variant_id,status,consent,created_at FROM hotcollect.photos WHERE user_id=@u ORDER BY status='Removed',created_at DESC LIMIT 100", ct, ("u", User(u))); });
        api.MapGet("/photo-storage", (ClaimsPrincipal u, PhotoStorage s, CancellationToken ct) => s.Read(User(u), ct));
        api.MapGet("/notifications", async (ClaimsPrincipal u, Database d, CancellationToken ct) => { await using var db = await d.Open(ct); var rows=await Database.Query(db, "SELECT * FROM hotcollect.notifications WHERE user_id=@u ORDER BY created_at DESC LIMIT 100", ct, ("u", User(u))); await LocaleService.TranslateMessages(db,rows,ct); return rows; });
        api.MapPut("/notifications/{id:guid}/read", async (Guid id, ClaimsPrincipal u, Database d, CancellationToken ct) => { await using var db = await d.Open(ct); var n = await Database.Execute(db, "UPDATE hotcollect.notifications SET read_at=now() WHERE id=@id AND user_id=@u", ct, ("id", id), ("u", User(u))); return n == 0 ? Results.NotFound() : Results.NoContent(); });
        var admin = api.MapGroup("/admin").RequireAuthorization(p => p.RequireRole("Admin"));
        admin.MapGet("/release", (ReleaseInfo release, HttpContext context) =>
        {
            context.Response.Headers.CacheControl = "no-store";
            return release.Current;
        });
        admin.MapGet("/verifications", (int? page, string? status, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => s.Read(User(u), true, page ?? 1, ct,status));
        admin.MapGet("/verifications/options", (string? q, VerificationService s, CancellationToken ct) => s.Options(q,ct));
        admin.MapGet("/verifications/{id:guid}", (Guid id, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => s.Detail(User(u), true, id, ct));
        admin.MapPut("/verifications/{id:guid}", async (Guid id, ReviewInput i, ClaimsPrincipal u, VerificationService s, CancellationToken ct) => { await s.Review(User(u), id, i, ct); return Results.NoContent(); });
        admin.MapGet("/photo-contributions", async (int? page, Database d, CancellationToken ct) => { await using var db = await d.Open(ct); return await Database.Query(db, "SELECT p.id,p.variant_id,p.created_at,p.moderation,v.catalog - 'images' AS catalog FROM hotcollect.photos p JOIN hotcollect.catalog_effective v ON v.variant_id=p.variant_id WHERE p.status='Pending' AND p.consent ORDER BY p.created_at,p.id LIMIT 24 OFFSET @offset", ct, ("offset", (Math.Clamp(page ?? 1,1,100000)-1)*24)); });
        admin.MapPut("/photo-contributions/{id:guid}/review", (Guid id, PhotoReviewInput i, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => s.Review(User(u),id,i,ct));
        admin.MapGet("/catalog-changes", (int? page, CatalogChangeService s, CancellationToken ct) => s.Pending(page, ct));
        admin.MapPut("/catalog-changes/{id:guid}/review", (Guid id, CatalogChangeReviewInput i, ClaimsPrincipal u, CatalogChangeService s, CancellationToken ct) => s.Review(User(u), id, i, ct));
        admin.MapGet("/scans", (string? q, int? page, ScanService s, CancellationToken ct) => s.All(q, page, ct));
        admin.MapGet("/scans/{id:guid}", (Guid id, ClaimsPrincipal u, ScanService s, CancellationToken ct) => s.Review(User(u), id, ct));
        admin.MapGet("/problem-reports", (string? status, int? page, ProblemReportService s, CancellationToken ct) => s.List(status, page, ct));
        admin.MapPut("/problem-reports/{id:guid}", async (Guid id, ProblemResolutionInput i, ClaimsPrincipal u, ProblemReportService s, CancellationToken ct) => { await s.Resolve(User(u), id, i, ct); return Results.NoContent(); });
        admin.MapGet("/photo-reports", async (Database d, CancellationToken ct) => { await using var db = await d.Open(ct); return await Database.Query(db, "SELECT r.id,r.photo_id,r.reason,r.notes,r.created_at,p.status,p.variant_id,p.source,p.created_at AS photo_created_at,p.moderation->>'reviewedAt' AS reviewed_at,p.moderation->>'reason' AS review_reason,owner.display_name AS photo_owner_name,reporter.display_name AS reporter_name,reviewer.display_name AS reviewer_name,v.catalog - 'images' AS catalog FROM hotcollect.photo_reports r JOIN hotcollect.photos p ON p.id=r.photo_id JOIN hotcollect.catalog_effective v ON v.variant_id=p.variant_id LEFT JOIN hotcollect.users owner ON owner.id=p.user_id LEFT JOIN hotcollect.users reporter ON reporter.id=r.user_id LEFT JOIN hotcollect.users reviewer ON reviewer.id=p.moderation->>'reviewedBy' ORDER BY r.created_at DESC LIMIT 100", ct); });
        admin.MapDelete("/photos/{id:guid}", async (Guid id, [FromBody] ReasonInput? i, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => { await s.Remove(User(u), true, id, string.IsNullOrWhiteSpace(i?.Reason) ? "Admin gerekçe belirtmeden kaldırdı." : i.Reason.Trim(), ct); return Results.NoContent(); });
        admin.MapPut("/photos/{id:guid}/variant", (Guid id, PhotoCorrectionInput i, ClaimsPrincipal u, PhotoService s, CancellationToken ct) => s.Correct(User(u),id,i,ct)).RequireRateLimiting("scan");
        admin.MapPost("/catalog/models", async (VehicleModelInput i, ClaimsPrincipal u, AdminCatalogService s, CancellationToken ct) => Results.Ok(new { id = await s.CreateModel(User(u), i, ct) }));
        admin.MapGet("/catalog/models", async (Database d, CancellationToken ct) => { await using var db = await d.Open(ct); return await Database.Query(db, "SELECT * FROM hotcollect.vehicle_models ORDER BY model_name LIMIT 100", ct); });
        admin.MapPost("/catalog/variants", async (AdminCatalogInput i, ClaimsPrincipal u, AdminCatalogService s, CancellationToken ct) => Results.Ok(new { id = await s.CreateVariant(User(u), i, ct) }));
        var missing = admin.MapGroup("/catalog/missing-vehicles");
        missing.MapGet("", (string? status, int? page, MissingVehicleService s, CancellationToken ct) => s.List(status, page, ct));
        missing.MapGet("/{id:guid}", (Guid id, MissingVehicleService s, CancellationToken ct) => s.Detail(id, ct));
        missing.MapGet("/{id:guid}/photos/{photo:guid}", async (Guid id, Guid photo, MissingVehicleService s, CancellationToken ct) => Results.File(await s.Photo(id, photo, ct), "image/jpeg"));
        missing.MapPost("/{id:guid}/photos", (Guid id, MissingPhotoInput i, ClaimsPrincipal u, MissingVehicleService s, CancellationToken ct) => s.AddPhoto(User(u), id, i, ct));
        missing.MapDelete("/{id:guid}/photos/{photo:guid}", async (Guid id, Guid photo, MissingVehicleService s, CancellationToken ct) => { await s.RemovePhoto(id, photo, ct); return Results.NoContent(); });
        // The only address that sends a missing vehicle to Gemini; nothing else calls it.
        missing.MapPost("/{id:guid}/evaluate", (Guid id, ClaimsPrincipal u, MissingVehicleService s, CancellationToken ct) => s.Evaluate(User(u), id, ct)).RequireRateLimiting("scan");
        missing.MapPut("/{id:guid}/review", (Guid id, MissingReviewInput i, ClaimsPrincipal u, MissingVehicleService s, CancellationToken ct) => s.Review(User(u), id, i, ct));
        // Newest first, one page at a time so the history never has to load whole.
        admin.MapGet("/localization",(int? page,bool? missing,ClaimsPrincipal u,LocaleService s,CancellationToken ct)=>{AccessService.Require(u,"SettingsManage");return s.All(page??1,missing??false,ct);});
        admin.MapPut("/localization",async(LocalizedContentInput i,ClaimsPrincipal u,LocaleService s,CancellationToken ct)=>{AccessService.Require(u,"SettingsManage");await s.SaveContent(User(u),i,ct);return Results.NoContent();});
        admin.MapGet("/audit", async (int? page, int? pageSize, Database d, CancellationToken ct) =>
        {
            var size = Math.Clamp(pageSize ?? 20, 1, 100); var current = Math.Clamp(page ?? 1, 1, 100000);
            await using var db = await d.Open(ct);
            var items = await Database.Query(db, "SELECT a.*,u.display_name AS admin_name FROM hotcollect.audit a LEFT JOIN hotcollect.users u ON u.id=a.admin_id ORDER BY a.created_at DESC,a.id DESC LIMIT @size OFFSET @offset", ct, ("size", size), ("offset", (current - 1) * size));
            var total = await Database.Query(db, "SELECT count(*) AS total FROM hotcollect.audit", ct);
            return new { items, total = total[0]["total"], page = current, pageSize = size };
        });
    }
    // Only Google's own photo host over https reaches the page; the CSP allows only that host.
    public static string? GooglePicture(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var u) && u.Scheme == "https" && u.Host == "lh3.googleusercontent.com" ? u.ToString() : null;
}
