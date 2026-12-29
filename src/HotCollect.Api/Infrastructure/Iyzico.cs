using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using HotCollect.Application;
using HotCollect.Domain;

namespace HotCollect.Infrastructure;

public sealed record IyzicoCheckout(string Token, string Html);
public sealed record IyzicoSubscription(string Reference, bool Active, DateTimeOffset? PaidUntil, decimal? Amount, string? Currency);

/// <summary>iyzico's subscription API (docs.iyzico.com). Card details are typed into iyzico's own form and never reach this server.</summary>
public sealed class Iyzico(IHttpClientFactory http, ILogger<Iyzico> log)
{
    public const string Client = "iyzico";
    static string Host(IyzicoSettings s) => s.Sandbox ? "https://sandbox-api.iyzipay.com" : "https://api.iyzipay.com";

    /// <summary>IYZWSv2: HMAC-SHA256 over the random key, the path without its query, and the exact body.</summary>
    public static string Authorization(string apiKey, string secretKey, string random, string path, string body)
    {
        var signature = Convert.ToHexStringLower(HMACSHA256.HashData(Encoding.UTF8.GetBytes(secretKey), Encoding.UTF8.GetBytes(random + path + body)));
        return "IYZWSv2 " + Convert.ToBase64String(Encoding.UTF8.GetBytes($"apiKey:{apiKey}&randomKey:{random}&signature:{signature}"));
    }

    async Task<JsonElement> Send(IyzicoSettings settings, HttpMethod method, string path, object? body, CancellationToken ct)
    {
        var json = body is null ? "" : JsonSerializer.Serialize(body, new JsonSerializerOptions(JsonSerializerDefaults.Web) { Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping });
        var random = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(16));
        using var request = new HttpRequestMessage(method, Host(settings) + path);
        request.Headers.TryAddWithoutValidation("Authorization", Authorization(settings.ApiKey, settings.SecretKey, random, path, json));
        request.Headers.TryAddWithoutValidation("x-iyzi-rnd", random);
        if (body is not null) { request.Content = new StringContent(json, Encoding.UTF8); request.Content.Headers.ContentType = new("application/json"); }
        try
        {
            using var response = await http.CreateClient(Client).SendAsync(request, ct);
            var answer = await response.Content.ReadFromJsonAsync<JsonElement>(ct);
            if (answer.ValueKind == JsonValueKind.Object && Text(answer, "status") == "success") return answer;
            // Only the code: the message may repeat what the buyer typed.
            log.LogWarning("iyzico refused path={Path} status={Status} code={Code}", path.Split('/').Last().Length > 30 ? "subscription" : path, (int)response.StatusCode, Text(answer, "errorCode"));
        }
        catch (Exception ex) when (ex is HttpRequestException or JsonException or InvalidOperationException || ex is TaskCanceledException && !ct.IsCancellationRequested) { log.LogWarning("iyzico unreachable type={Type}", ex.GetType().Name); throw new AppError(503, "Ödeme kuruluşuna şu anda ulaşılamıyor. Biraz sonra tekrar dene."); }
        throw new AppError(502, "Ödeme kuruluşu isteği kabul etmedi. Bilgilerini kontrol edip tekrar dene.");
    }

    public async Task<IyzicoCheckout> Start(IyzicoSettings settings, Guid id, string callback, string email, CheckoutInput buyer, CancellationToken ct)
    {
        var address = new { address = buyer.Address, zipCode = buyer.ZipCode, contactName = $"{buyer.Name} {buyer.Surname}", city = buyer.City, country = "Turkey" };
        var answer = await Send(settings, HttpMethod.Post, "/v2/subscription/checkoutform/initialize", new
        {
            locale = "tr", conversationId = id.ToString(), callbackUrl = callback, pricingPlanReferenceCode = settings.PlanCode, subscriptionInitialStatus = "ACTIVE",
            customer = new { name = buyer.Name, surname = buyer.Surname, email, gsmNumber = buyer.Phone, identityNumber = buyer.IdentityNumber, billingAddress = address, shippingAddress = address },
        }, ct);
        return Text(answer, "token") is { } token && Text(answer, "checkoutFormContent") is { } html ? new(token, html) : throw new AppError(502, "Ödeme formu açılamadı. Tekrar dene.");
    }

    /// <summary>The subscription a finished form created, or null when the payment did not go through.</summary>
    public async Task<string?> Result(IyzicoSettings settings, string token, CancellationToken ct)
    {
        JsonElement answer;
        try { answer = await Send(settings, HttpMethod.Get, "/v2/subscription/checkoutform/" + Uri.EscapeDataString(token), null, ct); }
        catch (AppError e) when (e.Status == 502) { return null; }
        return answer.TryGetProperty("data", out var data) ? Text(data, "referenceCode") : null;
    }

    public async Task<IyzicoSubscription?> Read(IyzicoSettings settings, string reference, CancellationToken ct) =>
        Parse(reference, await Send(settings, HttpMethod.Get, "/v2/subscription/subscriptions/" + Uri.EscapeDataString(reference), null, ct), settings.PlanCode);

    /// <summary>Paid time is what successful orders cover, not what the subscription promises.</summary>
    public static IyzicoSubscription? Parse(string reference, JsonElement answer, string plan)
    {
        var data = answer.GetProperty("data"); var item = data.TryGetProperty("items", out var items) ? items.EnumerateArray().FirstOrDefault() : data;
        if (item.ValueKind != JsonValueKind.Object || Text(item, "pricingPlanReferenceCode") != plan) return null;
        var paid = item.TryGetProperty("orders", out var orders) ? orders.EnumerateArray().Where(o => Text(o, "orderStatus") == "SUCCESS").OrderByDescending(o => o.GetProperty("endPeriod").GetInt64()).FirstOrDefault() : default;
        if (paid.ValueKind != JsonValueKind.Object) return new(reference, false, null, null, null);
        return new(reference, Text(item, "subscriptionStatus") == "ACTIVE", DateTimeOffset.FromUnixTimeMilliseconds(paid.GetProperty("endPeriod").GetInt64()), paid.TryGetProperty("price", out var price) ? price.GetDecimal() : null, Text(paid, "currencyCode"));
    }

    public Task Cancel(IyzicoSettings settings, string reference, CancellationToken ct) =>
        Send(settings, HttpMethod.Post, $"/v2/subscription/subscriptions/{Uri.EscapeDataString(reference)}/cancel", new { subscriptionReferenceCode = reference }, ct);

    static string? Text(JsonElement x, string name) => x.ValueKind == JsonValueKind.Object && x.TryGetProperty(name, out var v) ? v.ValueKind == JsonValueKind.String ? v.GetString() : v.ValueKind == JsonValueKind.Number ? v.GetRawText() : null : null;
}
