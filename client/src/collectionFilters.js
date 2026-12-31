import { t as _t, ui as _ui } from "./locale.js";
export const collectionStatLabels = {
  get brand(){return _t("m_99709e73");},
  get year(){return _t("m_9bb56d53");},
  get series(){return _t("m_fdac3b34");},
  get monthly(){return _t("m_fdeda89c");},
  get yearly(){return _t("m_3a65542e");},
  get spending(){return _t("m_c7709490");},
  get unpriced(){return _t("m_8a5b3374");},
  get dateFallback(){return _t("m_dd010cf9");},
  get completedSeries(){return _t("m_008325c9");},
  get seriesScope(){return _t("m_064331f6");},
};
export const packagingLabels = {
  get Carded(){return _t("m_7fd090ac");},
  get Loose(){return _t("m_d6cdafa3");},
  get Unknown(){return _t("m_38cc4a1b");},
};
export const chartValue = (value) =>
  value == null ? _ui("Bilinmiyor") : value === "" ? _t("m_b0c9b193") : String(value);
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
  const label = _ui(collectionStatLabels[f.stat]) || _t("m_724e53ff");
  if (["unpriced", "dateFallback", "completedSeries"].includes(f.stat))
    return label;
  const value = f.missing === "true" ? _ui("Bilinmiyor") : chartValue(f.value ?? "");
  if (f.stat === "seriesScope")
    return `${label}: ${value} · ${chartValue(f.scopeYear)} · ${chartValue(f.scopeSegment)}`;
  return `${label}: ${value}`;
}
