import React from "react";
import type { Row as Data } from "@/lib/api";
import { FACETS, type Filters, SEP, splitValues } from "@/lib/filters";
import { Select } from "@/ui/kit";

const rare = "Nadir araçlar";
/** `single` keeps one value per field, as the collection filters of the web do. */
export function FacetFields({ facets, filters, change, single }: { facets: Data | null; filters: Filters; change: (key: string, value: string) => void; single?: boolean }) {
  return (
    <>
      {FACETS.map(([key, label, field]) => {
        const selected = single ? [filters[key]].filter(Boolean) : splitValues(filters[key]);
        let values: string[] = (facets?.[field] ?? []).map((x: Data) => String(x.value));
        if (field === "release_year") values = values.sort((a, b) => Number(b) - Number(a));
        // A selected value stays visible even when the current data does not list it.
        const options = [...selected.filter((s) => !values.includes(s)), ...values].map((v) => ({ value: v, label: v === "rare" ? rare : v }));
        return single
          ? <Select key={key} label={label} options={[{ value: "", label: "Tümü" }, ...options]} value={filters[key] || ""} onChange={(v: string) => change(key, v)} />
          : <Select key={key} multi label={label} options={options} value={selected} onChange={(v: string[]) => change(key, v.join(SEP))} />;
      })}
    </>
  );
}
