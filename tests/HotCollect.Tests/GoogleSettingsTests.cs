using HotCollect.Infrastructure;
using Microsoft.Extensions.Configuration;
using Xunit;
using System.Net;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using System.Net.Http.Json;

public class GoogleSettingsTests
{
    [Theory]
    [InlineData(false, "client", "secret", false)]
    [InlineData(true, null, null, false)]
    [InlineData(true, "client", null, false)]
    [InlineData(true, "client", " ", false)]
    [InlineData(true, "client", "secret", true)]
    public void LoginRequiresEnabledFlagAndBothCredentials(bool enabled, string? id, string? secret, bool expected)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
            ["Authentication:Google:Enabled"] = enabled.ToString(),
            ["Authentication:Google:ClientId"] = id,
            ["Authentication:Google:ClientSecret"] = secret
        }).Build();
        Assert.Equal(expected, GoogleSettings.IsConfigured(config));
    }
}

public sealed class GoogleFactory(bool development = false) : WebApplicationFactory<Program>
{
    readonly string directory = Path.Combine(Path.GetTempPath(), "hotcollect-oauth-test-" + Guid.NewGuid());
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment(development ? "Development" : "Testing");
        if (development)
        {
            builder.UseSetting("ConnectionStrings:Catalog", Environment.GetEnvironmentVariable("HOTCOLLECT_TEST_CONNECTION") ?? "Host=localhost;Database=hotmigrator_test;Port=1");
            builder.UseSetting("Database:AutoMigrate", "true");
            builder.UseSetting("Development:LoginEnabled", "true");
            builder.UseSetting("Development:ProfileOwnerEmail", "admin@example.test");
        }
        builder.UseSetting("DataDirectory", directory);
        builder.UseSetting("Authentication:Google:Enabled", "true");
        builder.UseSetting("Authentication:Google:ClientId", "123-test.apps.googleusercontent.com");
        builder.UseSetting("Authentication:Google:ClientSecret", "synthetic-test-secret");
        builder.UseSetting("Authentication:AdminEmails", "admin@example.test,another-admin@example.test");
    }
    protected override void Dispose(bool disposing)
    { base.Dispose(disposing); if(Directory.Exists(directory)) Directory.Delete(directory,true); }
}

public sealed class GoogleFlowTests
{
    sealed class FakeGoogle(bool verified, string emailAddress = "admin@example.test") : HttpMessageHandler
    {
        readonly string subject="synthetic-google-"+Guid.NewGuid();
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken token)
        {
            object body=request.Method==HttpMethod.Post
                ? new {access_token="synthetic-access-token",token_type="Bearer",expires_in=3600}
                : new {id=subject,name="Synthetic User",email=emailAddress,verified_email=verified};
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK){Content=JsonContent.Create(body)});
        }
    }
    [Theory]
    [InlineData(true,"/#admin", "/")]
    [InlineData(true,"/en/app#admin", "/en/app")]
    [InlineData(true,"/tr/app#admin", "/tr/app")]
    [InlineData(false,"/en/app", "/en/app")]
    [InlineData(true,"/en/app#catalog", "/en/app#catalog")]
    [InlineData(false,"/", "/")]
    public async Task GoogleCallbackUsesVerifiedProviderEmailForRoleAndLanding(bool verified,string landing,string returnUrl)
    {
        using var factory=new GoogleFactory();using var client=factory.CreateClient(new(){AllowAutoRedirect=false,BaseAddress=new Uri("https://localhost:3000")});
        var options=factory.Services.GetRequiredService<IOptionsMonitor<GoogleOptions>>().Get(GoogleDefaults.AuthenticationScheme);
        using var backchannel=new HttpClient(new FakeGoogle(verified));options.Backchannel=backchannel;
        var challenge=await client.GetAsync("/auth/google?returnUrl="+Uri.EscapeDataString(returnUrl));
        var query=Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(challenge.Headers.Location!.Query);
        var response=await client.GetAsync("/signin-google?code=synthetic-code&state="+Uri.EscapeDataString(query["state"].ToString()));
        Assert.Equal("select_account", query["prompt"]);
        Assert.Equal(HttpStatusCode.Redirect,response.StatusCode);Assert.Equal(landing,response.Headers.Location!.OriginalString);
        var cookie=response.Headers.GetValues("Set-Cookie").Single(c=>c.StartsWith("hotcollect.session="));
        // Without an expiry the browser drops the cookie when it closes, and the member has to sign in again.
        Assert.Contains("expires=",cookie,StringComparison.OrdinalIgnoreCase);
        var value=cookie.Split(';')[0]["hotcollect.session=".Length..];
        var cookieOptions=factory.Services.GetRequiredService<IOptionsMonitor<CookieAuthenticationOptions>>().Get(CookieAuthenticationDefaults.AuthenticationScheme);
        var ticket=cookieOptions.TicketDataFormat.Unprotect(value);Assert.NotNull(ticket);Assert.Equal(verified,ticket.Principal.IsInRole("Admin"));
        var nextLogin = await client.GetAsync("/auth/google");
        var nextQuery = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(nextLogin.Headers.Location!.Query);
        Assert.Equal("select_account", nextQuery["prompt"]);
        Assert.False(nextQuery.ContainsKey("login_hint"));
    }
    [PostgresTheory]
    [InlineData("admin@example.test", true, true)]
    [InlineData("admin@example.test", false, false)]
    [InlineData("other@example.test", true, false)]
    [InlineData("another-admin@example.test", true, false)]
    public async Task ProfileSwitchRequiresVerifiedGoogleOwnerAndRestoresOriginalTicket(string email, bool verified, bool allowed)
    {
        using var factory = new GoogleFactory(true);
        using var client = factory.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") });
        client.DefaultRequestHeaders.Add("X-HotCollect", "1");
        Task<HttpResponseMessage> Switch(string mode) => client.PostAsJsonAsync("/api/v1/development-login/" + mode, new {});
        async Task<System.Text.Json.Nodes.JsonObject> Session() =>
            (await client.GetFromJsonAsync<System.Text.Json.Nodes.JsonObject>("/api/v1/session"))!;
        Assert.False((bool)(await Session())["developmentLogin"]!);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Switch("admin")).StatusCode);
        var options = factory.Services.GetRequiredService<IOptionsMonitor<GoogleOptions>>().Get(GoogleDefaults.AuthenticationScheme);
        using var backchannel = new HttpClient(new FakeGoogle(verified, email));
        options.Backchannel = backchannel;
        var challenge = await client.GetAsync("/auth/google");
        var query = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(challenge.Headers.Location!.Query);
        await client.GetAsync("/signin-google?code=synthetic-code&state=" + Uri.EscapeDataString(query["state"].ToString()));
        var original = await Session();
        Assert.True((bool)original["authenticated"]!);
        Assert.Equal(allowed, (bool)original["developmentLogin"]!);
        if (email.StartsWith("another-")) Assert.True((bool)original["admin"]!);
        foreach (var mode in new[] { "collector", "second", "admin", "owner" })
        {
            Assert.Equal(allowed ? HttpStatusCode.NoContent : HttpStatusCode.Forbidden, (await Switch(mode)).StatusCode);
            var current = await Session();
            if (!allowed || mode == "owner") Assert.Equal(original.ToJsonString(), current.ToJsonString());
            else
            {
                Assert.Equal(mode, (string?)current["developmentProfile"]);
                Assert.Equal(mode == "admin", (bool)current["admin"]!);
                Assert.Null(current["email"]);
            }
        }
        if (allowed) await Switch("second");
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/logout", null)).StatusCode);
        Assert.False((bool)(await Session())["authenticated"]!);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Switch("owner")).StatusCode);
    }

    [Fact] public async Task ConfiguredLoginRedirectsToGoogleWithLocalCallback()
    {
        using var factory = new GoogleFactory();
        using var client = factory.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("http://localhost:3000") });
        var response = await client.GetAsync("/auth/google");
        Assert.Equal(HttpStatusCode.Redirect, response.StatusCode);
        var uri = response.Headers.Location!;
        Assert.Equal("accounts.google.com", uri.Host);
        var query = Microsoft.AspNetCore.WebUtilities.QueryHelpers.ParseQuery(uri.Query);
        Assert.Equal("http://localhost:3000/signin-google", query["redirect_uri"]);
        Assert.Equal("code", query["response_type"]);
        Assert.Equal("select_account", query["prompt"]);
        Assert.False(query.ContainsKey("login_hint"));
        Assert.False(string.IsNullOrWhiteSpace(query["state"]));
        Assert.True(response.Headers.Contains("Set-Cookie"));
    }
    [Fact] public async Task MissingCorrelationReturnsControlledLoginError()
    {
        using var factory = new GoogleFactory();
        using var client = factory.CreateClient(new() { AllowAutoRedirect = false });
        var response = await client.GetAsync("/signin-google?error=access_denied");
        Assert.Equal(HttpStatusCode.Redirect,response.StatusCode);
        Assert.Equal("/?authError=google",response.Headers.Location!.OriginalString);
    }
}
