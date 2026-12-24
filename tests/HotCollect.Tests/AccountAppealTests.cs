using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
public class AccountAppealTests
{
 [PostgresFact]public async Task SuspendedUserCanAppealOnceAndStatusReflectsReview()
 {
  using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client("test-appeal-admin-"+Guid.NewGuid(),true);
  await user.GetAsync("/api/v1/session");var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
  await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Suspended' WHERE id=@u",default,("u",f.UserId));
  var before=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.True((bool)before!["appeal"]!["canSubmit"]!);
  var responses=await Task.WhenAll(Enumerable.Range(0,3).Select(_=>user.PostAsJsonAsync("/api/v1/access/appeals",new AppealInput("Kararın tekrar değerlendirilmesini istiyorum."))));
  Assert.Single(responses,r=>r.StatusCode==HttpStatusCode.NoContent);Assert.Equal(2,responses.Count(r=>r.StatusCode==HttpStatusCode.Conflict));
  var pending=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.False((bool)pending!["appeal"]!["canSubmit"]!);Assert.True((bool)pending["appeal"]!["pending"]!);Assert.Contains("inceleme",(string)pending["appeal"]!["reason"]!);Assert.Single(pending["appeals"]!.AsArray());
  var id=(Guid)pending["appeals"]![0]!["id"]!;(await admin.PutAsJsonAsync("/api/v1/access/appeals/"+id,new AccountAppealDecisionInput("Rejected","Başvurunuz incelendi.",1,1))).EnsureSuccessStatusCode();
  var resolved=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.Equal("Resolved",(string)resolved!["appeals"]![0]!["status"]!);Assert.True((bool)resolved["appeal"]!["canSubmit"]!);
  await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Active' WHERE id=@u",default,("u",f.UserId));
  var active=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.False((bool)active!["appeal"]!["canSubmit"]!);Assert.Equal(0,f.Analyzer.Calls);
 }
 [PostgresTheory][InlineData(false)][InlineData(true)]public async Task DeletedUserCanAppealWithoutRegainingAccess(bool communityRestricted)
 {
  using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client("test-deleted-appeal-admin-"+Guid.NewGuid(),true);
  await user.GetAsync("/api/v1/session");var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
  Assert.Equal(HttpStatusCode.Conflict,(await user.PostAsJsonAsync("/api/v1/access/appeals",new AppealInput("Aktif hesap için açıklama."))).StatusCode);
  await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Deleted',community_restricted=@restricted WHERE id=@u",default,("u",f.UserId),("restricted",communityRestricted));
  var status=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.True((bool)status!["appeal"]!["canSubmit"]!);
  var results=await Task.WhenAll(Enumerable.Range(0,3).Select(_=>user.PostAsJsonAsync("/api/v1/access/appeals",new AppealInput("Silme kararının incelenmesini istiyorum."))));
  Assert.Single(results,r=>r.StatusCode==HttpStatusCode.NoContent);Assert.Equal(2,results.Count(r=>r.StatusCode==HttpStatusCode.Conflict));
  var pending=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.False((bool)pending!["appeal"]!["canSubmit"]!);Assert.Single(pending["appeals"]!.AsArray());var id=(Guid)pending["appeals"]![0]!["id"]!;
  // Oldest first and paged; the shared test database may hold earlier pending appeals.
  var queue=new List<JsonNode?>();for(var page=1;page<=50;page++){var part=(await admin.GetFromJsonAsync<JsonArray>("/api/v1/access/appeals?page="+page))!;queue.AddRange(part);if(part.Count<24)break;}
  Assert.Contains(queue,r=>(Guid)r!["id"]! == id && (string)r["account_status"]! == "Deleted");
  (await admin.PutAsJsonAsync("/api/v1/access/appeals/"+id,new AccountAppealDecisionInput("Rejected","Başvuru incelendi.",1,1))).EnsureSuccessStatusCode();
  var after=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.Equal("Deleted",(string)after!["account"]!["account_status"]!);Assert.Equal("Resolved",(string)after["appeals"]![0]!["status"]!);
  Assert.Equal(HttpStatusCode.Forbidden,(await user.GetAsync("/api/v1/collection")).StatusCode);Assert.Equal(0,f.Analyzer.Calls);
 }
}
