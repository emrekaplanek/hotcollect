import React, { useState } from "react";
import { useApp } from "../App";
import {
  preferenceKey,
  readPreference,
  writePreference,
} from "../collectorTools";
export default function SavedFilters({ page, query }) {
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
      notify("Tarayıcı filtreyi saklayamadı. Depolama izinlerini kontrol et.");
    setSaved(next);
  };
  // Nothing saved and nothing to save: the row would only push the vehicles down.
  const active = [...new URLSearchParams(query)].some(
    ([k, v]) => v && k !== "sort",
  );
  if (!saved.length && !active) return null;
  return (
    <details className="saved-filters">
      <summary>Kayıtlı filtreler ({saved.length})</summary>
      <p className="muted">Bu hesap için yalnız bu tarayıcıda saklanır.</p>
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
        <label>
          Filtre adı
          <input
            maxLength={50}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Örn. Kartonetli Premium"
          />
        </label>
        <button>Mevcut filtreyi kaydet</button>
      </form>
      <ul>
        {saved.map((filter, i) => (
          <li key={filter.name}>
            <a href={`#${page}${filter.query ? "?" + filter.query : ""}`}>
              {filter.name}
            </a>
            <button
              onClick={() => save(saved.filter((_, index) => index !== i))}
              aria-label={`${filter.name} kayıtlı filtresini kaldır`}
            >
              Kaldır
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
