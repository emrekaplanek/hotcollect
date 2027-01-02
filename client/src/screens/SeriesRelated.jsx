import React from "react";
import { ArrowRight, Check } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import VehicleImage from "../VehicleImage";
import { useLocale } from "../i18n";
import { t } from "../locale";

// Keep the exact official series scope, including missing vs. empty year/segment.
export function seriesScope(catalog) {
  return new URLSearchParams({
    name: catalog.series_name,
    ...(catalog.release_year != null ? { year: catalog.release_year } : {}),
    ...(catalog.segment != null ? { segment: catalog.segment } : {}),
  });
}
export const seriesHref = (catalog) => "#series?" + seriesScope(catalog);

export function openFromSeries(item, href, open) {
  open(item, { kind: "series", href });
}

export default function SeriesRelated({ catalog, currentId }) {
  useLocale("common");
  const { revision, open } = useApp();
  const query = new URLSearchParams({
    stat: "seriesScope",
    value: catalog.series_name,
    page: 1,
    pageSize: 7,
    ...(catalog.release_year != null
      ? { scopeYear: catalog.release_year }
      : {}),
    ...(catalog.segment != null ? { scopeSegment: catalog.segment } : {}),
  });
  // Only seven collection records are requested, never the entire catalogue.
  const state = useResource("/collection?" + query, revision);
  const href = seriesHref(catalog);
  const others = (state.data?.items || [])
    .filter(
      (item) =>
        String(item.variant_id).toLowerCase() !==
        String(currentId).toLowerCase(),
    )
    .slice(0, 6);
  if (state.data && !others.length && !state.error) return null;
  return (
    <section
      className="series-related"
      aria-label={t("seriesNavigation.owned")}
    >
      <header>
        <h2>{t("seriesNavigation.owned")}</h2>
        <a href={href}>
          {t("seriesNavigation.all")}{" "}
          <ArrowRight size={16} aria-hidden="true" />
        </a>
      </header>
      <Resource state={state}>
        {() => (
          <div className="series-related-track">
            {others.map((item) => (
              <button
                className="series-related-card"
                key={item.variant_id}
                onClick={() => openFromSeries(item, href, open)}
                aria-label={t("seriesNavigation.open", {
                  name: item.catalog?.title || t("m_b2e05a90"),
                })}
              >
                <div className="series-related-photo">
                  <VehicleImage item={item} />
                  <span
                    className="ownership"
                    role="img"
                    aria-label={t("m_49d48704")}
                  >
                    <Check size={16} strokeWidth={3} aria-hidden="true" />
                  </span>
                </div>
                <strong>{item.catalog?.title || t("m_b2e05a90")}</strong>
              </button>
            ))}
          </div>
        )}
      </Resource>
    </section>
  );
}
