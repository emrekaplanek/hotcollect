using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Data.Sqlite;
using System.Net;
using System.Net.Http.Json;
using System.Security.Cryptography;
using Xunit;

public sealed class LocalImageTests
{
    [Fact]
    public async Task FirstReadyPositionWinsAndWalUpdatesRemainVisible()
    {
        var temp = Directory.CreateTempSubdirectory();
        try
        {
            var file = Path.Combine(temp.FullName, "photos.sqlite");
            using var db = new SqliteConnection($"Data Source={file};Pooling=false");
            db.Open();
            using var sql = db.CreateCommand();
            var id = Guid.NewGuid();
            var absent = Guid.NewGuid();
            string a = new('a', 64), b = new('b', 64);
            sql.CommandText = $"""
                PRAGMA journal_mode=WAL;
                CREATE TABLE links(variant_id TEXT, position INTEGER, url TEXT);
                CREATE TABLE photos(url TEXT, path TEXT, error TEXT);
                INSERT INTO links VALUES ('{id}',1,'x'),('{id}',2,'y'),('{id}',3,'z'),('{absent}',1,'other');
                INSERT INTO photos VALUES ('x',NULL,NULL),('y','/{a}.webp',NULL),('z','/{b}.webp',NULL),('other','/../secret.webp',NULL);
                """;
            sql.ExecuteNonQuery();
            var result = await LocalImages.Snapshot(file, default);
            Assert.Equal(new[] { a, b }, result[id]);
            Assert.False(result.ContainsKey(absent));
            sql.CommandText = $"UPDATE photos SET path='/{b}.webp' WHERE url='x'";
            sql.ExecuteNonQuery();
            Assert.Equal(new[] { b, a }, (await LocalImages.Snapshot(file, default))[id]);
        }
        finally { temp.Delete(true); }
    }

    [PostgresFact]
    public async Task LookupIsPrivateAndRejectsUnmappedFiles()
    {
        using var factory = new Factory();
        using var app = factory.WithWebHostBuilder(b => {
            b.UseSetting("ConnectionStrings:Catalog", Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")!);
            b.UseSetting("Database:AutoMigrate", "true");
        });
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-HotCollect", "1");
        const string url = "/api/v1/local-images";
        var id = Guid.NewGuid();
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsJsonAsync(url + "/lookup", new[] { id })).StatusCode);
        client.DefaultRequestHeaders.Add("Test-User", "image-test");
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync(url + "/lookup", new Guid[101])).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"{url}/{id}/unknown")).StatusCode);
    }

    [PostgresFact]
    public async Task OptionalMountedArchiveMatchesExpectedCdnContent()
    {
        if (Environment.GetEnvironmentVariable("IMAGE_TEST_ROOT") is not string root) return;
        var ready = Guid.Parse(Environment.GetEnvironmentVariable("IMAGE_TEST_READY")!);
        var missing = Guid.Parse(Environment.GetEnvironmentVariable("IMAGE_TEST_MISSING")!);
        var hash = Environment.GetEnvironmentVariable("IMAGE_TEST_HASH")!;
        using var factory = new Factory();
        using var app = factory.WithWebHostBuilder(b => {
            b.UseSetting("ConnectionStrings:Catalog", Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION")!);
            b.UseSetting("Database:AutoMigrate", "true");
            b.UseSetting("LocalImages:Directory", root);
            b.UseSetting("LocalImages:Router", Environment.GetEnvironmentVariable("IMAGE_TEST_ROUTER") ?? "http://host.docker.internal:8097/");
        });
        using var client = app.CreateClient();
        client.DefaultRequestHeaders.Add("X-HotCollect", "1");
        client.DefaultRequestHeaders.Add("Test-User", "image-test");
        const string url = "/api/v1/local-images";
        for (var attempt = 0; attempt < 100; attempt++)
        {
            var response = await client.PostAsJsonAsync(url + "/lookup", new[] { ready, missing });
            var data = await response.Content.ReadFromJsonAsync<Dictionary<Guid, string?>>();
            Assert.Null(data![missing]);
            if (data[ready] == hash) break;
            await Task.Delay(100);
        }
        var gallery = await client.GetFromJsonAsync<string[]>($"{url}/gallery/{ready}");
        Assert.NotNull(gallery);
        Assert.Equal(hash, gallery.First());
        Assert.Equal(gallery.Length, gallery.Distinct().Count());
        if (Environment.GetEnvironmentVariable("IMAGE_TEST_ORDER") is string order)
            Assert.Equal(order.Split(','), gallery);
        if (Environment.GetEnvironmentVariable("IMAGE_TEST_SINGLE") is string single)
            Assert.Single((await client.GetFromJsonAsync<string[]>($"{url}/gallery/{single}"))!);
        Assert.Empty((await client.GetFromJsonAsync<string[]>($"{url}/gallery/{missing}"))!);
        foreach (var entry in gallery)
        {
            var bytes = await client.GetByteArrayAsync($"{url}/{ready}/{entry}");
            Assert.Equal(entry, Convert.ToHexStringLower(SHA256.HashData(bytes)));
        }
        Assert.Equal(HttpStatusCode.NotFound, (await client.GetAsync($"{url}/{missing}/{hash}")).StatusCode);
    }
}
