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
    [InlineData("Audi RS 5 Coupé", "audirs5coupe")]
    [InlineData("24/SEVEN", "24seven")]
    [InlineData("HOT WHEELS", null)]
    [InlineData("HW ARMORED TRUCK", "hwarmoredtruck")]
    [InlineData("SILVER SERIES", null)]
    [InlineData("MERCEDES-BENZ SLS AMG COUPE BLACK SERIES", "mercedesbenzslsamgcoupeblackseries")]
    [InlineData("2/10", null)]
    [InlineData("2025", null)]
    [InlineData("© 2025 Mattel", null)]
    public void OnlyModelNamesNormalize(string input, string? expected) => Assert.Equal(expected, CatalogService.NormalizeCardedModel(input));

    [Theory]
    [InlineData("scogpadifues0", "scoopadifuego", true)]
    [InlineData("triumphtrs", "triumphtr6", true)]
    [InlineData("bmw2082", "bmw2002", true)] // short: look-alike characters only
    [InlineData("bmw2302", "bmw2002", false)]
    [InlineData("bmwm3", "bmwm1", false)]
    [InlineData("deora", "deoraii", false)]
    [InlineData("ralingconvoy", "troopconvoy", false)]
    [InlineData("btw2002", "bmw2002", true)] // one wrong letter next to a number that was read right
    [InlineData("culture", "vulture", false)]
    [InlineData("deorai", "deoraii", true)] // a double letter read once
    [InlineData("tordeh150raptor", "17fordf150raptor", true)] // the year in front was not read
    [InlineData("69fordf150raptor", "17fordf150raptor", true)] // two wrong digits are two wrong characters
    [InlineData("cheviolet", "57chevy", false)]
    public void UnclearLinesMatchOnlyNearlyEqualNames(string line, string title, bool match) => Assert.Equal(match, CatalogService.LooseDistance(line, title) is not null);

    [PostgresFact]
    public async Task OcrLooseFindsUnclearNamesWithoutAConfidentWord()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var data = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrLoose=" + Uri.EscapeDataString("OEY EES SEES|'6B CQPO CAMAR0|HOT WHEELS"));
        var items = data!["items"]!.AsArray();
        Assert.InRange(items.Count, 1, 5);
        Assert.Equal("68copocamaro", CatalogService.NormalizeCardedModel((string)items[0]!["catalog"]!["title"]!));
        Assert.Empty((await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrLoose=" + Uri.EscapeDataString("OEY EES SEES")))!["items"]!.AsArray());
        // Nothing usable is an empty answer; too much text is an error.
        Assert.Empty((await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrLoose=ab"))!["items"]!.AsArray());
        foreach (var value in new[] { "", string.Join("|", Enumerable.Repeat("CAMARO", 25)), new string('a', 61) })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync("/api/v1/catalog?ocrLoose=" + Uri.EscapeDataString(value))).StatusCode);
        Assert.Equal(0, factory.Analyzer.Calls);
    }
    [PostgresFact]
    public async Task OcrLooseOffersEquallyCloseNamesTogetherAndIgnoresSeries()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        async Task<string?[]> Names(string lines) => (await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrLoose=" + Uri.EscapeDataString(lines)))!["items"]!.AsArray()
            .Select(i => CatalogService.NormalizeCardedModel((string)i!["catalog"]!["title"]!)).ToArray();
        // The year is unclear, and each of these cars alone could fill the list.
        var unclear = await Names("54 CORVETTE STINGRAY");
        Assert.Contains("14corvettestingray", unclear); Assert.Contains("64corvettestingray", unclear);
        Assert.Contains("83chevysilverado", await Names("3 CHEVY SILVERADO"));
        Assert.Contains("17fordf150raptor", await Names("TORD Eh150 RAPTOR"));
        Assert.All(await Names("BTW 2002"), name => Assert.Equal("bmw2002", name));
        // A series printed on the card is not a misread "Silhouette II".
        Assert.Empty(await Names("SILHOUETTES"));
        Assert.Contains("silhouetteii", await Names("SILHOUETTE IL"));
    }
    [PostgresFact]
    public async Task OcrNamesWithoutTheYearInFrontStillFindTheCar()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        var data = await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?ocrModel=" + Uri.EscapeDataString("COPO CAMARO") + "&ocrPrefix=true");
        Assert.Contains(data!["items"]!.AsArray(), i => CatalogService.NormalizeCardedModel((string)i!["catalog"]!["title"]!) == "68copocamaro");
    }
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
    public async Task OcrNamesIgnoreAccentsListNewestFirstAndFillWithLongerNames()
    {
        using var factory = new MvpFactory(); using var client = factory.Client();
        async Task<JsonObject[]> Find(string query) => (await client.GetFromJsonAsync<JsonObject>("/api/v1/catalog?" + query))!["items"]!.AsArray().Select(i => i!["catalog"]!.AsObject()).ToArray();
        var coupe = await Find("ocrModel=" + Uri.EscapeDataString("AUDI RS 5 COUPE"));
        Assert.Contains(coupe, c => ((string)c["title"]!).Contains('é'));
        var supra = await Find("ocrModel=" + Uri.EscapeDataString("TOYOTA SUPRA"));
        Assert.Equal(5, supra.Length);
        var years = supra.Select(c => (int)c["release_year"]!).ToArray();
        Assert.Equal(years.OrderDescending(), years);
        var bmw = await Find("ocrFuzzy=" + Uri.EscapeDataString("BMW M3 GTZ") + "&ocrAnchor=BMW");
        Assert.Equal("bmwm3gt2", CatalogService.NormalizeCardedModel((string)bmw[0]["title"]!));
        var ferrari = await Find("ocrModel=" + Uri.EscapeDataString("Scuderia Ferrari HP"));
        Assert.Equal("scuderiaferrarihp", CatalogService.NormalizeCardedModel((string)ferrari[0]["title"]!));
        Assert.Contains(ferrari, c => ((string)c["title"]!).Contains("Hamilton"));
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
