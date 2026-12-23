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
  title = "Serilerim",
  showEmpty = false,
}) {
  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource("/collection/series?page=" + page, revision);
  // The home page hides an empty shelf; the "Serilerim" tab explains it instead.
  if (!state.data?.items?.length && !state.error && page === 1) {
    if (!showEmpty) return null;
    if (state.loading) return <Skeleton />;
    return (
      <Empty
        title="Henüz bir serin yok."
        text="Koleksiyonuna araç ekledikçe serilerin ve ilerlemen burada görünür."
        action={
          <a className="button primary" href="#catalog">
            Kataloğu aç
          </a>
        }
      />
    );
  }
  return (
    <section
      className="collection-series"
      aria-label="Koleksiyonumdaki seriler"
    >
      <header>
        <h2>{title}</h2>
        {(page > 1 || state.data?.hasMore) && (
          <div className="actions">
            <button
              className="icon-button"
              aria-label="Önceki seriler"
              disabled={page === 1 || state.loading}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="icon-button"
              aria-label="Sonraki seriler"
              disabled={!state.data?.hasMore || state.loading}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        )}
      </header>
      {state.error ? (
        <p role="alert">Seriler yüklenemedi.</p>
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
              aria-label={`${s.name} · ${s.year || "Yıl bilinmiyor"} · ${s.segment || "Kategori bilinmiyor"}: ${s.owned}/${s.total} ${s.verified ? "seri varyantı" : "katalog kaydı"}`}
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
                    "Katalog serisi"}
                </small>
                <span
                  title={
                    !s.verified
                      ? "Katalog kapsamı doğrulanmadı; sayaç katalogdaki bilinen varyantları gösterir."
                      : undefined
                  }
                >
                  {s.verified
                    ? s.owned === s.total
                      ? "Seri tamamlandı"
                      : "Doğrulanmış seri"
                    : "Bilinen katalog"}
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
