using Microsoft.Extensions.Configuration;
using HotCollect.Application;
using HotCollect.Domain;
using Xunit;

public class OcrDiagnosticsTests
{
    static OcrDiagnostic Valid() => new(Guid.NewGuid(), "web", "label", "nomatch", 1200, 2, 1, 3, 4, [new("sku", 200, 0)]);
    [Theory]
    [InlineData("matched")][InlineData("notext")][InlineData("nomatch")][InlineData("timeout")][InlineData("catalog_error")][InlineData("ocr_error")][InlineData("cancelled")]
    public void AcceptsOnlyBoundedCategories(string outcome) => OcrDiagnostics.Validate(Valid() with { Outcome = outcome });
    [Fact] public void RejectsFreeTextAndOversizedReports()
    {
        Assert.Throws<AppError>(() => OcrDiagnostics.Validate(Valid() with { Outcome = "raw OCR text" }));
        Assert.Throws<AppError>(() => OcrDiagnostics.Validate(Valid() with { Platform = "email@example.com" }));
        Assert.Throws<AppError>(() => OcrDiagnostics.Validate(Valid() with { Searches = Enumerable.Repeat(new OcrSearchDiagnostic("sku",200,0),101).ToArray() }));
        Assert.Throws<AppError>(() => OcrDiagnostics.Validate(Valid() with { Searches = [new("RAW PHOTO",200,0)] }));
        Assert.Throws<AppError>(() => OcrDiagnostics.Validate(Valid() with { Codes = -1 }));
    }
    [Fact] public void RejectsUnknownFieldsRatherThanSavingPhotosOrText()
    {
        const string json = "{\"id\":\"00000000-0000-0000-0000-000000000001\",\"platform\":\"web\",\"region\":\"label\",\"outcome\":\"notext\",\"durationMs\":1,\"passes\":1,\"codes\":0,\"models\":0,\"lines\":0,\"searches\":[],\"photo\":\"private\"}";
        Assert.Throws<System.Text.Json.JsonException>(() => System.Text.Json.JsonSerializer.Deserialize<OcrDiagnostic>(json, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)));
    }
}

public class OcrDiagnosticsStorageTests
{
    [Fact] public async Task PersistsAcrossInstancesAndPurgesOldFilesWithoutRecordingIdentity()
    {
        var root = Path.Combine(Path.GetTempPath(), "hc-ocr-" + Guid.NewGuid());
        try
        {
            var config = new Microsoft.Extensions.Configuration.ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["DataDirectory"] = root }).Build();
            var folder = Directory.CreateDirectory(Path.Combine(root, "ocr-diagnostics")).FullName;
            var expired = Path.Combine(folder,"2000-01-01.jsonl");
            await File.WriteAllTextAsync(expired,"expired"); File.SetLastWriteTimeUtc(expired, DateTime.UtcNow.AddDays(-31));
            var report = new OcrDiagnostic(Guid.NewGuid(),"web","label","notext",150,1,0,0,0,[]);
            var log = Microsoft.Extensions.Logging.Abstractions.NullLogger<OcrDiagnostics>.Instance;
            await new OcrDiagnostics(config,null!,log).Save(report,CancellationToken.None);
            await new OcrDiagnostics(config,null!,log).Save(report with { Id=Guid.NewGuid(), Platform="mobile" },CancellationToken.None);
            Assert.False(File.Exists(expired));
            var records = await File.ReadAllLinesAsync(Directory.GetFiles(folder,"*.jsonl").Single());
            Assert.Equal(2,records.Length);
            var stored = System.Text.Json.Nodes.JsonNode.Parse(records[0])!;
            Assert.Equal("notext",(string)stored["report"]!["outcome"]!);
            Assert.NotNull(stored["receivedAt"]);
            Assert.DoesNotContain("user", records[0], StringComparison.OrdinalIgnoreCase);
        }
        finally { if(Directory.Exists(root))Directory.Delete(root,true); }
    }
}
