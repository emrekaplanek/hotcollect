import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import {
  Layers,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  Check,
} from "lucide-react";
import { useApp, useResource } from "../App";
import { Empty, Skeleton } from "../components";

import VehicleImage from "../VehicleImage";
export default function CollectionSeries({
  title = _t("m_26ca305d"),
  showEmpty = false,
}) {
  useHCTranslation(["common","collectionseries"]);

  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource("/collection/series?page=" + page, revision);
  // The home page hides an empty shelf; the "Serilerim" tab explains it instead.
  if (!state.data?.items?.length && !state.error && page === 1) {
    if (!showEmpty) return null;
    if (state.loading) return <Skeleton />;
    return (
      <Empty
        title={_t("m_df095def")}
        text={_t("m_7e599edc")}
        action={
          <a className="button primary" href="#catalog">{_t("m_087021e1")}</a>
        }
      />
    );
  }
  return (
    <section
      className="collection-series"
      aria-label={_t("m_36ded7b0")}
    >
      <header>
        <h2>{title}</h2>
        {(page > 1 || state.data?.hasMore) && (
          <div className="actions">
            <button
              className="icon-button"
              aria-label={_t("m_374c4dfd")}
              disabled={page === 1 || state.loading}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="icon-button"
              aria-label={_t("m_d618bb0a")}
              disabled={!state.data?.hasMore || state.loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </header>
      {state.error ? (
        <p role="alert">{_t("m_6880dba4")}</p>
      ) : (
        <div className="collection-series-track">
          {(state.data?.items || []).map((s) => (
            <a
              className={
                "series-collection-card" +
                (s.verified && s.owned === s.total ? " complete" : "")
              }
              key={JSON.stringify([s.name, s.year, s.segment])}
              href={
                "#series?" +
                new URLSearchParams({
                  name: s.name,
                  ...(s.year != null ? { year: s.year } : {}),
                  ...(s.segment != null ? { segment: s.segment } : {}),
                })
              }
              aria-label={_t("m_29a7f81b", {p0: s.name, p1: s.year || _t("m_f621e557"), p2: s.segment || _t("m_896e0857"), p3: s.owned, p4: s.total, p5: s.verified ? _t("m_db5d5714") : _t("m_ccdca554")})}
            >
              {s.preview_id && (
                <div className="series-collection-art" aria-hidden="true">
                  <VehicleImage
                    item={{
                      variant_id: s.preview_id,
                      catalog: { title: s.name },
                    }}
                  />
                </div>
              )}
              <span className="series-collection-icon" aria-hidden="true">
                {s.verified && s.owned === s.total ? (
                  <Check size={22} />
                ) : (
                  <Layers size={22} />
                )}
              </span>
              <div className="series-collection-title">
                <h3>{s.name}</h3>
                <small>
                  {[s.year, s.segment].filter(Boolean).join(" · ") ||
                    _t("m_6971184d")}
                </small>
                <span
                  title={
                    !s.verified
                      ? _t("m_09dadfb5")
                      : undefined
                  }
                >
                  {s.verified
                    ? s.owned === s.total
                      ? _t("m_6eae7c28")
                      : _t("m_f5e70f93")
                    : _t("m_540a62cf")}
                </span>
              </div>
              <div className="series-collection-count">
                <strong>
                  {s.owned}
                  <span>/{s.total}</span>
                </strong>
                <ArrowUpRight size={16} aria-hidden="true" />
              </div>
              {s.verified && (
                <span
                  className="series-collection-progress"
                  role="progressbar"
                  aria-label={s.name + " tamamlanma"}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Number(s.progress)}
                >
                  <i style={{ width: Number(s.progress) + "%" }} />
                </span>
              )}
            </a>
          ))}
        </div>
      )}
    </section>
  );
}
