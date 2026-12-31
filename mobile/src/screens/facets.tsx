import { t as _t, ui as _ui, metadata } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React from "react";
import type { Row as Data } from "@/lib/api";
import { FACETS, type Filters, SEP, splitValues } from "@/lib/filters";
import { Select } from "@/ui/kit";

const rare = "Nadir araçlar";
/** `single` keeps one value per field, as the collection filters of the web do. */
export function FacetFields({ facets, filters, change, single }: { facets: Data | null; filters: Filters; change: (key: string, value: string) => void; single?: boolean }) {
  useHCTranslation(["common","facets"]);

  return (
    <>
      {FACETS.map(([key, label, field]) => {
        const selected = single ? [filters[key]].filter(Boolean) : splitValues(filters[key]);
        let values: string[] = (facets?.[field] ?? []).map((x: Data) => String(x.value));
        if (field === "release_year") values = values.sort((a, b) => Number(b) - Number(a));
        // A selected value stays visible even when the current data does not list it.
        const options = [...selected.filter((s) => !values.includes(s)), ...values].map((v) => ({ value: v, label: v === "rare" ? _ui(rare) : metadata(key==="color"?"color":key==="type"?"vehicle-type":"",v) }));
        return single
          ? <Select key={key} label={_ui(label)} options={[{ value: "", label: _t("m_c887d6f4") }, ...options]} value={filters[key] || ""} onChange={(v: string) => change(key, v)} />
          : <Select key={key} multi label={_ui(label)} options={options} value={selected} onChange={(v: string[]) => change(key, v.join(SEP))} />;
      })}
    </>
  );
}
