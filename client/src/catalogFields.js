import { Factory, Info, Palette } from "lucide-react";

// Specs grouped into small panels; fields the catalog record lacks are left out.
export const SPEC_GROUPS = [
  [
    "Katalog bilgileri",
    Info,
    [
      ["Ürün kodu", "sku"],
      ["Çıkış yılı", "release_year"],
      ["Marka", "oem"],
      ["Araç kategorisi", "segment"],
      ["Ürün grubu", "assortment"],
      ["Seri", "series_name"],
      ["Seri numarası", "series_index"],
      ["Mainline numarası", "mainline_index"],
      ["Nadirlik", "rarity"],
    ],
  ],
  [
    "Görünüm",
    Palette,
    [
      ["Renk", "body_color"],
      ["Jant", "wheel_types"],
      ["İç renk", "interior_colors"],
      ["Taban rengi", "base_color"],
    ],
  ],
  [
    "Üretim",
    Factory,
    [
      ["Ölçek", "scale"],
      ["Taban malzemesi", "base_material"],
      ["Üretim ülkesi", "country_of_origin"],
      ["Kalıp kodu", "casting_number"],
    ],
  ],
];

// Fields a user may suggest a fix for (the title plus every spec above).
export const EDITABLE_FIELDS = [
  ["Araç adı", "title"],
  ...SPEC_GROUPS.flatMap(([, , fields]) => fields),
];
export const fieldLabel = Object.fromEntries(
  EDITABLE_FIELDS.map(([label, key]) => [key, label]),
);
export const shownValue = (value) =>
  value === null || value === undefined || value === ""
    ? "Bilinmiyor"
    : String(value);
