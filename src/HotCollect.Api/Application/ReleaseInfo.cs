using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotCollect.Application;

public sealed record ReleaseDetails(string Version, string? Revision, string Stage, DateTimeOffset? BuiltAt, DateTimeOffset? DeployedAt);

/// <summary>Image identity plus its first activation in this environment. Container restarts keep the receipt.</summary>
public sealed class ReleaseInfo(IConfiguration config, Deployment deployment, TimeProvider clock, ILogger<ReleaseInfo> logger) : IHostedService
{
    static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    sealed record Receipt(string Revision, string Stage, DateTimeOffset DeployedAt);
    public ReleaseDetails Current { get; private set; } = new(
        Version(config["Release:Version"]), Revision(config["Release:Revision"]), deployment.Stage,
        DateTimeOffset.TryParse(config["Release:BuiltAt"], CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var built) ? built.ToUniversalTime() : null, null);

    static string Version(string? value) => value is not null && Regex.IsMatch(value, @"\A\d+\.\d+\.\d+(?:[-+][A-Za-z0-9.+-]+)?\z")
        ? value : typeof(ReleaseInfo).Assembly.GetName().Version?.ToString(3) ?? "unknown";
    static string? Revision(string? value) => value is not null && Regex.IsMatch(value, @"\A[a-fA-F0-9]{7,64}\z") ? value.ToLowerInvariant() : null;

    public async Task StartAsync(CancellationToken ct)
    {
        // Unknown/local builds have no reliable deployment identity; do not invent a publication date.
        if (Current.Revision is null || Current.Stage is not ("test" or "production")) return;
        var directory = config["DataDirectory"] ?? Path.Combine(AppContext.BaseDirectory, "data");
        var path = Path.Combine(directory, "release-activation.json");
        string? temporary = null;
        try
        {
            Receipt? receipt = null;
            if (File.Exists(path))
            {
                if (new FileInfo(path).Length > 4096) throw new JsonException();
                receipt = JsonSerializer.Deserialize<Receipt>(await File.ReadAllTextAsync(path, ct), Json) ?? throw new JsonException();
            }
            if (receipt?.Revision == Current.Revision && receipt.Stage == Current.Stage)
            {
                if (receipt.DeployedAt == default || receipt.DeployedAt > clock.GetUtcNow()) throw new JsonException();
                Current = Current with { DeployedAt = receipt.DeployedAt };
                return;
            }
            receipt = new(Current.Revision, Current.Stage, clock.GetUtcNow());
            Directory.CreateDirectory(directory);
            temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            await File.WriteAllTextAsync(temporary, JsonSerializer.Serialize(receipt, Json), ct);
            File.Move(temporary, path, overwrite: true);
            Current = Current with { DeployedAt = receipt.DeployedAt };
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            // Release information must never prevent the application from serving its users.
            logger.LogWarning("Release activation receipt is unavailable; publication time will not be shown.");
        }
        finally
        {
            if (temporary is not null)
                try { File.Delete(temporary); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        }
    }
    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
}
