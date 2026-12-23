using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Nodes;
using HotCollect.Infrastructure;
using Microsoft.AspNetCore.Authentication.Google;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Xunit;

public sealed class MobileAuthTests
{
    const string State = "synthetic-app-state-0001";
    static readonly string Verifier = new('v', 64);
    static string Challenge(string verifier) => WebEncoders.Base64UrlEncode(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));

    sealed class FakeGoogle(string subject) : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            object body = request.Method == HttpMethod.Post
                ? new { access_token = "synthetic-access-token", token_type = "Bearer", expires_in = 3600 }
                : new { id = subject, name = "Synthetic User", email = subject + "@example.test", verified_email = true };
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(body) });
        }
    }

    static HttpClient Browser(GoogleFactory factory) => factory.CreateClient(new() { AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") });
    static HttpClient App(GoogleFactory factory, string? token = null)
    {
        var client = factory.CreateClient(new() { HandleCookies = false, AllowAutoRedirect = false, BaseAddress = new Uri("https://localhost:3000") });
        client.DefaultRequestHeaders.Add("X-HotCollect", "1");
        if (token is not null) client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }
    static void UseGoogle(GoogleFactory factory, string subject) =>
        factory.Services.GetRequiredService<IOptionsMonitor<GoogleOptions>>().Get(GoogleDefaults.AuthenticationScheme).Backchannel = new HttpClient(new FakeGoogle(subject));

    static async Task<HttpResponseMessage> SignIn(HttpClient browser, string query = "code=synthetic-code")
    {
        var start = await browser.GetAsync($"/auth/mobile?state={State}&code_challenge={Challenge(Verifier)}");
        var google = QueryHelpers.ParseQuery(start.Headers.Location!.Query);
        Assert.Equal("select_account", google["prompt"]);
        Assert.Equal("https://localhost:3000/signin-google", google["redirect_uri"]);
        return await browser.GetAsync($"/signin-google?{query}&state={Uri.EscapeDataString(google["state"].ToString())}");
    }
    static async Task<string> Code(HttpClient browser)
    {
        var done = await SignIn(browser);
        Assert.Equal("hotcollect", done.Headers.Location!.Scheme);
        var result = QueryHelpers.ParseQuery(done.Headers.Location.Query);
        Assert.Equal(State, result["state"]);
        Assert.False(done.Headers.TryGetValues("Set-Cookie", out var cookies) && cookies.Any(c => c.StartsWith("hotcollect.session=") && !c.Contains("expires=Thu, 01 Jan 1970")));
        return result["code"].ToString();
    }
    static async Task<bool> SignedIn(HttpClient client) => (bool)(await client.GetFromJsonAsync<JsonObject>("/api/v1/session"))!["authenticated"]!;

    [PostgresFact] public async Task GoogleSignInGivesRevocableBearerSessionWithoutWebCookie()
    {
        var subject = "synthetic-mobile-" + Guid.NewGuid();
        using var factory = new GoogleFactory(true); using var browser = Browser(factory); UseGoogle(factory, subject);
        var code = await Code(browser);
        Assert.False(await SignedIn(browser));
        using var anonymous = App(factory);
        var response = await anonymous.PostAsJsonAsync("/auth/mobile/token", new { code, verifier = Verifier });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var token = (string)(await response.Content.ReadFromJsonAsync<JsonObject>())!["token"]!;
        using var app = App(factory, token);
        var session = await app.GetFromJsonAsync<JsonObject>("/api/v1/session");
        Assert.True((bool)session!["authenticated"]!); Assert.Equal(subject + "@example.test", (string?)session["email"]);
        Assert.False((bool)session["developmentLogin"]!); Assert.False((bool)session["admin"]!);
        Assert.Equal(HttpStatusCode.OK, (await app.GetAsync("/api/v1/lists")).StatusCode);
        // The code works once.
        Assert.Equal(HttpStatusCode.BadRequest, (await anonymous.PostAsJsonAsync("/auth/mobile/token", new { code, verifier = Verifier })).StatusCode);
        // Signing out ends the session on the server, not only in the app.
        Assert.Equal(HttpStatusCode.NoContent, (await app.PostAsJsonAsync("/api/v1/logout", new { })).StatusCode);
        Assert.False(await SignedIn(app)); Assert.Equal(HttpStatusCode.Unauthorized, (await app.GetAsync("/api/v1/lists")).StatusCode);
    }

    [PostgresFact] public async Task WrongVerifierConsumesTheCode()
    {
        using var factory = new GoogleFactory(true); using var browser = Browser(factory); UseGoogle(factory, "synthetic-mobile-" + Guid.NewGuid());
        var code = await Code(browser); using var app = App(factory);
        Assert.Equal(HttpStatusCode.BadRequest, (await app.PostAsJsonAsync("/auth/mobile/token", new { code, verifier = new string('x', 64) })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await app.PostAsJsonAsync("/auth/mobile/token", new { code, verifier = Verifier })).StatusCode);
    }

    [PostgresTheory]
    [InlineData("last_used_at=now()-interval '8 days'")]
    [InlineData("created_at=now()-interval '31 days'")]
    public async Task IdleAndOldSessionsExpire(string change)
    {
        var subject = "synthetic-mobile-" + Guid.NewGuid();
        using var factory = new GoogleFactory(true); using var browser = Browser(factory); UseGoogle(factory, subject);
        var code = await Code(browser); using var anonymous = App(factory);
        var token = (string)(await (await anonymous.PostAsJsonAsync("/auth/mobile/token", new { code, verifier = Verifier })).Content.ReadFromJsonAsync<JsonObject>())!["token"]!;
        using var app = App(factory, token); Assert.True(await SignedIn(app));
        await using var db = await factory.Services.GetRequiredService<Database>().Open(default);
        Assert.Equal(1, await Database.Execute(db, $"UPDATE hotcollect.mobile_sessions SET {change} WHERE user_id=@u", default, ("u", subject)));
        Assert.False(await SignedIn(app));
    }

    [PostgresFact] public async Task CancelReturnsToTheAppAndBadRequestsAreRejected()
    {
        using var factory = new GoogleFactory(true); using var browser = Browser(factory);
        var cancelled = await SignIn(browser, "error=access_denied");
        Assert.Equal($"hotcollect://auth?error=google&state={State}", cancelled.Headers.Location!.OriginalString);
        Assert.Equal(HttpStatusCode.BadRequest, (await browser.GetAsync("/auth/mobile?state=short&code_challenge=" + Challenge(Verifier))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await browser.GetAsync($"/auth/mobile?state={State}&code_challenge=plain")).StatusCode);
        using var forged = App(factory, new string('a', 43)); Assert.False(await SignedIn(forged));
        // Writes keep the CSRF header rule for the app too.
        using var bare = factory.CreateClient(); Assert.Equal(HttpStatusCode.Forbidden, (await bare.PostAsJsonAsync("/auth/mobile/token", new { })).StatusCode);
    }

    [PostgresFact] public async Task WebSignInStillUsesTheCookie()
    {
        using var factory = new GoogleFactory(true); using var browser = Browser(factory); UseGoogle(factory, "synthetic-web-" + Guid.NewGuid());
        var start = await browser.GetAsync("/auth/google?returnUrl=/u/x");
        var done = await browser.GetAsync("/signin-google?code=c&state=" + Uri.EscapeDataString(QueryHelpers.ParseQuery(start.Headers.Location!.Query)["state"].ToString()));
        Assert.Equal("/u/x", done.Headers.Location!.OriginalString); Assert.True(await SignedIn(browser));
    }
}
