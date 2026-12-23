using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

/// <summary>An app from a store stays on phones for months. These tests hold the backend to what released versions send and read (contracts/).</summary>
public sealed class MobileContractTests
{
    static string Folder() { var d = new DirectoryInfo(AppContext.BaseDirectory); while (!Directory.Exists(Path.Combine(d!.FullName, "contracts"))) d = d.Parent; return Path.Combine(d.FullName, "contracts"); }
    public static TheoryData<string> Released() { var data = new TheoryData<string>(); foreach (var file in Directory.GetFiles(Folder(), "mobile-*.json")) data.Add(Path.GetFileName(file)); return data; }
    static JsonNode Contract(string file) => JsonNode.Parse(File.ReadAllText(Path.Combine(Folder(), file)))!;
    static string Shape(string path) => Regex.Replace(path, @"\{[^}]*\}", "{}").TrimEnd('/');

    [PostgresTheory, MemberData(nameof(Released))] public void EveryRouteOfAReleasedAppStillExists(string file)
    {
        using var factory = new GoogleFactory(true);
        var served = factory.Services.GetServices<EndpointDataSource>().SelectMany(x => x.Endpoints).OfType<RouteEndpoint>()
            .SelectMany(e => (e.Metadata.GetMetadata<HttpMethodMetadata>()?.HttpMethods ?? []).Select(m => m + " " + Shape("/" + e.RoutePattern.RawText!.TrimStart('/')))).ToHashSet(StringComparer.OrdinalIgnoreCase);
        // A literal segment of the app may be served by a parameter, for example /garages/{}/follow by /garages/{id}/{action}.
        bool Serves(string route) => served.Contains(route) || served.Any(s => Regex.IsMatch(route, "^" + Regex.Escape(s).Replace(@"\{}", "[^/]+") + "$", RegexOptions.IgnoreCase));
        Assert.Empty(Contract(file)["routes"]!.AsArray().Select(x => (string)x!).Where(x => !Serves(x)));
    }

    static JsonNode? At(JsonNode? node, string path)
    {
        foreach (var part in path.Split('.')) node = node is JsonArray list ? int.Parse(part) < list.Count ? list[int.Parse(part)] : null : node?[part];
        return node;
    }
    static string Kind(JsonNode? node) => node?.GetValueKind() switch { JsonValueKind.True or JsonValueKind.False => "bool", { } kind => kind.ToString().ToLowerInvariant(), _ => "missing" };

    [PostgresTheory, MemberData(nameof(Released))] public async Task AReleasedAppCanStillReadAndWrite(string file)
    {
        using var factory = new GoogleFactory(true);
        var user = "synthetic-contract-" + Guid.NewGuid();
        await factory.Services.GetRequiredService<Database>().EnsureUser(user, default, "Synthetic Contract");
        var identity = new System.Security.Claims.ClaimsIdentity([new(System.Security.Claims.ClaimTypes.NameIdentifier, user), new(System.Security.Claims.ClaimTypes.Name, "Synthetic Contract")], "Test");
        var token = await factory.Services.GetRequiredService<MobileAuth>().StartSession(new AuthenticationTicket(new(identity), MobileAuth.Scheme), new DefaultHttpContext(), default);
        using var app = factory.CreateClient(new() { HandleCookies = false, AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") });
        app.DefaultRequestHeaders.Add("X-HotCollect", "1"); app.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        // The bodies below are literal: using today's C# records here would hide a renamed field.
        async Task<JsonNode?> Send(string method, string path, string body)
        {
            var r = await app.SendAsync(new(new(method), "/api/v1" + path) { Content = new StringContent(body, Encoding.UTF8, "application/json") });
            var text = await r.Content.ReadAsStringAsync(); Assert.True(r.IsSuccessStatusCode, $"{method} {path}: {(int)r.StatusCode} {text}"); return text == "" ? null : JsonNode.Parse(text);
        }
        try
        {
            await Send("PUT", "/community/mine/username", $$"""{"username":"contract-{{Guid.NewGuid().ToString("N")[..12]}}"}""");
            var problems = new List<string>();
            foreach (var (path, fields) in Contract(file)["reads"]!.AsObject())
            {
                var response = await app.GetAsync("/api/v1" + path);
                if (response.StatusCode != HttpStatusCode.OK) { problems.Add($"{path}: {(int)response.StatusCode}"); continue; }
                var data = JsonNode.Parse(await response.Content.ReadAsStringAsync());
                problems.AddRange(fields!.AsObject().Where(f => Kind(At(data, f.Key)) != (string)f.Value!).Select(f => $"{path} {f.Key}: {Kind(At(data, f.Key))}, expected {f.Value}"));
            }
            Assert.Empty(problems);
            var variant = (string)At(JsonNode.Parse(await app.GetStringAsync("/api/v1/catalog?page=1&pageSize=1")), "items.0.variant_id")!;
            await Send("POST", "/collection", $$$"""{"variantId":"{{{variant}}}","addCopy":false,"instance":{"condition":"Unknown","packaging":"Unknown","purchasePrice":null,"currency":"TRY","purchaseDate":null,"notes":"","version":1}}""");
            var mine = JsonNode.Parse(await app.GetStringAsync("/api/v1/collection?page=1&pageSize=20"));
            Assert.Equal(variant, (string?)At(mine, "items.0.variant_id"));
            await Send("POST", "/lists", """{"name":"Contract","description":""}""");
            var list = JsonNode.Parse(await app.GetStringAsync("/api/v1/lists"))!.AsArray().Single(x => (string?)x!["name"] == "Contract")!;
            await Send("POST", $"/lists/{list["id"]}/items", $$"""{"variantId":"{{variant}}"}""");
            Assert.Equal(1, (int)At(JsonNode.Parse(await app.GetStringAsync($"/api/v1/lists/{list["id"]}/items")), "total")!);
            await Send("POST", "/logout", "{}");
            Assert.Equal(HttpStatusCode.Unauthorized, (await app.GetAsync("/api/v1/lists")).StatusCode);
        }
        finally
        {
            await using var db = await factory.Services.GetRequiredService<Database>().Open(default);
            await Database.Execute(db, "SELECT hotcollect.erase_account(@u)", default, ("u", user));
        }
    }
}
