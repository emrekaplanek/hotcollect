using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
public class AccountAppealReviewTests
{
 [PostgresFact]public async Task ReviewIncludesCurrentIdentityAndRespectsEmailPermissionAndDeletedData()
 {
  using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client("test-review-admin-"+Guid.NewGuid(),true);using var limited=f.Client("test-review-limited-"+Guid.NewGuid(),true);
  var mine=await user.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");var publicId=(Guid)mine!["public_id"]!;
  var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
  await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Suspended',display_name='Test İnceleme',verified_email='review@example.test',status_reason='İnceleme gerekçesi' WHERE id=@u",default,("u",f.UserId));
  (await user.PostAsJsonAsync("/api/v1/access/appeals",new AppealInput("Kararın incelenmesini istiyorum."))).EnsureSuccessStatusCode();
  var id=(Guid)(await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status"))!["appeals"]![0]!["id"]!;
  var page=(int)(await Database.Query(db,"SELECT (count(*)/24)::int+1 AS page FROM hotcollect.account_appeals WHERE (status='Pending' OR (status='Resolved' AND decision IS NULL)) AND (created_at,id)<(SELECT created_at,id FROM hotcollect.account_appeals WHERE id=@id)",default,("id",id)))[0]["page"]!;
  async Task<JsonNode> Read(HttpClient c)=>(await c.GetFromJsonAsync<JsonArray>("/api/v1/access/appeals?page="+page))!.Single(r=>(Guid)r!["id"]! == id)!;
  var row=await Read(admin);Assert.Equal("Test İnceleme",(string)row["display_name"]!);Assert.Equal("review@example.test",(string)row["verified_email"]!);Assert.Equal((string)mine["username"]!,(string)row["username"]!);Assert.Equal("İnceleme gerekçesi",(string)row["status_reason"]!);Assert.Equal(publicId,(Guid)row["public_id"]!);Assert.DoesNotContain(f.UserId,row.ToJsonString());
  await limited.GetAsync("/api/v1/session");var limitedUser=(string)(await Database.Query(db,"SELECT id FROM hotcollect.users WHERE public_id=@id",default,("id",(Guid)(await limited.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!["public_id"]!)))[0]["id"]!;
  await Database.Execute(db,"INSERT INTO hotcollect.admin_grants(user_id,role,permissions,active,added_by,changed_by,reason) VALUES(@u,'Admin',ARRAY['UsersRestrict'],true,@u,@u,'Test only')",default,("u",limitedUser));
  var restricted=await Read(limited);Assert.Null(restricted["verified_email"]);Assert.False((bool)restricted["identity_visible"]!);
  Assert.Equal(HttpStatusCode.Forbidden,(await user.GetAsync("/api/v1/access/appeals")).StatusCode);
  await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Deleted',display_name='Silinmiş kullanıcı',verified_email=NULL WHERE id=@u",default,("u",f.UserId));
  var deleted=await Read(admin);Assert.Null(deleted["verified_email"]);Assert.Null(deleted["username"]);Assert.Null(deleted["profile_name"]);Assert.Equal("Silinmiş kullanıcı",(string)deleted["display_name"]!);Assert.Equal(0,f.Analyzer.Calls);
 }
}
