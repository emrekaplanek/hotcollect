using HotCollect.Application;
using Xunit;

public sealed class AdPolicyTests
{
    static readonly AdUnits App = new() { StoreReady = true, AppId = "ca-app-pub-1234567890123456~1234567890", Banner = "ca-app-pub-1234567890123456/1234567890" };
    static readonly AdSettings Ready = new() { Enabled = true, TestMode = false, Web = new() { ClientId = "ca-pub-1234567890123456", Slot = "1234567890", ConsentReady = true }, Android = App, Ios = App, Domains = [new() { Host = "ornek.com", Approved = true }] };

    [Fact] public void OnlyACompleteProductionConfigurationIsLive()
    {
        Assert.Equal("live", AdPolicy.Web(Ready, "production", "ORNEK.com.").Mode); Assert.Equal("live", AdPolicy.App(Ready, App, "production").Mode);
        foreach (var stage in new[] { "local", "development", "test", "unknown", "", "Production" }) { Assert.Equal("off", AdPolicy.Web(Ready, stage, "ornek.com").Mode); Assert.Equal("off", AdPolicy.App(Ready, App, stage).Mode); }
        foreach (var host in new[] { null, "", "www.ornek.com", "kotuornek.com", "ornek.com.kotu.com", "localhost", "hotcollect.emrekaplanek.com" }) Assert.Equal("off", AdPolicy.Web(Ready, "production", host).Mode);
        foreach (var a in new[] { new AdSettings(), Ready with { Enabled = false }, Ready with { KillSwitch = true }, Ready with { Domains = [] }, Ready with { Web = Ready.Web with { Enabled = false } }, Ready with { Web = Ready.Web with { ConsentReady = false } }, Ready with { Web = Ready.Web with { ManualAds = false } }, Ready with { Web = Ready.Web with { Slot = "" } }, Ready with { Catalog = false, Detail = false, Collection = false, Scan = false } })
        { var d = AdPolicy.Web(a, "production", "ornek.com"); Assert.Equal("off", d.Mode); Assert.NotEmpty(d.Reasons); }
        foreach (var u in new[] { App with { Enabled = false }, App with { StoreReady = false }, App with { Banner = "" }, App with { AppId = "ca-app-pub-3940256099942544~3347511713" } }) Assert.Equal("off", AdPolicy.App(Ready, u, "production").Mode);
        // Even a listed temporary address stays closed, however it got into the database.
        Assert.Equal("off", AdPolicy.Web(Ready with { Domains = [new() { Host = "hotcollect.emrekaplanek.com", Approved = true }] }, "production", "hotcollect.emrekaplanek.com").Mode);
        Assert.Equal("test", AdPolicy.Web(Ready with { TestMode = true }, "production", "ornek.com").Mode); Assert.Equal("off", AdPolicy.App(Ready with { TestMode = true, KillSwitch = true }, App, "test").Mode);
    }

    [Fact] public void AdministratorsAndProMembersHaveTheirOwnSwitch()
    {
        Assert.True(AdPolicy.Exempt(Ready, true, true)); Assert.True(AdPolicy.Exempt(Ready, false, true)); Assert.False(AdPolicy.Exempt(Ready, false, false));
        Assert.False(AdPolicy.Exempt(Ready with { HideForAdmins = false }, true, true)); Assert.True(AdPolicy.Exempt(Ready with { HideForAdmins = false }, false, true));
    }

    [Theory]
    [InlineData("Ornek.COM.", "ornek.com")][InlineData("örnek.com", "xn--rnek-4qa.com")][InlineData("https://ornek.com", null)][InlineData("ornek.com:443", null)][InlineData("ornek", null)][InlineData("10.0.0.1", null)][InlineData("*.ornek.com", null)][InlineData("ornek.com/", null)]
    public void HostNamesHaveOneSpelling(string value, string? expected) => Assert.Equal(expected, Deployment.Host(value));

    [Fact] public void OnlyTheDeploymentNamesProduction()
    {
        Assert.Equal("production", Deployment.Read("production", false)); Assert.Equal("local", Deployment.Read("production", true));
        foreach (var value in new[] { null, "", "prod", "canli" }) Assert.Equal("unknown", Deployment.Read(value, false));
    }
}
