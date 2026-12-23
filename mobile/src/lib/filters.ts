import { has } from "./tools";

export type Filters = Record<string, string>;
export const SEP = "|";
export const MULTI = ["brand", "year", "series", "color", "type", "rarity"];
export const FACETS: [string, string, string][] = [
  ["brand", "Marka", "oem"],
  ["year", "Çıkış yılı", "release_year"],
  ["series", "Seri", "series_name"],
  ["color", "Renk", "body_color"],
  ["type", "Araç kategorisi", "segment"],
  ["rarity", "Nadirlik", "rarity"],
];
export const splitValues = (v?: string) => (v ? v.split(SEP).filter(Boolean) : []);
export const newSeed = () => Math.random().toString(36).slice(2, 10);

const catalogKeys = [...MULTI, "model", "owned", "wishlist"];
// Optional API scalars (bool Wishlist, int Year) cannot bind empty strings.
export const cleanCatalogFilters = (filters: Filters): Filters =>
  Object.fromEntries(
    Object.entries(filters).filter(([k, v]) => catalogKeys.includes(k) && v !== "" && v != null && (k !== "wishlist" || v === "true")),
  );
export function catalogParams(view: { filters: Filters; term: string; sort: string; seed: string; page: number; pageSize: number }) {
  const filters = cleanCatalogFilters(view.filters);
  const plain = !view.term.trim() && !Object.keys(filters).length;
  return {
    ...filters,
    q: view.term,
    ...(plain ? { withImage: true } : {}),
    sort: view.sort,
    ...(view.sort === "random" ? { seed: view.seed } : {}),
    page: view.page,
    pageSize: view.pageSize,
  };
}

export const collectionStatLabels: Record<string, string> = {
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
export const packagingLabels: Record<string, string> = { Carded: "Kartonetli", Loose: "Kartonetsiz", Unknown: "Ambalaj bilinmiyor" };
export const chartValue = (v: unknown) => (v == null ? "Bilinmiyor" : v === "" ? "Boş" : String(v));

/** The collection filter that a statistics card or chart bar opens. */
export function collectionStat(stat: string, value?: unknown, scope: Record<string, unknown> = {}): Filters {
  if (stat === "packaging") return { packaging: String(value) };
  const out: Filters = { stat };
  for (const [k, v] of Object.entries(scope)) if (v != null) out[k] = String(v);
  if (value === null) out.missing = "true";
  else if (value !== undefined) out.value = String(value);
  return out;
}
export function collectionStatChip(f: Filters): string | null {
  if (!f.stat) return null;
  const label = collectionStatLabels[f.stat] || "İstatistik";
  if (["unpriced", "dateFallback", "completedSeries"].includes(f.stat)) return label;
  const value = f.missing === "true" ? "Bilinmiyor" : chartValue(f.value ?? "");
  if (f.stat === "seriesScope") return `${label}: ${value} · ${chartValue(f.scopeYear)} · ${chartValue(f.scopeSegment)}`;
  return `${label}: ${value}`;
}
const statKeys = ["stat", "value", "missing", "scopeYear", "scopeSegment"];
export const collectionKeys = [...MULTI, "model", "q", "packaging", ...statKeys];
export const pickCollection = (f: Filters): Filters => Object.fromEntries(Object.entries(f).filter(([k]) => collectionKeys.includes(k)));
export type Chip = { id: string; label: string; without: Filters };
/** One removable chip per active filter; the statistics filter is removed as a whole. */
export function collectionChips(f: Filters): Chip[] {
  const drop = (...keys: string[]) => Object.fromEntries(Object.entries(f).filter(([k]) => !keys.includes(k)));
  const chips: Chip[] = [];
  const stat = collectionStatChip(f);
  if (stat) chips.push({ id: "stat", label: stat, without: drop(...statKeys) });
  if (f.packaging) chips.push({ id: "packaging", label: packagingLabels[f.packaging] ?? f.packaging, without: drop("packaging") });
  // The collection API takes one value per field, so the value is never split.
  for (const key of MULTI) if (f[key]) chips.push({ id: key, label: key === "rarity" && f[key] === "rare" ? "Nadir araçlar" : f[key], without: drop(key) });
  if (f.model) chips.push({ id: "model", label: `Model: ${f.model}`, without: drop("model") });
  return chips;
}
export const encodeFilters = (f: Filters) =>
  Object.entries(f).filter(([k]) => has(f, k)).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
