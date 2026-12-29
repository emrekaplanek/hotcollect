using System.Text.Json;
using System.Text.Json.Serialization;
using HotCollect.Domain;
namespace HotCollect.Application;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record OcrSearchDiagnostic(string Mode, int Status, int Count);
[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record OcrDiagnostic(Guid Id, string Platform, string Region, string Outcome, int DurationMs, int Passes, int Codes, int Models, int Lines, OcrSearchDiagnostic[] Searches, string Kind = "Carded");

// No identity, recognised text, query value, image or arbitrary error message is accepted.
public sealed class OcrDiagnostics(IConfiguration config, IWebHostEnvironment environment, ILogger<OcrDiagnostics> log)
{
    readonly SemaphoreSlim gate = new(1, 1);
    public static void Validate(OcrDiagnostic d)
    {
        if (d.Id == Guid.Empty || d.Kind is not ("Carded" or "Loose") || d.Platform is not ("web" or "mobile") || d.Region is not ("label" or "full") ||
            d.Outcome is not ("matched" or "notext" or "nomatch" or "ocr_error" or "catalog_error" or "timeout" or "cancelled") ||
            d.DurationMs is < 0 or > 3600000 || d.Passes is < 0 or > 10 || d.Codes is < 0 or > 10000 || d.Models is < 0 or > 10000 || d.Lines is < 0 or > 10000 ||
            d.Searches is null || d.Searches.Length > 100 || d.Searches.Any(s => s is null || s.Mode is not ("sku" or "model" or "prefix" or "fuzzy" or "loose") || s.Count is < 0 or > 5 || s.Status is < 0 or > 599))
            throw new AppError(400, "Geçersiz OCR teşhis kaydı.");
    }
    public async Task Save(OcrDiagnostic input, CancellationToken ct)
    {
        Validate(input);
        var folder = Path.Combine(config["DataDirectory"] ?? Path.Combine(environment.ContentRootPath, "App_Data"), "ocr-diagnostics");
        await gate.WaitAsync(ct);
        try
        {
            Directory.CreateDirectory(folder);
            if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(folder, UnixFileMode.UserRead | UnixFileMode.UserWrite | UnixFileMode.UserExecute);
            var now = DateTime.UtcNow;
            foreach (var old in Directory.EnumerateFiles(folder, "*.jsonl"))
                if (File.GetLastWriteTimeUtc(old) < now.AddDays(-30)) File.Delete(old);
            var path = Path.Combine(folder, now.ToString("yyyy-MM-dd") + ".jsonl");
            if (File.Exists(path) && new FileInfo(path).Length >= 10 * 1024 * 1024) return;
            await File.AppendAllTextAsync(path, JsonSerializer.Serialize(new { receivedAt = now, schemaVersion = 1, report = input }, new JsonSerializerOptions(JsonSerializerDefaults.Web)) + "\n", ct);
            if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(path, UnixFileMode.UserRead | UnixFileMode.UserWrite);
            log.LogInformation("OCR diagnostic {ScanId}: {Platform} {Outcome}, {SearchCount} searches, {DurationMs} ms", input.Id, input.Platform, input.Outcome, input.Searches.Length, input.DurationMs);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        { log.LogWarning("OCR diagnostics storage unavailable ({ErrorType})", e.GetType().Name); }
        finally { gate.Release(); }
    }
}
