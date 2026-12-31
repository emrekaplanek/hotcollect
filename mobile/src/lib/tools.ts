import { getCulture } from './locale-core';
import { t as _t } from "./locale-core";
import type { Row } from "./api";

export const details = (...values: unknown[]) => values.filter(Boolean).join(" · ");
export const variantDetails = (c: Row = {}) => details(c.release_year, c.body_color, c.wheel_types);
export const number = (v: unknown) => Number(v ?? 0).toLocaleString(getCulture());
export const money = (v: unknown, currency: string) => {
  try {
    return new Intl.NumberFormat(getCulture(), { style: "currency", currency }).format(Number(v));
  } catch {
    return `${number(v)} ${currency}`;
  }
};
export const day = (v: string) => new Date(v).toLocaleDateString(getCulture());
export const moment = (v: string) =>
  new Date(v).toLocaleString(getCulture(), { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
export const initials = (name?: string | null) =>
  name?.trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join("").toLocaleUpperCase("tr-TR") || "";

export const statuses: Record<string, string> = {
  get Pending(){return _t("m_6ff84080");},
  get InReview(){return _t("m_a91dd1e9");},
  get AdditionalInformationRequired(){return _t("m_270f8ac4");},
  get Approved(){return _t("m_bd81f7ba");},
  get Rejected(){return _t("m_62e5e6cb");},
  get Resolved(){return _t("m_ddd36c01");},
  get Private(){return _t("m_a00871df");},
  get Processing(){return _t("m_aaf957d0");},
  get Inconclusive(){return _t("m_8309ae97");},
  get Failed(){return _t("m_1993fb21");},
  get Removed(){return _t("m_fcb4013c");},
  get Replaced(){return _t("m_03ca1443");},
  get Gallery(){return _t("m_de609f47");},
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
export function parsePrice(text: string, culture=getCulture()): number | null {
  const value = text.trim().replace(/\s/g, "");
  if (!/^\d[\d.,]*$/.test(value)) return null;
  const comma = value.lastIndexOf(",");
  const dot = value.lastIndexOf(".");
  let plain = value;
  if (comma >= 0 && dot < 0 && culture === "en-US") {
    if (!/^\d{1,3}(,\d{3})+$/.test(value)) return null;
    plain=value.replace(/,/g, "");
  }
  else if (comma > dot) plain = value.replace(/\./g, "").replace(",", ".");
  else if (comma >= 0) plain = value.replace(/,/g, "");
  else if (culture === "tr-TR" && /^\d{1,3}(\.\d{3})+$/.test(value)) plain = value.replace(/\./g, "");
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
  if (!has(catalog, key)) return _t("m_15e104b4");
  if (catalog[key] === null) return "Bilinmiyor";
  if (catalog[key] === "") return _t("m_b0c9b193");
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
