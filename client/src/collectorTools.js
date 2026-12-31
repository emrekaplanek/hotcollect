import { t as _t } from "./locale.js";
export const comparisonFields = [
  ["Model", "title"],
  ["Çıkış yılı", "release_year"],
  ["Ürün kodu", "sku"],
  ["Renk", "body_color"],
  ["Jant", "wheel_types"],
  ["Seri", "series_name"],
  ["Seri numarası", "series_index"],
  ["Araç kategorisi", "segment"],
  ["Nadirlik", "rarity"],
  ["Ölçek", "scale"],
  ["Kalıp kodu", "casting_number"],
  ["İç renk", "interior_colors"],
  ["Taban rengi", "base_color"],
];
export function fieldValue(catalog, key) {
  if (!Object.hasOwn(catalog, key)) return _t("m_15e104b4");
  if (catalog[key] === null) return "Bilinmiyor";
  if (catalog[key] === "") return _t("m_b0c9b193");
  return String(catalog[key]);
}
export function differs(items, key) {
  return (
    new Set(
      items.map((item) =>
        Object.hasOwn(item.catalog, key)
          ? JSON.stringify([typeof item.catalog[key], item.catalog[key]])
          : "absent",
      ),
    ).size > 1
  );
}
// Browser preferences are scoped to the signed-in account; no catalog data is stored.
export function preferenceKey(session, name) {
  const identity = `${session.developmentProfile || ""}:${session.email || session.name || "local"}`;
  let hash = 2166136261;
  for (const character of identity)
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return `hotcollect-${name}-${(hash >>> 0).toString(36)}`;
}
export function readPreference(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function writePreference(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Optional API scalars (notably bool Wishlist and int Year) cannot bind empty strings.
export function cleanCatalogFilters(filters) {
  const keys = [
    "brand",
    "year",
    "series",
    "color",
    "type",
    "rarity",
    "model",
    "owned",
    "wishlist",
  ];
  return Object.fromEntries(
    Object.entries(filters).filter(
      ([key, value]) =>
        keys.includes(key) &&
        value !== "" &&
        value != null &&
        (key !== "wishlist" || value === "true"),
    ),
  );
}
