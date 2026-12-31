using System.Globalization;
using System.Text.RegularExpressions;

namespace HotCollect.Application;

/// <summary>
/// Which environment this process runs in. Only the deployment sets it (<c>Deployment__Stage</c>); no page, app or
/// administrator can. A missing or unknown value is never treated as production, so real ads stay off.
/// </summary>
public sealed partial class Deployment(IConfiguration config, IWebHostEnvironment environment)
{
    public const string ProductionStage = "production";
    /// <summary>Addresses the product uses until it has its own domain. Real ads can never run on them, whatever the settings say.</summary>
    public static readonly string[] TemporaryHosts = ["hotcollect.emrekaplanek.com", "hotcollect-test.emrekaplanek.com"];

    public string Stage { get; } = Read(config["Deployment:Stage"], environment.IsDevelopment());
    public static string Read(string? value, bool development) => development ? "local"
        : value?.Trim().ToLowerInvariant() is { } stage and ("local" or "development" or "test" or ProductionStage) ? stage : "unknown";

    /// <summary>A bare, public host name in one spelling, or null. Comparisons are always between whole normalized names.</summary>
    public static string? Host(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        var host = value.Trim().ToLowerInvariant(); if (host.EndsWith('.')) host = host[..^1];
        try { host = new IdnMapping { UseStd3AsciiRules = true }.GetAscii(host); } catch (ArgumentException) { return null; }
        return host.Length <= 253 && HostName().IsMatch(host) ? host : null;
    }
    // At least two labels and a last label that is not a number: excludes localhost, addresses, ports and URLs.
    [GeneratedRegex("\\A(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})\\z")] private static partial Regex HostName();
}
