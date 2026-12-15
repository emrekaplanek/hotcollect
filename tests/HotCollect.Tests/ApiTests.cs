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
        builder.ConfigureServices(s => { s.AddAuthentication(o => { o.DefaultAuthenticateScheme = "Test"; o.DefaultChallengeScheme = "Test"; }).AddScheme<AuthenticationSchemeOptions, TestAuth>("Test", _ => { }); });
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
    [Fact] public async Task CrossOriginWritesAreRejected()
    {
        using var f = new Factory(); using var c = User(f, "x"); c.DefaultRequestHeaders.Add("Origin", "https://evil.example");
        Assert.Equal(HttpStatusCode.Forbidden, (await c.PostAsync("/api/logout", null)).StatusCode);
    }
}
