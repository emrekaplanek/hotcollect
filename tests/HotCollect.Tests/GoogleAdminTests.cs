using System.Security.Claims;
using System.Text.Json;
using HotCollect.Infrastructure;
using Microsoft.Extensions.Configuration;
using Xunit;

public sealed class GoogleAdminTests
{
    static IConfiguration Config(string? emails = "admin@example.test", string? ids = null) =>
        new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> {
            ["Authentication:AdminEmails"] = emails,
            ["Authentication:AdminUserIds"] = ids
        }).Build();
    static ClaimsIdentity Identity(string email = "admin@example.test", string subject = "google-subject") =>
        new([new(ClaimTypes.NameIdentifier,subject),new(ClaimTypes.Email,email)],"Google");

    [Theory]
    [InlineData("verified_email")]
    [InlineData("email_verified")]
    public void VerifiedGoogleEmailGetsExactlyOneAdminRole(string field)
    {
        var identity=Identity();var user=JsonSerializer.SerializeToElement(new Dictionary<string,object>{["id"]="google-subject",["email"]="ADMIN@example.test",[field]=true});
        GoogleAdminAuthorization.Apply(identity,user,Config(" admin@example.test "));
        GoogleAdminAuthorization.Apply(identity,user,Config());
        Assert.Single(identity.FindAll(ClaimTypes.Role),c=>c.Value=="Admin");
    }
    [Theory]
    [InlineData("{\"id\":\"google-subject\",\"email\":\"admin@example.test\"}")]
    [InlineData("{\"id\":\"google-subject\",\"email\":\"admin@example.test\",\"verified_email\":false}")]
    [InlineData("{\"id\":\"other-subject\",\"email\":\"admin@example.test\",\"verified_email\":true}")]
    [InlineData("{\"id\":\"google-subject\",\"email\":\"attacker@example.test\",\"verified_email\":true}")]
    [InlineData("{\"id\":\"google-subject\",\"email\":\"admin@example.test.evil.test\",\"verified_email\":true}")]
    public void MissingVerificationOrMismatchedIdentityCannotBecomeAdmin(string json)
    {
        var identity=Identity();identity.AddClaim(new(ClaimTypes.Role,"Admin"));
        GoogleAdminAuthorization.Apply(identity,JsonSerializer.Deserialize<JsonElement>(json),Config());
        Assert.DoesNotContain(identity.Claims,c=>c.Type==ClaimTypes.Role&&c.Value=="Admin");
    }
    [Fact] public void ClientSideEmailClaimAloneCannotGrantRole()
    {
        var identity=Identity();GoogleAdminAuthorization.Apply(identity,JsonSerializer.SerializeToElement(new{id="google-subject",verified_email=true}),Config());
        Assert.DoesNotContain(identity.Claims,c=>c.Type==ClaimTypes.Role);
    }
    [Fact] public void StableGoogleSubjectAllowlistStillWorks()
    {
        var identity=Identity("different@example.test");GoogleAdminAuthorization.Apply(identity,JsonSerializer.SerializeToElement(new{id="google-subject"}),Config(null,"google-subject"));
        Assert.Contains(identity.Claims,c=>c.Type==ClaimTypes.Role&&c.Value=="Admin");
    }
    [Fact] public void RemovedConfigurationRevokesPreviouslyAssignedRole()
    {
        var identity=Identity();var user=JsonSerializer.SerializeToElement(new{id="google-subject",email="admin@example.test",verified_email=true});
        GoogleAdminAuthorization.Apply(identity,user,Config());GoogleAdminAuthorization.Apply(identity,user,Config(null));
        Assert.DoesNotContain(identity.Claims,c=>c.Type==ClaimTypes.Role&&c.Value=="Admin");
    }
}
