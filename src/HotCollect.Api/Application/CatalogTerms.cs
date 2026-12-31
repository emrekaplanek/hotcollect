using System.Globalization;
using System.Text;
namespace HotCollect.Application;
public static class CatalogTerms
{
    static readonly Dictionary<string,string> Colors=new(StringComparer.OrdinalIgnoreCase) {
        ["siyah"]="Black",["beyaz"]="White",["kirmizi"]="Red",["mavi"]="Blue",["yesil"]="Green",["sari"]="Yellow",["turuncu"]="Orange",["mor"]="Purple",["pembe"]="Pink",["gumus"]="Silver",["altin"]="Gold",["gri"]="Gray",["grey"]="Gray",["kahverengi"]="Brown",["bej"]="Beige",["bronz"]="Bronze",["krom"]="Chrome",["turkuaz"]="Turquoise",
    };
    static readonly Dictionary<string,string> Types=new(StringComparer.OrdinalIgnoreCase) { ["otomobil"]="Car",["kamyon"]="Truck",["motosiklet"]="Motorcycle",["otobus"]="Bus",["minibus"]="Van",["pikap"]="Pickup" };
    public static string? SearchAlias(string? query) => Color(query) ?? (query is null?null:Types.GetValueOrDefault(Fold(query.Trim()))??Types.Values.FirstOrDefault(v=>v.Equals(query.Trim(),StringComparison.OrdinalIgnoreCase)));
    public static string Fold(string text) => string.Concat(text.Replace('ı','i').Replace('İ','I').Normalize(NormalizationForm.FormD).Where(c=>CharUnicodeInfo.GetUnicodeCategory(c)!=UnicodeCategory.NonSpacingMark)).ToLowerInvariant();
    public static string? Color(string? query) => query is null ? null : Colors.GetValueOrDefault(Fold(query.Trim())) ?? (Colors.Values.FirstOrDefault(v=>v.Equals(query.Trim(),StringComparison.OrdinalIgnoreCase)));
}
