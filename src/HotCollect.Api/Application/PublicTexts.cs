using System.Text.RegularExpressions;

namespace HotCollect.Application;

/// <summary>The built-in titles and descriptions of the public pages in both languages. An administrator can replace each one.</summary>
public static partial class PublicTexts
{
    public static readonly string[] Languages = ["tr", "en"];
    /// <summary>Key: page kind and language. A part in braces is filled in; a sentence whose part is empty is left out.</summary>
    public static readonly IReadOnlyDictionary<string, SeoText> Templates = new Dictionary<string, SeoText>
    {
        ["home.tr"] = T("Hot Wheels koleksiyonunu fotoğrafla tanı ve düzenle", "Hot Wheels araçlarını fotoğrafından bul, koleksiyonunu kaydet, eksiklerini takip et. Yıl, seri ve Treasure Hunt listeleri tek yerde."),
        ["home.en"] = T("Identify and organise your Hot Wheels collection", "Find Hot Wheels cars from a photo, record your collection and track what is missing. Year, series and Treasure Hunt lists in one place."),
        ["cars.tr"] = T("Hot Wheels araç listesi, A'dan Z'ye", "{count} Hot Wheels aracı ada göre sıralı. Her aracın renkleri, yılları, serileri ve ürün kodları."),
        ["cars.en"] = T("Hot Wheels cars from A to Z", "{count} Hot Wheels cars in alphabetical order, with their colours, years, series and product codes."),
        ["car.tr"] = T("Hot Wheels {name}: bütün renkler ve yıllar", "Hot Wheels {name}. {count} çeşit. Yıllar: {years}. Renk, seri, jant ve ürün kodlarını karşılaştır."),
        ["car.en"] = T("Hot Wheels {name}: every colour and year", "Hot Wheels {name}. {count} versions. Years: {years}. Compare colours, series, wheels and product codes."),
        ["variant.tr"] = T("Hot Wheels {name} {year} {color} {sku}", "Hot Wheels {name}. Yıl: {year}. Seri: {series}. Renk: {color}. Ürün kodu: {sku}."),
        ["variant.en"] = T("Hot Wheels {name} {year} {color} {sku}", "Hot Wheels {name}. Year: {year}. Series: {series}. Colour: {color}. Product code: {sku}."),
        ["years.tr"] = T("Yıllara göre Hot Wheels listeleri", "Hot Wheels araçlarının yıllara göre listeleri. İlk yıl {from}, son yıl {to}."),
        ["years.en"] = T("Hot Wheels lists by year", "Lists of Hot Wheels cars by release year, from {from} to {to}."),
        ["year.tr"] = T("Hot Wheels {year} araç listesi", "Hot Wheels {year} listesi: {count} araç çeşidi. Seri, renk ve ürün koduyla; yazdırılabilir."),
        ["year.en"] = T("Hot Wheels {year} list", "Hot Wheels {year} checklist: {count} versions with series, colour and product code. Printable."),
        ["rare.tr"] = T("Hot Wheels {rarity} listesi", "Bütün {rarity} araçları yıllara göre: {count} araç."),
        ["rare.en"] = T("Hot Wheels {rarity} list", "Every {rarity} car by year: {count} cars."),
        ["rareyear.tr"] = T("Hot Wheels {year} {rarity} listesi", "{year} yılının {rarity} araçları: {count} araç, renk, seri ve ürün koduyla."),
        ["rareyear.en"] = T("Hot Wheels {year} {rarity} list", "{rarity} cars of {year}: {count} cars with colour, series and product code."),
        ["brands.tr"] = T("Markalara göre Hot Wheels araçları", "Hot Wheels araçları otomobil markasına göre: {count} marka."),
        ["brands.en"] = T("Hot Wheels cars by brand", "Hot Wheels cars by car maker: {count} brands."),
        ["brand.tr"] = T("Hot Wheels {name} modelleri", "Hot Wheels {name} araçları: {cars} model, {count} çeşit. Yıllar: {years}."),
        ["brand.en"] = T("Hot Wheels {name} models", "Hot Wheels {name} cars: {cars} models, {count} versions. Years: {years}."),
        ["seriesindex.tr"] = T("Hot Wheels serileri", "Hot Wheels serileri ve içindeki araçlar: {count} seri."),
        ["seriesindex.en"] = T("Hot Wheels series", "Hot Wheels series and the cars in them: {count} series."),
        ["series.tr"] = T("Hot Wheels {name} serisi araç listesi", "{name} serisindeki {count} araç çeşidi. Yıllar: {years}. Renk, jant ve ürün koduyla."),
        ["series.en"] = T("Hot Wheels {name} series list", "{count} versions in the {name} series. Years: {years}. With colour, wheels and product code."),
        ["guides.tr"] = T("Hot Wheels koleksiyon rehberleri", "Treasure Hunt işaretleri, kartonet kodları, saklama ve değer üzerine kısa rehberler."),
        ["guides.en"] = T("Hot Wheels collecting guides", "Short guides to Treasure Hunt marks, card codes, storage and value."),
        ["collections.tr"] = T("Seçilmiş Hot Wheels listeleri", "Temaya göre elle seçilmiş Hot Wheels araç listeleri."),
        ["collections.en"] = T("Hand-picked Hot Wheels lists", "Hot Wheels cars picked by hand, by theme."),
        ["photo.tr"] = T("Fotoğraftan Hot Wheels aracı bulma", "Aracın veya kartonetin fotoğrafını çek; HotCollect katalogdaki eşleşmeleri göstersin, sen onayla."),
        ["photo.en"] = T("Find a Hot Wheels car from a photo", "Take a photo of the car or its card. HotCollect shows matching catalogue entries and you confirm."),
        ["tracker.tr"] = T("Hot Wheels koleksiyon takip uygulaması", "Sahip olduğun her kopyayı, eksik araçlarını ve isteklerini tek yerde kaydet."),
        ["tracker.en"] = T("Hot Wheels collection tracker", "Record every copy you own, what is missing and what you want, in one place."),
        ["collector.tr"] = T("{name} adlı koleksiyoncunun Hot Wheels koleksiyonu", "{name} HotCollect koleksiyonunu paylaşıyor: {count} farklı araç."),
        ["collector.en"] = T("Hot Wheels collection of {name}", "{name} shares a HotCollect collection: {count} different cars."),
        ["find.tr"] = T("Hot Wheels araç ve ürün kodu arama", "Araç adı veya kartonetteki ürün koduyla ara."),
        ["find.en"] = T("Search Hot Wheels cars and product codes", "Search by car name or by the product code on the card."),
    };
    static SeoText T(string title, string description) => new() { Title = title, Description = description };

    static readonly Dictionary<string, string[]> Fields = Templates.Keys.Select(k => k.Split('.')[0]).Distinct()
        .ToDictionary(k => k, k => Languages.SelectMany(l => Field().Matches(Templates[k + "." + l].Title + Templates[k + "." + l].Description)).Select(m => m.Groups[1].Value).Append("site").Distinct().ToArray());
    public static string[] Allowed(string key) => Fields[key.Split('.')[0]];
    public static string? Unknown(string key, string text) => Field().Matches(text).Select(m => m.Groups[1].Value).FirstOrDefault(f => !Allowed(key).Contains(f));

    /// <summary>Fills a text in. A sentence that names an empty field disappears, so nothing is ever claimed as "unknown".</summary>
    public static string Fill(string text, IReadOnlyDictionary<string, string> values, bool sentences)
    {
        string One(string part) => Field().Replace(part, m => values.GetValueOrDefault(m.Groups[1].Value, ""));
        if (!sentences) return Spaces().Replace(One(text), " ").Trim();
        return string.Join(' ', Sentence().Split(text).Where(s => Field().Matches(s).All(m => values.GetValueOrDefault(m.Groups[1].Value, "") != "")).Select(One)).Trim();
    }
    [GeneratedRegex("\\{([a-z]+)\\}")] private static partial Regex Field();
    [GeneratedRegex("(?<=\\.) ")] private static partial Regex Sentence();
    [GeneratedRegex("\\s+")] private static partial Regex Spaces();
}
