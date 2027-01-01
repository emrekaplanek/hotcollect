using System.Net;
using System.Net.Http.Json;
using HotCollect.Application;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

public sealed class ReleaseInfoTests
{
    sealed class EnvironmentStub : IWebHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Production";
        public string ApplicationName { get; set; } = "Tests";
        public string WebRootPath { get; set; } = "";
        public string ContentRootPath { get; set; } = "";
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
    sealed class Clock(DateTimeOffset now) : TimeProvider { public override DateTimeOffset GetUtcNow() => now; }
    static ReleaseInfo Service(IConfiguration config, DateTimeOffset now) => new(config, new Deployment(config, new EnvironmentStub()), new Clock(now), NullLogger<ReleaseInfo>.Instance);
    static IConfiguration Config(string path) => new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
    {
        ["DataDirectory"]=path,["Deployment:Stage"]="test",["Release:Version"]="1.0.0",["Release:Revision"]=new string('a',40),["Release:BuiltAt"]="2027-01-01T10:00:00Z"
    }).Build();
    [Fact] public async Task PublicationSurvivesRestartsAndChangesForAnotherReleaseOrEnvironment()
    {
        var directory=Path.Combine(Path.GetTempPath(),"hc-release-"+Guid.NewGuid());var config=Config(directory);var firstTime=DateTimeOffset.Parse("2027-01-01T11:00:00Z");
        try
        {
            var first=Service(config,firstTime);await first.StartAsync(default);
            Assert.Equal(firstTime,first.Current.DeployedAt);Assert.Equal(DateTimeOffset.Parse("2027-01-01T10:00:00Z"),first.Current.BuiltAt);
            var restart=Service(config,firstTime.AddHours(2));await restart.StartAsync(default);Assert.Equal(firstTime,restart.Current.DeployedAt);
            config["Release:Revision"]=new string('b',40);var update=Service(config,firstTime.AddDays(1));await update.StartAsync(default);Assert.Equal(firstTime.AddDays(1),update.Current.DeployedAt);
            config["Deployment:Stage"]="production";var production=Service(config,firstTime.AddDays(2));await production.StartAsync(default);Assert.Equal(firstTime.AddDays(2),production.Current.DeployedAt);
        }
        finally {if(Directory.Exists(directory))Directory.Delete(directory,true);}
    }
    [Fact] public async Task MissingBuildIdentityHasNoInventedPublicationTime()
    {
        var config=Config("unused");config["Release:Revision"]="unknown";config["Release:BuiltAt"]="";var service=Service(config,DateTimeOffset.UtcNow);await service.StartAsync(default);
        Assert.Null(service.Current.Revision);Assert.Null(service.Current.DeployedAt);Assert.Null(service.Current.BuiltAt);
    }
    [Fact] public async Task DamagedReceiptDoesNotPreventStartupOrInventADate()
    {
        var directory=Path.Combine(Path.GetTempPath(),"hc-release-"+Guid.NewGuid());Directory.CreateDirectory(directory);
        try {await File.WriteAllTextAsync(Path.Combine(directory,"release-activation.json"),"broken");var service=Service(Config(directory),DateTimeOffset.UtcNow);await service.StartAsync(default);Assert.Null(service.Current.DeployedAt);}
        finally {Directory.Delete(directory,true);}
    }
    [PostgresFact] public async Task ReleaseInformationIsRestrictedToAdminsAndNotCached()
    {
        using var factory=new MvpFactory();using var guest=factory.CreateClient(new(){AllowAutoRedirect=false});using var member=factory.Client();using var admin=factory.Client("release-admin-"+Guid.NewGuid(),true);
        Assert.Equal(HttpStatusCode.Unauthorized,(await guest.GetAsync("/api/v1/admin/release")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,(await member.GetAsync("/api/v1/admin/release")).StatusCode);
        var response=await admin.GetAsync("/api/v1/admin/release");response.EnsureSuccessStatusCode();Assert.True(response.Headers.CacheControl?.NoStore);
        var details=await response.Content.ReadFromJsonAsync<ReleaseDetails>();Assert.False(string.IsNullOrWhiteSpace(details!.Version));
    }
}
