using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
using Xunit;

[CollectionDefinition("CollectorTools", DisableParallelization = true)]
public class CollectorToolsCollection { }

[Collection("CollectorTools")]
public class CollectorToolsTests
{
    static async Task<(Guid Variant, Guid Item, JsonObject Copy)[]> Seed(HttpClient client)
    {
        var catalog = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?pageSize=2");
        foreach (var row in catalog!["items"]!.AsArray())
            (await client.PostAsJsonAsync("/api/v1/collection", new CollectionInput(Guid.Parse((string)row!["variant_id"]!), new(PurchasePrice: 42, Notes: "Korunmalı")))).EnsureSuccessStatusCode();
        var collection = await client.GetFromJsonAsync<JsonObject>("/api/v1/collection");
        var result = new List<(Guid, Guid, JsonObject)>();
        foreach (var row in collection!["items"]!.AsArray())
        {
            var item = Guid.Parse((string)row!["id"]!);
            var copies = await client.GetFromJsonAsync<JsonArray>($"/api/v1/collection/{item}/instances");
            result.Add((Guid.Parse((string)row["variant_id"]!), item, copies![0]!.AsObject()));
        }
        return result.ToArray();
    }
    static InstanceVersion Version(JsonObject copy, int? version = null) => new(Guid.Parse((string)copy["id"]!), version ?? (int)copy["version"]!);

    [PostgresFact] public async Task BulkEditIsAtomicAndPreservesOtherFields()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var rows = await Seed(client);
        var snapshots = rows.Select(r => Version(r.Copy)).ToArray();
        (await client.PutAsJsonAsync("/api/v1/instances/bulk", new BulkInstanceInput(snapshots, Packaging: "Carded"))).EnsureSuccessStatusCode();
        foreach (var row in rows)
        {
            var copies = await client.GetFromJsonAsync<JsonArray>($"/api/v1/collection/{row.Item}/instances");
            Assert.Equal("Carded", (string)copies![0]!["packaging"]!);
            Assert.Equal("Unknown", (string)copies[0]!["condition"]!);
            Assert.Equal(42m, (decimal)copies[0]!["purchase_price"]!);
            Assert.Equal("Korunmalı", (string)copies[0]!["notes"]!);
        }
        // Make the stale copy last in lock order so an earlier write must roll back.
        var ordered = snapshots.OrderBy(s => s.Id).ToArray();
        var conflict = new[] { ordered[0] with { Version = ordered[0].Version + 1 }, ordered[1] };
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync("/api/v1/instances/bulk", new BulkInstanceInput(conflict, Condition: "Worn"))).StatusCode);
        foreach (var row in rows)
        {
            var copies = await client.GetFromJsonAsync<JsonArray>($"/api/v1/collection/{row.Item}/instances");
            Assert.Equal("Unknown", (string)copies![0]!["condition"]!);
            Assert.Equal(2, (int)copies[0]!["version"]!);
        }
    }
    [PostgresFact] public async Task BulkOperationsRejectForeignOwnershipAndInvalidInputs()
    {
        using var factory = new MvpFactory(); using var owner = factory.Client(); using var other = factory.Client(factory.UserId + "-other");
        var rows = await Seed(owner); var versions = rows.Select(r => Version(r.Copy)).ToArray();
        Assert.Equal(HttpStatusCode.NotFound, (await other.PutAsJsonAsync("/api/v1/instances/bulk", new BulkInstanceInput(versions, Packaging:"Loose"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PutAsJsonAsync("/api/v1/instances/bulk", new BulkInstanceInput(versions))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PutAsJsonAsync("/api/v1/instances/bulk", new BulkInstanceInput([versions[0],versions[0]], Packaging:"Loose"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PutAsJsonAsync("/api/v1/instances/bulk", new BulkInstanceInput(versions, Packaging:"invalid"))).StatusCode);
        var lists = await owner.GetFromJsonAsync<JsonArray>("/api/v1/lists"); var list = (string)lists![0]!["id"]!;
        var body = new BulkListInput(rows.Select(r => r.Variant).ToArray());
        Assert.Equal(HttpStatusCode.NotFound, (await other.PostAsJsonAsync($"/api/v1/lists/{list}/items/bulk",body)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync($"/api/v1/lists/{list}/items/bulk",new BulkListInput([]))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await owner.PostAsJsonAsync($"/api/v1/lists/{list}/items/bulk",new BulkListInput([body.VariantIds[0],body.VariantIds[0]]))).StatusCode);
        // A missing variant after a valid one must roll back the entire list operation.
        Assert.Equal(HttpStatusCode.NotFound, (await owner.PostAsJsonAsync($"/api/v1/lists/{list}/items/bulk",new BulkListInput([body.VariantIds[0],Guid.NewGuid()]))).StatusCode);
        var empty = await owner.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{list}/items"); Assert.Empty(empty!["items"]!.AsArray());
        (await owner.PostAsJsonAsync($"/api/v1/lists/{list}/items/bulk",body)).EnsureSuccessStatusCode();
        (await owner.PostAsJsonAsync($"/api/v1/lists/{list}/items/bulk",body)).EnsureSuccessStatusCode();
        var filled = await owner.GetFromJsonAsync<JsonObject>($"/api/v1/lists/{list}/items"); Assert.Equal(2,filled!["items"]!.AsArray().Count);
        var collection = await owner.GetFromJsonAsync<JsonObject>("/api/v1/collection"); Assert.Equal(2,collection!["items"]!.AsArray().Count);
        Assert.Equal(HttpStatusCode.BadRequest,(await owner.GetAsync("/api/v1/hot-points/history?page=0")).StatusCode);
        var history = await other.GetFromJsonAsync<JsonObject>("/api/v1/hot-points/history"); Assert.Empty(history!["items"]!.AsArray());
    }
}
