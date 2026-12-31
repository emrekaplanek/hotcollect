import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp } from "../App";
import {
  preferenceKey,
  readPreference,
  writePreference,
} from "../collectorTools";
export default function SavedFilters({ page, query }) {
  useHCTranslation(["common","savedfilters"]);

  const { session, notify } = useApp();
  const key = preferenceKey(session, "saved-filters-" + page);
  const [saved, setSaved] = useState(() => {
      const stored = readPreference(key, []);
      return Array.isArray(stored)
        ? stored
            .filter(
              (x) => typeof x.name === "string" && typeof x.query === "string",
            )
            .slice(0, 10)
        : [];
    }),
    [name, setName] = useState("");
  const save = (next) => {
    if (!writePreference(key, next))
      notify(_t("m_3dd361fc"));
    setSaved(next);
  };
  // Nothing saved and nothing to save: the row would only push the vehicles down.
  const active = [...new URLSearchParams(query)].some(
    ([k, v]) => v && k !== "sort",
  );
  if (!saved.length && !active) return null;
  return (
    <details className="saved-filters">
      <summary>{_t("m_db88efb0", {p0: saved.length})}</summary>
      <p className="muted">{_t("m_cf7499c8")}</p>
      <form
        className="actions"
        onSubmit={(e) => {
          e.preventDefault();
          const label = name.trim();
          if (!label) return;
          save(
            [
              ...saved.filter((s) => s.name !== label),
              { name: label, query },
            ].slice(-10),
          );
          setName("");
        }}
      >
        <label>{_t("m_7993ad6d")}<input
            maxLength={50}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={_t("m_e84294f7")}
          />
        </label>
        <button>{_t("m_2c85086f")}</button>
      </form>
      <ul>
        {saved.map((filter, i) => (
          <li key={filter.name}>
            <a href={`#${page}${filter.query ? "?" + filter.query : ""}`}>
              {filter.name}
            </a>
            <button
              onClick={() => save(saved.filter((_, index) => index !== i))}
              aria-label={_t("m_1247c6d0", {p0: filter.name})}
            >{_t("m_2a243d1e")}</button>
          </li>
        ))}
      </ul>
    </details>
  );
}
