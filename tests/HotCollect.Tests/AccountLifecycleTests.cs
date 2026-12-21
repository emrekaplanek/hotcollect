using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using HotCollect.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Xunit;
public class AccountLifecycleTests
{
 static async Task<(Guid Id,int Version)> Identity(HttpClient c){var p=await c.GetFromJsonAsync<JsonObject>("/api/v1/community/mine");var s=await c.GetFromJsonAsync<JsonObject>("/api/v1/session");return ((Guid)p!["public_id"]!,1);}
 static async Task<Guid> Appeal(HttpClient c){(await c.PostAsJsonAsync("/api/v1/access/appeals",new AppealInput("Kararın incelenmesini istiyorum."))).EnsureSuccessStatusCode();return (Guid)(await c.GetFromJsonAsync<JsonObject>("/api/v1/access/status"))!["appeals"]![0]!["id"]!;}
 [PostgresTheory][InlineData("Approved")][InlineData("Rejected")]
 public async Task DeactivationKeepsDataAndDecisionControlsAccessAtomically(string decision)
 {
  using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client("test-lifecycle-admin-"+Guid.NewGuid(),true);var (publicId,_)=await Identity(user);
  var catalog=await user.GetFromJsonAsync<JsonObject>("/api/v1/catalog?q=CFH97");var variant=(Guid)catalog!["items"]![0]!["variant_id"]!;
  (await user.PostAsJsonAsync("/api/v1/collection",new CollectionInput(variant,new(Notes:"Preserved note")))).EnsureSuccessStatusCode();
  var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
  await Database.Execute(db,"UPDATE hotcollect.users SET display_name='Preserved Name',verified_email='retained@example.test' WHERE id=@u",default,("u",f.UserId));
  (await admin.PutAsJsonAsync("/api/v1/access/users/"+publicId+"/status",new AccountActionInput("Inactive","Deactivation test",1))).EnsureSuccessStatusCode();
  Assert.Equal(HttpStatusCode.Forbidden,(await user.GetAsync("/api/v1/collection")).StatusCode);
  var data=(await Database.Query(db,"SELECT display_name,verified_email,(SELECT count(*) FROM hotcollect.collection_items WHERE user_id=@u) AS items,(SELECT count(*) FROM hotcollect.lists WHERE user_id=@u) AS lists FROM hotcollect.users WHERE id=@u",default,("u",f.UserId)))[0];
  Assert.Equal("Preserved Name",data["display_name"]);Assert.Equal("retained@example.test",data["verified_email"]);Assert.Equal(1L,data["items"]);Assert.Equal(3L,data["lists"]);
  var id=await Appeal(user);var input=new AccountAppealDecisionInput(decision,"Test decision",1,2);
  (await admin.PutAsJsonAsync("/api/v1/access/appeals/"+id,input)).EnsureSuccessStatusCode();
  Assert.Equal(decision=="Approved"?HttpStatusCode.OK:HttpStatusCode.Forbidden,(await user.GetAsync("/api/v1/collection")).StatusCode);
  var status=await user.GetFromJsonAsync<JsonObject>("/api/v1/access/status");Assert.Equal(decision=="Approved"?"Active":"Inactive",(string)status!["account"]!["account_status"]!);Assert.Equal(decision,(string)status["appeals"]![0]!["decision"]!);
  Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/access/appeals/"+id,input)).StatusCode);Assert.Equal(0,f.Analyzer.Calls);
 }
 [PostgresFact]public async Task LegacyResolvedReplyCanBeAcceptedOnceAndCreatesOnlyEmptyEssentialModules()
 {
  using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client("test-legacy-reactivate-"+Guid.NewGuid(),true);await Identity(user);
  var database=f.Services.GetRequiredService<Database>();await using var db=await database.Open(default);
  await Database.Execute(db,"UPDATE hotcollect.users SET account_status='Deleted',verified_email=NULL,display_name='Silinmiş kullanıcı' WHERE id=@u",default,("u",f.UserId));
  await Database.Execute(db,"DELETE FROM hotcollect.garage_spaces WHERE user_id=@u; DELETE FROM hotcollect.garages WHERE user_id=@u; DELETE FROM hotcollect.lists WHERE user_id=@u",default,("u",f.UserId));
  var id=await Appeal(user);await Database.Execute(db,"UPDATE hotcollect.account_appeals SET status='Resolved',resolution='Old text-only response' WHERE id=@id",default,("id",id));
  (await admin.PutAsJsonAsync("/api/v1/access/appeals/"+id,new AccountAppealDecisionInput("Approved","Legacy acceptance",1,1))).EnsureSuccessStatusCode();
  Assert.Equal(HttpStatusCode.OK,(await user.GetAsync("/api/v1/collection")).StatusCode);Assert.Equal(3,(await user.GetFromJsonAsync<JsonArray>("/api/v1/lists"))!.Count);
  Assert.Single((await user.GetFromJsonAsync<JsonObject>("/api/v1/community/spaces"))!["items"]!.AsArray());Assert.False((bool)(await user.GetFromJsonAsync<JsonObject>("/api/v1/community/mine"))!["public"]!);
  Assert.Equal(0,(int)(await user.GetFromJsonAsync<JsonObject>("/api/v1/collection"))!["total"]!);Assert.Equal(0,f.Analyzer.Calls);
 }
 [PostgresFact]public async Task StaleAccountStateAndConcurrentDecisionsCannotOverrideEachOther()
 {
  using var f=new MvpFactory();using var user=f.Client();using var admin=f.Client("test-decision-admin-"+Guid.NewGuid(),true);var (id,_)=await Identity(user);
  (await admin.PutAsJsonAsync("/api/v1/access/users/"+id+"/status",new AccountActionInput("Inactive","Test",1))).EnsureSuccessStatusCode();var appeal=await Appeal(user);
  (await admin.PutAsJsonAsync("/api/v1/access/users/"+id+"/status",new AccountActionInput("Banned","New restriction",2))).EnsureSuccessStatusCode();
  Assert.Equal(HttpStatusCode.Conflict,(await admin.PutAsJsonAsync("/api/v1/access/appeals/"+appeal,new AccountAppealDecisionInput("Approved","Stale",1,2))).StatusCode);
  var decisions=await Task.WhenAll(new[]{"Approved","Rejected"}.Select(d=>admin.PutAsJsonAsync("/api/v1/access/appeals/"+appeal,new AccountAppealDecisionInput(d,"Concurrent decision",1,3))));
  Assert.Single(decisions,r=>r.StatusCode==HttpStatusCode.NoContent);Assert.Single(decisions,r=>r.StatusCode==HttpStatusCode.Conflict);Assert.Equal(0,f.Analyzer.Calls);
 }
}
