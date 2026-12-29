using System.Diagnostics;
using System.Diagnostics.Metrics;
using System.Text.Json;
using System.Text.Json.Nodes;
using HotCollect.Domain;
namespace HotCollect.Infrastructure;

/// <summary>One structured question about images to Gemini: configuration checks, errors, limits and metrics in one place.</summary>
public sealed class GeminiClient(IHttpClientFactory clients, IConfiguration config, IHostEnvironment env, ILogger logger)
{
    static readonly Meter Meter = new("HotCollect.AI");
    static readonly Counter<long> Calls = Meter.CreateCounter<long>("gemini.calls");
    static readonly Counter<long> Errors = Meter.CreateCounter<long>("gemini.errors");
    static readonly Counter<long> Tokens = Meter.CreateCounter<long>("gemini.tokens");
    static readonly Histogram<double> Duration = Meter.CreateHistogram<double>("gemini.duration", "ms");
    /// <summary>True when the caller must answer with its labelled demo; throws when Gemini may not be used at all.</summary>
    public bool IsMock()
    {
        if (string.IsNullOrWhiteSpace(config["Gemini:ApiKey"]))
            return !env.IsProduction() && config.GetValue<bool>("Gemini:MockEnabled") ? true : throw new AppError(503, "Gemini API anahtarı yapılandırılmadı.");
        // The free tier is only for the announced trial: Google may use those photos to improve its products, and people are told so before each scan.
        if (env.IsProduction() && (!config.GetValue<bool>("Gemini:ProductionTermsReviewed") || config["Gemini:Tier"] != "Paid" && !(config["Gemini:Tier"] == "Free" && config.GetValue<bool>("Gemini:FreeTrialAccepted")))) throw new AppError(503, "Üretim AI yapılandırması ve veri işleme incelemesi tamamlanmadı.");
        return false;
    }
    public async Task<(T Answer, string Model, int? Tokens)> Ask<T>(string prompt, ScanImage[] images, Dictionary<string, object> properties, Action<T> validate, string invalid, CancellationToken ct)
    {
        var model = config["Gemini:Model"] ?? "gemini-2.5-flash";
        if (!System.Text.RegularExpressions.Regex.IsMatch(model, "^[a-zA-Z0-9.-]+$")) throw new AppError(503, "Geçersiz Gemini model ayarı.");
        var parts = new List<object> { new { text = prompt } }; parts.AddRange(images.Select(i => (object)new { inlineData = new { mimeType = i.MimeType, data = i.Data } }));
        var payload = new { contents = new[] { new { parts } }, generationConfig = new { responseMimeType = "application/json", responseSchema = new { type = "OBJECT", properties, required = properties.Keys.ToArray() }, temperature = 0.1, maxOutputTokens = 4096 } };
        var watch = Stopwatch.StartNew();
        try
        {
            // No automatic retries: avoids duplicate billable inference after ambiguous failures.
            Calls.Add(1);
            using var request = new HttpRequestMessage(HttpMethod.Post, $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent");
            request.Headers.Add("x-goog-api-key", config["Gemini:ApiKey"]); request.Content = JsonContent.Create(payload);
            using var response = await clients.CreateClient("gemini").SendAsync(request, ct);
            if ((int)response.StatusCode == 429) throw new AppError(429, "Gemini kullanım sınırına ulaştı. Daha sonra dene.");
            if (!response.IsSuccessStatusCode) throw new AppError(502, "Gemini isteği tamamlayamadı.");
            var raw = await response.Content.ReadAsStringAsync(ct);
            if (raw.Length > 200_000) throw new AppError(502, "Gemini yanıtı beklenenden büyük.");
            var node = JsonNode.Parse(raw);
            var text = string.Concat(node?["candidates"]?[0]?["content"]?["parts"]?.AsArray().Select(p => (string?)p?["text"]) ?? []);
            var answer = JsonSerializer.Deserialize<T>(text, new JsonSerializerOptions(JsonSerializerDefaults.Web)) ?? throw new JsonException();
            validate(answer);
            var tokens = (int?)node?["usageMetadata"]?["totalTokenCount"]; Tokens.Add(tokens ?? 0);
            logger.LogInformation("Gemini completed model={Model} elapsedMs={ElapsedMs} tokens={Tokens}", model, watch.ElapsedMilliseconds, tokens);
            return (answer, model, tokens);
        }
        catch (AppError) { Errors.Add(1); throw; }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { Errors.Add(1); throw new AppError(504, "Gemini zaman aşımına uğradı. Tekrar deneyebilirsin."); }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException or HttpRequestException or ArgumentException or NullReferenceException)
        { Errors.Add(1); throw new AppError(502, invalid); }
        finally { Duration.Record(watch.Elapsed.TotalMilliseconds); }
    }
}
