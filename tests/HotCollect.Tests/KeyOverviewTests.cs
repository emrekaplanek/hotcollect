using System.Collections;
using System.Security.Claims;
using System.Text.Json;
using HotCollect.Application;
using HotCollect.Domain;
using Microsoft.Extensions.Configuration;
using Xunit;

public sealed class KeyOverviewTests
{
    static readonly Dictionary<string, string?> Values = new()
    {
        ["Authentication:Google:ClientId"] = "sentetik-istemci", ["Authentication:Google:ClientSecret"] = "sentetik-istemci-gizlisi-WXYZ", ["Authentication:Apple:PrivateKey"] = "sentetik-ozel-anahtar-uzun-deger",
        ["Gemini:ApiKey"] = "kisa", ["ConnectionStrings:Catalog"] = "Host=db;Password=sentetik-parola-uzun-deger", ["DataProtection:KeySecret"] = "sentetik-oturum-anahtari-uzun-deger", ["Authentication:AdminEmails"] = "biri@example.test",
    };
    static readonly Hashtable Variables = new() { ["Yeni__ApiKey"] = "sentetik-bilinmeyen-uzun-deger", ["Gemini__ApiKey"] = "kisa", ["PATH"] = "/usr/bin" };
    static KeyRow[] Rows(bool people = true) => KeyOverview.Server(new ConfigurationBuilder().AddInMemoryCollection(Values).Build(), Variables, people);
    static KeyRow Row(KeyRow[] rows, string name) => Assert.Single(rows, r => r.Name == name);

    [Fact] public void SecretsNeverLeaveTheServer()
    {
        var rows = Rows(); var sent = JsonSerializer.Serialize(rows);
        foreach (var secret in new[] { "gizlisi", "ozel-anahtar", "kisa", "parola", "oturum-anahtari", "bilinmeyen" }) Assert.DoesNotContain(secret, sent);
        Assert.Equal("sentetik-istemci", Row(rows, "Authentication__Google__ClientId").Value);
        Assert.Equal("WXYZ", Row(rows, "Authentication__Google__ClientSecret").Tail);
        // Four characters of a short value would give too much of it away.
        Assert.Equal((true, true, null), (Row(rows, "Gemini__ApiKey").Set, Row(rows, "Gemini__ApiKey").Secret, Row(rows, "Gemini__ApiKey").Tail));
        foreach (var name in new[] { "Authentication__Apple__PrivateKey", "ConnectionStrings__Catalog", "DataProtection__KeySecret", "Yeni__ApiKey" }) Assert.Equal((true, true, null, null), (Row(rows, name).Set, Row(rows, name).Secret, Row(rows, name).Value, Row(rows, name).Tail));
        Assert.False(Row(rows, "Authentication__Apple__TeamId").Set); Assert.DoesNotContain(rows, r => r.Name == "PATH");
    }

    [Fact] public void AddressesNeedThePermissionToSeeAdministrators()
    {
        Assert.Equal("biri@example.test", Row(Rows(), "Authentication__AdminEmails").Value);
        Assert.DoesNotContain("example.test", JsonSerializer.Serialize(Rows(false))); Assert.True(Row(Rows(false), "Authentication__AdminEmails").Set);
    }

    [Fact] public void ListingNeedsTheSettingsPermission()
    {
        var actor = new ClaimsPrincipal(new ClaimsIdentity([new("hc:permission", "AdsManage")], "Test"));
        Assert.Equal(403, Assert.Throws<AppError>(() => AccessService.Require(actor, "SettingsManage")).Status);
    }
}
