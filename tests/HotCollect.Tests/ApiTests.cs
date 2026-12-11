using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Text.Encodings.Web;
using HotCollect;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Xunit;

public class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> options, ILoggerFactory logger, UrlEncoder encoder) : AuthenticationHandler<AuthenticationSchemeOptions>(options, logger, encoder)
{
    protected override Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        if (!Request.Headers.TryGetValue("Test-User", out var user)) return Task.FromResult(AuthenticateResult.NoResult());
        var identity = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, user.ToString()), new Claim(ClaimTypes.Name, "Test Collector")], "Test");
        return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), "Test")));
    }
}
public sealed class Factory : WebApplicationFactory<Program>
{
    readonly string directory = Path.Combine(Path.GetTempPath(), "hotcollect-test-" + Guid.NewGuid());
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.ConfigureServices(s => { s.RemoveAll<GarageStore>(); s.AddSingleton(new GarageStore(directory)); s.AddAuthentication(o => { o.DefaultAuthenticateScheme = "Test"; o.DefaultChallengeScheme = "Test"; }).AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", _ => { }); });
    }
    protected override void Dispose(bool disposing) { base.Dispose(disposing); if (Directory.Exists(directory)) Directory.Delete(directory, true); }
}
public class ApiTests
{
    static HttpClient User(Factory f, string id) { var c = f.CreateClient(); c.DefaultRequestHeaders.Add("Test-User", id); c.DefaultRequestHeaders.Add("X-HotCollect", "1"); return c; }
    [Fact] public async Task GoogleAuthenticationIsDisabledByDefault()
    {
        using var f = new Factory(); using var c = f.CreateClient(new() { AllowAutoRedirect = false });
        var session = await c.GetFromJsonAsync<System.Text.Json.Nodes.JsonObject>("/api/session");
        Assert.False((bool)session!["authenticationEnabled"]!);
        Assert.False((bool)session["googleConfigured"]!);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await c.GetAsync("/auth/google")).StatusCode);
    }
    [Fact] public async Task AnonymousCannotAccessPrivateData()
    {
        using var f = new Factory(); using var c = f.CreateClient();
        foreach (var path in new[] { "/api/garage", "/api/catalog", "/api/export", "/api/export.csv", "/api/export.xlsx" }) Assert.Equal(HttpStatusCode.Unauthorized, (await c.GetAsync(path)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PutAsJsonAsync("/api/garage", new { })).StatusCode);
    }
    [Fact] public async Task UserDataIsIsolatedAndStaleWritesFail()
    {
        using var f = new Factory(); using var a = User(f, "alice"); using var b = User(f, "bob");
        var garage = new Garage { Cars = [new Car { Name = "Porsche", Quantity = 2 }] };
        Assert.Equal(HttpStatusCode.OK, (await a.PutAsJsonAsync("/api/garage", new { garage, version = 0 })).StatusCode);
        var own = await a.GetFromJsonAsync<System.Text.Json.Nodes.JsonObject>("/api/garage"); var other = await b.GetFromJsonAsync<System.Text.Json.Nodes.JsonObject>("/api/garage");
        Assert.Single(own!["garage"]!["cars"]!.AsArray()); Assert.Empty(other!["garage"]!["cars"]!.AsArray());
        Assert.Equal(HttpStatusCode.Conflict, (await a.PutAsJsonAsync("/api/garage", new { garage, version = 0 })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await a.PutAsJsonAsync("/api/garage", new { garage, version = 1 })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await b.PutAsJsonAsync("/api/garage", new { garage, version = 7 })).StatusCode);
    }
    [Fact] public async Task CrossOriginWritesAreRejected()
    {
        using var f = new Factory(); using var c = User(f, "x"); c.DefaultRequestHeaders.Add("Origin", "https://evil.example");
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PutAsJsonAsync("/api/garage", new { garage = new Garage(), version = 0 })).StatusCode);
    }
    [Fact] public async Task InvalidQuantityAndListsRejected()
    {
        using var f = new Factory(); using var c = User(f, "x");
        foreach (var car in new[] { new Car { Name = "X", Quantity = 0 }, new Car { Name = "X", Lists = ["Missing"] }, new Car { Name = "X", Photo = "data:text/html;base64,PHNjcmlwdD4=" } })
            Assert.Equal(HttpStatusCode.BadRequest, (await c.PutAsJsonAsync("/api/garage", new { garage = new Garage { Cars = [car] }, version = 0 })).StatusCode);
    }
    [Fact] public async Task ImportedDefaultsReturnedToClient()
    {
        using var f = new Factory(); using var c = User(f, "x"); var response = await c.PutAsJsonAsync("/api/garage", new { garage = new { cars = new[] { new { name = "Imported" } }, lists = new[] { "Koleksiyonum" } }, version = 0 });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode); var body = await response.Content.ReadFromJsonAsync<System.Text.Json.Nodes.JsonObject>();
        Assert.Equal(1, (int)body!["garage"]!["cars"]![0]!["quantity"]!); Assert.Equal("Koleksiyonum", (string)body["garage"]!["cars"]![0]!["lists"]![0]!);
    }
    [Fact] public async Task ExportAndCsvFormulaSafety()
    {
        using var f = new Factory(); using var c = User(f, "x"); var garage = new Garage { Cars = [new Car { Name = "=1+1", Quantity = 2 }] };
        await c.PutAsJsonAsync("/api/garage", new { garage, version = 0 }); Assert.Equal(2, (await c.GetFromJsonAsync<Garage>("/api/export"))!.Cars.Single().Quantity);
        Assert.Contains("'=1+1", await c.GetStringAsync("/api/export.csv"));
    }
    [Fact] public async Task XlsxUsesTextCellsAndValidXml()
    {
        using var f = new Factory(); using var c = User(f, "x"); await c.PutAsJsonAsync("/api/garage", new { garage = new Garage { Cars = [new Car { Name = "=SUM(1,2)", Notes = "<test>& içerik" }] }, version = 0 });
        using var zip = new System.IO.Compression.ZipArchive(new MemoryStream(await c.GetByteArrayAsync("/api/export.xlsx")));
        Assert.NotNull(zip.GetEntry("[Content_Types].xml")); using var reader = new StreamReader(zip.GetEntry("xl/worksheets/sheet1.xml")!.Open()); var text = await reader.ReadToEndAsync();
        System.Xml.Linq.XDocument.Parse(text); Assert.Contains("=SUM(1,2)", text); Assert.DoesNotContain("<f>", text); Assert.Contains("&lt;test&gt;&amp;", text);
    }
    [Fact] public async Task RecognitionWithoutKeyIsExplicit()
    {
        using var f = new Factory(); using var c = User(f, "x"); Assert.Equal(HttpStatusCode.ServiceUnavailable, (await c.PostAsJsonAsync("/api/recognize", new { images = Array.Empty<object>() })).StatusCode);
    }
    [Fact] public void PriceUsesComparableSalesOnly()
    {
        var now = DateTimeOffset.UtcNow; var sales = new[] { 100m, 110m, 120m, 130m, 10000m }.Select((price, i) => new Sale(i.ToString(), "variant", "mint", "carded", "TRY", price, now.AddDays(-2), true, "sold")).ToArray();
        Assert.Equal(new Estimate(110, 120, 130, 5, "TRY"), Valuation.Calculate(sales, "variant", "mint", "carded", "TRY", now));
        foreach (var bad in new[] { sales[4] with { Packaging = "loose" }, sales[4] with { VariantId = "other" }, sales[4] with { Condition = "worn" }, sales[4] with { Currency = "USD" }, sales[4] with { Verified = false }, sales[4] with { Status = "active" }, sales[4] with { SoldAt = now.AddYears(-1) }, sales[4] with { SoldAt = now.AddDays(1) }, sales[0] })
            Assert.Null(Valuation.Calculate(sales.Take(4).Append(bad), "variant", "mint", "carded", "TRY", now));
    }
}
