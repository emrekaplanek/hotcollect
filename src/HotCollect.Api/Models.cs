namespace HotCollect;

public record Car
{
    public string Id { get; init; } = Guid.NewGuid().ToString();
    public string Name { get; init; } = "";
    public string Brand { get; init; } = "Hot Wheels";
    public string Variant { get; init; } = "";
    public string Series { get; init; } = "";
    public string Color { get; init; } = "";
    public string ProductCode { get; init; } = "";
    public int? Year { get; init; }
    public string Packaging { get; init; } = "carded";
    public string Condition { get; init; } = "mint";
    public int Quantity { get; init; } = 1;
    public decimal? PurchasePrice { get; init; }
    public string Currency { get; init; } = "TRY";
    public string Notes { get; init; } = "";
    public string? Photo { get; init; }
    public string Source { get; init; } = "manual";
    public List<string> Lists { get; init; } = ["Koleksiyonum"];
    public DateTimeOffset AddedAt { get; init; } = DateTimeOffset.UtcNow;
}
public record Garage
{
    public List<Car> Cars { get; init; } = [];
    public List<string> Lists { get; init; } = ["Koleksiyonum", "İstek listem", "Satılık / Takas", "Ön sipariş"];
}
public record SaveRequest(Garage Garage, long Version);
public record ScanImage(string MimeType, string Data);
public record ScanRequest(ScanImage[] Images);
public record Candidate(string Name, string Variant, string Series, string Color, string ProductCode, int? Year, string Evidence);
public record ScanResult(Candidate[] Candidates);
public record Sale(string Id, string VariantId, string Condition, string Packaging, string Currency, decimal Price, DateTimeOffset SoldAt, bool Verified, string Status);
public record Estimate(decimal Low, decimal Median, decimal High, int SampleSize, string Currency);

public static class Valuation
{
    public static Estimate? Calculate(IEnumerable<Sale> sales, string variantId, string condition, string packaging, string currency, DateTimeOffset now)
    {
        if (string.IsNullOrWhiteSpace(variantId)) return null;
        var prices = sales.Where(s => s.Verified && s.Status == "sold" && s.VariantId == variantId && s.Condition == condition && s.Packaging == packaging && s.Currency == currency && s.Price > 0 && s.SoldAt <= now && s.SoldAt >= now.AddDays(-180)).DistinctBy(s => s.Id).Select(s => s.Price).Order().ToArray();
        if (prices.Length < 5) return null;
        decimal Q(decimal p) { var i = (prices.Length - 1) * p; return prices[(int)decimal.Floor(i)] + (prices[(int)decimal.Ceiling(i)] - prices[(int)decimal.Floor(i)]) * (i % 1); }
        return new(Q(.25m), Q(.5m), Q(.75m), prices.Length, currency);
    }
}
public static class Validation
{
    public static bool Image(string? photo, int maxBytes = 1_500_000)
    {
        if (photo is null) return true;
        var comma = photo.IndexOf(',');
        if (comma < 0 || !new[] { "data:image/jpeg;base64", "data:image/png;base64", "data:image/webp;base64" }.Contains(photo[..comma])) return false;
        try { return Convert.FromBase64String(photo[(comma + 1)..]).Length is > 0 && Convert.FromBase64String(photo[(comma + 1)..]).Length <= maxBytes; } catch { return false; }
    }
    public static string? Error(Garage? g)
    {
        if (g?.Cars is null || g.Lists is null || g.Cars.Count > 3000 || g.Lists.Count is < 1 or > 100 || !g.Lists.Contains("Koleksiyonum") || g.Lists.Any(l => string.IsNullOrWhiteSpace(l) || l.Length > 80) || g.Lists.Distinct().Count() != g.Lists.Count) return "Koleksiyon veya listeler geçersiz.";
        if (g.Cars.Any(c => c is null) || g.Cars.Select(c => c.Id).Distinct().Count() != g.Cars.Count) return "Araç kimlikleri benzersiz olmalı.";
        foreach (var c in g.Cars)
        {
            if (string.IsNullOrWhiteSpace(c.Id) || c.Id.Length > 100 || string.IsNullOrWhiteSpace(c.Name) || c.Name.Length > 160 || c.Brand is null || c.Brand.Length > 80 || c.Variant is null || c.Variant.Length > 200 || c.Color is null || c.Color.Length > 80 || c.ProductCode is null || c.ProductCode.Length > 80 || c.Series is null || c.Series.Length > 160 || c.Notes is null || c.Notes.Length > 4000 || c.Quantity is < 1 or > 9999 || c.Year is < 1968 or > 2100 || c.PurchasePrice < 0 || c.Currency is not ("TRY" or "USD" or "EUR") || c.Packaging is not ("carded" or "loose") || c.Condition is not ("mint" or "good" or "worn") || c.Lists is null || c.Lists.Count == 0 || c.Lists.Any(l => !g.Lists.Contains(l))) return "Araç alanlarını kontrol edin.";
            if (c.Photo?.Length > 2_100_000 || !Image(c.Photo)) return "Kayıt fotoğrafı JPEG, PNG veya WebP ve en fazla 1,5 MB olmalı.";
        }
        return null;
    }
}
