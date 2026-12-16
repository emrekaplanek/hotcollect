export const collectionStatLabels = {
  brand: "Marka",
  year: "Çıkış yılı",
  series: "Seri",
  monthly: "Edinim ayı",
  yearly: "Edinim yılı",
  spending: "Alış fiyatı",
  unpriced: "Fiyatı bilinmeyenler",
  dateFallback: "Satın alma tarihi bilinmeyenler",
  completedSeries: "Tamamlanan seriler",
  seriesScope: "Seri kapsamı",
};
export const packagingLabels = {
  Carded: "Kartonetli",
  Loose: "Kartonetsiz",
  Unknown: "Ambalaj bilinmiyor",
};
export const chartValue = (value) =>
  value == null ? "Bilinmiyor" : value === "" ? "Boş" : String(value);
export function collectionHref(stat, value, scope = {}) {
  const p = new URLSearchParams(
    stat === "packaging"
      ? { packaging: value }
      : {
          stat,
          ...Object.fromEntries(
            Object.entries(scope).filter(([, v]) => v != null),
          ),
        },
  );
  if (stat !== "packaging" && value !== undefined) {
    if (value === null) p.set("missing", "true");
    else p.set("value", String(value));
  }
  return "#collection?" + p;
}
export function collectionStatChip(f) {
  if (!f.stat) return null;
  const label = collectionStatLabels[f.stat] || "İstatistik";
  if (["unpriced", "dateFallback", "completedSeries"].includes(f.stat))
    return label;
  const value = f.missing === "true" ? "Bilinmiyor" : chartValue(f.value ?? "");
  if (f.stat === "seriesScope")
    return `${label}: ${value} · ${chartValue(f.scopeYear)} · ${chartValue(f.scopeSegment)}`;
  return `${label}: ${value}`;
}
