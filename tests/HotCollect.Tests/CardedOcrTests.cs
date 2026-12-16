using System.Net;
using System.Net.Http.Json;
using System.Text.Json.Nodes;
using HotCollect.Application;
using Xunit;

public sealed class CardedOcrTests
{
    [Theory]
    [InlineData("'68 COPO CAMARO", "68copocamaro")]
    [InlineData("Nissan Skyline GT-R (R34)", "nissanskylinegtrr34")]
    [InlineData("BMW M3", "bmwm3")]
    [InlineData("HOT WHEELS", null)]
    [InlineData("HW SCREEN TIME", null)]
    [InlineData("2/10", null)]
    [InlineData("2025", null)]
    [InlineData("© 2025 Mattel", null)]
    public void OnlyModelNamesNormalize(string input, string? expected) => Assert.Equal(expected, CatalogService.NormalizeCardedModel(input));

    [PostgresFact]
    public async Task WasmCompilationPermissionIsRestrictedToOcrWorkerResponses()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var page = await client.GetAsync("/");
        Assert.DoesNotContain("wasm-unsafe-eval", string.Join(" ", page.Headers.GetValues("Content-Security-Policy")));
        var worker = await client.GetAsync("/ocr/tesseract-7.0.0-eng-1.0.0/worker.min.js");
        Assert.Contains("script-src 'self' 'wasm-unsafe-eval'", string.Join(" ", worker.Headers.GetValues("Content-Security-Policy")));
    }
    [PostgresFact]
    public async Task OcrSkuKeepsDistinctVariantsWithoutAiOrAnalysisUpload()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var data = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrSku=CFH97&pageSize=60");
        var items = data!["items"]!.AsArray();
        Assert.Equal(2, items.Count);
        Assert.Equal(2, items.Select(i => (string)i!["variant_id"]!).Distinct().Count());
        Assert.Equal(2, items.Select(i => (string)i!["catalog"]!["wheel_types"]!).Distinct().Count());
        Assert.All(items, i => Assert.Equal("CFH97", (string)i!["catalog"]!["sku"]!));
        Assert.Equal(5, (int)data["pageSize"]!);
        var analyses = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrModel=" + Uri.EscapeDataString("'68 COPO CAMARO"));
        Assert.True(analyses!["items"]!.AsArray().Count > 0);
        Assert.All(analyses["items"]!.AsArray(), i => Assert.Equal("68copocamaro", CatalogService.NormalizeCardedModel((string)i!["catalog"]!["title"]!)));
        Assert.Equal(0, factory.Analyzer.Calls);
    }
    [PostgresFact]
    public async Task OcrPrefixFindsNamesCutShortByOcr()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var data = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrModel=" + Uri.EscapeDataString("'68 COPO") + "&ocrPrefix=true");
        var items = data!["items"]!.AsArray();
        Assert.InRange(items.Count, 1, 5);
        Assert.All(items, i => Assert.StartsWith("68copo", CatalogService.NormalizeCardedModel((string)i!["catalog"]!["title"]!)));
        Assert.Empty((await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrModel=" + Uri.EscapeDataString("'68 COPO")))!["items"]!.AsArray());
        Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/v1/catalog?ocrModel=CAMRO&ocrPrefix=true")).StatusCode);
        Assert.Equal(0, factory.Analyzer.Calls);
    }
    [PostgresFact]
    public async Task OcrFuzzyRanksPartlyReadLineAroundConfidentWord()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var data = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrFuzzy=" + Uri.EscapeDataString("‘87 CHEVY CO") + "&ocrAnchor=CHEVY");
        var items = data!["items"]!.AsArray();
        Assert.InRange(items.Count, 1, 5);
        Assert.Equal("67chevyc10", CatalogService.NormalizeCardedModel((string)items[0]!["catalog"]!["title"]!));
        foreach (var query in new[] { "ocrFuzzy=87%20CHEVY%20CO", "ocrFuzzy=87%20CHEVY%20CO&ocrAnchor=CAMARO", "ocrFuzzy=HOT%20WHEELS&ocrAnchor=WHEELS", "ocrFuzzy=CO%20CHEVY&ocrAnchor=CH" })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/v1/catalog?" + query)).StatusCode);
        Assert.Equal(0, factory.Analyzer.Calls);
    }
    [PostgresFact]
    public async Task OcrSearchRejectsNumbersAndPartialCodes()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        foreach (var query in new[] { "ocrSku=CFH", "ocrSku=2/10", "ocrModel=HOT%20WHEELS", "ocrModel=2025", "ocrModel=2/10" })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/v1/catalog?" + query)).StatusCode);
        var missing = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrSku=ZZZ00");
        Assert.Empty(missing!["items"]!.AsArray());
        Assert.Equal(0, factory.Analyzer.Calls);
    }
}
