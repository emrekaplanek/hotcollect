import type { Row } from "./api";

export const details = (...values: unknown[]) => values.filter(Boolean).join(" · ");
export const variantDetails = (c: Row = {}) => details(c.release_year, c.body_color, c.wheel_types);
export const number = (v: unknown) => Number(v ?? 0).toLocaleString("tr-TR");
export const money = (v: unknown, currency: string) => {
  try {
    return new Intl.NumberFormat("tr-TR", { style: "currency", currency }).format(Number(v));
  } catch {
    return `${number(v)} ${currency}`;
  }
};
export const day = (v: string) => new Date(v).toLocaleDateString("tr-TR");
export const moment = (v: string) =>
  new Date(v).toLocaleString("tr-TR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const initials = (name?: string | null) =>
  name?.trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join("").toLocaleUpperCase("tr-TR") || "";

export const statuses: Record<string, string> = {
  Pending: "Bekliyor",
  InReview: "İnceleniyor",
  AdditionalInformationRequired: "Ek bilgi / fotoğraf gerekli",
  Approved: "Onaylandı",
  Rejected: "Reddedildi",
  Resolved: "Sonuçlandı",
  Private: "Kişisel",
  Processing: "İşleniyor",
  Inconclusive: "Belirsiz",
  Failed: "Başarısız",
  Removed: "Kaldırıldı",
  Replaced: "Yenisiyle değiştirildi",
  Gallery: "Katalogda",
};
/** Hot Wheels product codes such as CFH97, X1234 or 12345. */
export const isProductCode = (text: string) => /^([A-Z]{3}\d{2}|[A-Z]\d{4}|\d{5})(-[A-Z0-9]{1,5})?$/i.test(text);
export const reportReasons: [string, string][] = [
  ["Inappropriate", "Uygunsuz içerik"],
  ["PersonalData", "Kişisel veri"],
  ["WrongVehicle", "Yanlış araç"],
  ["LowQuality", "Düşük kalite"],
  ["Copyright", "Telif hakkı"],
  ["Other", "Diğer"],
];

export type Instance = {
  condition: string;
  packaging: string;
  purchasePrice: number | null;
  currency: string;
  purchaseDate: string | null;
  notes: string;
  version: number;
};
export const defaultInstance: Instance = {
  condition: "Unknown",
  packaging: "Unknown",
  purchasePrice: null,
  currency: "TRY",
  purchaseDate: null,
  notes: "",
  version: 1,
};
/** Accepts "1.250,50" and "1250.50"; null means the text is not a valid price. */
export function parsePrice(text: string): number | null {
  const value = text.trim().replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(value)) return null;
  const comma = value.lastIndexOf(",");
  const dot = value.lastIndexOf(".");
  let plain = value;
  if (comma > dot) plain = value.replace(/\./g, "").replace(",", ".");
  else if (comma >= 0) plain = value.replace(/,/g, "");
  else if (/^\d{1,3}(\.\d{3})+$/.test(value)) plain = value.replace(/\./g, "");
  const result = Number(plain);
  return Number.isFinite(result) && result <= 999_999_999_999 ? result : null;
}

/* Catalog fields -------------------------------------------------------- */
export const SPEC_GROUPS: [string, [string, string][]][] = [
  ["Katalog bilgileri", [["Ürün kodu", "sku"], ["Çıkış yılı", "release_year"], ["Marka", "oem"], ["Araç kategorisi", "segment"], ["Ürün grubu", "assortment"], ["Seri", "series_name"], ["Seri numarası", "series_index"], ["Mainline numarası", "mainline_index"], ["Nadirlik", "rarity"]]],
  ["Görünüm", [["Renk", "body_color"], ["Jant", "wheel_types"], ["İç renk", "interior_colors"], ["Taban rengi", "base_color"]]],
  ["Üretim", [["Ölçek", "scale"], ["Taban malzemesi", "base_material"], ["Üretim ülkesi", "country_of_origin"], ["Kalıp kodu", "casting_number"]]],
];
export const EDITABLE_FIELDS: [string, string][] = [["Araç adı", "title"], ...SPEC_GROUPS.flatMap(([, fields]) => fields)];
export const fieldLabel: Record<string, string> = Object.fromEntries(EDITABLE_FIELDS.map(([label, key]) => [key, label]));
export const known = (v: unknown) => v !== null && v !== undefined && v !== "";
export const shownValue = (v: unknown) => (known(v) ? String(v) : "Bilinmiyor");
export const has = (o: object, key: string) => Object.prototype.hasOwnProperty.call(o, key);

/* Comparison ------------------------------------------------------------ */
export const comparisonFields: [string, string][] = [
  ["Model", "title"], ["Çıkış yılı", "release_year"], ["Ürün kodu", "sku"], ["Renk", "body_color"], ["Jant", "wheel_types"], ["Seri", "series_name"], ["Seri numarası", "series_index"], ["Araç kategorisi", "segment"], ["Nadirlik", "rarity"], ["Ölçek", "scale"], ["Kalıp kodu", "casting_number"], ["İç renk", "interior_colors"], ["Taban rengi", "base_color"],
];
/** An absent field, a null and an empty text are three different facts in the source catalog. */
export function fieldValue(catalog: Row, key: string) {
  if (!has(catalog, key)) return "Kaynakta alan yok";
  if (catalog[key] === null) return "Bilinmiyor";
  if (catalog[key] === "") return "Boş";
  return String(catalog[key]);
}
export const differs = (items: Row[], key: string) =>
  new Set(items.map((i) => (has(i.catalog, key) ? JSON.stringify([typeof i.catalog[key], i.catalog[key]]) : "absent"))).size > 1;

/* Paging ---------------------------------------------------------------- */
export const PAGE_SIZES = [30, 50, 80, 100, 200];
export function pageNumbers(page: number, pages: number): (number | string)[] {
  const set = new Set([1, pages]);
  for (let p = page - 1; p <= page + 1; p++) if (p >= 1 && p <= pages) set.add(p);
  const out: (number | string)[] = [];
  [...set].sort((a, b) => a - b).forEach((p, i, sorted) => {
    const prev = sorted[i - 1];
    if (prev && p - prev === 2) out.push(prev + 1);
    else if (prev && p - prev > 2) out.push("gap-" + p);
    out.push(p);
  });
  return out;
}

/* Hot Wheels garages ---------------------------------------------------- */
export const COVERS: [string, string][] = [
  ["jdm", "JDM"], ["american-muscle", "American Muscle"], ["supercar", "Supercar"], ["ralli", "Ralli"], ["off-road", "Off-Road"], ["formula", "Formula"], ["le-mans", "Le Mans"], ["hot-rod", "Hot Rod"], ["lowrider", "Lowrider"],
];
