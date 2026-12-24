import { KPI_INFO } from "../kpiInfo";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import {
  collectionHref,
  chartValue,
  packagingLabels,
} from "../collectionFilters";
import { money, details } from "../lib";
import {
  Car,
  Layers,
  Tags,
  Flame,
  Trophy,
  Package,
  PackageOpen,
  Factory,
  CalendarDays,
  ListOrdered,
  CalendarRange,
  CalendarClock,
  Wallet,
} from "lucide-react";

function HuntIcon() {
  return (
    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="16" cy="16" r="14" />
      <Flame
        x="5"
        y="4"
        width="22"
        height="23"
        fill="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function SuperHuntIcon() {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6 16 2l13 4v8c0 7-6 12-13 16C9 26 3 21 3 14Z" />
      <path d="M7 11h8m-4 0v9m7-9v9m6-9v9m-6-5h6" />
    </svg>
  );
}

export default function Stats() {
  const { revision } = useApp();
  const state = useResource("/statistics", revision);
  // Charts are closed on phones to keep the page short; larger screens show them.
  const [wide] = useState(() => matchMedia("(min-width: 760px)").matches);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Koleksiyon istatistikleri</h1>
          <p>Gerçek kopyalarından hesaplanan koleksiyon istatistiklerin.</p>
        </div>
      </div>
      <Resource state={state}>
        {(d) => (
          <>
            <div className="kpi-grid stats-kpis">
              {[
                ["physical_count", "Fiziksel araç", Car, "#collection"],
                ["variant_count", "Çeşit sayısı", Layers, "#collection"],
                ["model_count", "Farklı model etiketi", Tags, "#collection"],
                [
                  "treasure_hunt",
                  "Treasure Hunt",
                  HuntIcon,
                  "#collection?rarity=Treasure%20Hunt",
                ],
                [
                  "super_treasure_hunt",
                  "Super Treasure Hunt",
                  SuperHuntIcon,
                  "#collection?rarity=Super%20Treasure%20Hunt",
                ],
                [
                  "completed_series",
                  "Tamamlanan seri",
                  Trophy,
                  collectionHref("completedSeries"),
                ],
                [
                  "carded",
                  "Kartonetli",
                  Package,
                  "#collection?packaging=Carded",
                ],
                [
                  "loose",
                  "Kartonetsiz",
                  PackageOpen,
                  "#collection?packaging=Loose",
                ],
              ].map(([k, label, Icon, href]) => (
                <div className="kpi-wrap" key={k}>
                  <a
                    className="kpi"
                    href={href}
                    aria-describedby={"kpi-info-" + k}
                  >
                    <div className="metric-icon" aria-hidden="true">
                      <Icon />
                    </div>
                    <span>{label}</span>
                    <strong>
                      {d.totals[k] === undefined
                        ? "—"
                        : Number(d.totals[k]).toLocaleString("tr-TR")}
                    </strong>
                    <small>Araçları gör</small>
                  </a>
                  <button
                    type="button"
                    className="info-tip"
                    aria-label={label + " hakkında bilgi"}
                  >
                    i
                    <span role="tooltip" id={"kpi-info-" + k}>
                      {KPI_INFO[k]}
                    </span>
                  </button>
                </div>
              ))}
            </div>
            <section className="panel stat-panel">
              <h2 className="panel-title">
                <span className="panel-icon" aria-hidden="true">
                  <Wallet size={18} />
                </span>
                Kayıtlı harcama
              </h2>
              <div className="spending">
                {d.spending.length ? (
                  d.spending.map((s) => (
                    <a
                      className="stat-spending-link"
                      key={s.currency}
                      href={collectionHref("spending", s.currency)}
                    >
                      <strong>{money(s.amount, s.currency)}</strong>
                      <p>{s.priced_count} fiziksel kopyanın alış fiyatı</p>
                    </a>
                  ))
                ) : (
                  <p>Henüz alış fiyatı girilmedi.</p>
                )}
              </div>
              <p className="muted">
                <a href={collectionHref("unpriced")}>
                  {d.totals.unpriced} kopyanın fiyatı bilinmiyor
                </a>
                ; sıfır kabul edilmedi. Para birimleri birleştirilmez. Piyasa
                değeri hesaplanmaz.
              </p>
            </section>
            <div className="chart-grid">
              {[
                ["brand", "Marka dağılımı", Factory],
                ["year", "Çıkış yılı dağılımı", CalendarDays],
                ["series", "Seri dağılımı", ListOrdered],
                ["packaging", "Ambalaj dağılımı", Package],
                ["monthly", "Aylık edinimler", CalendarRange],
                ["yearly", "Yıllık edinimler", CalendarClock],
              ].map(([key, title, Icon]) => (
                <details
                  className="panel stat-panel stat-disclosure"
                  key={key}
                  open={wide}
                >
                  <summary className="panel-title">
                    <span className="panel-icon" aria-hidden="true">
                      <Icon size={18} />
                    </span>
                    {title}
                  </summary>
                  <Bars data={d.charts[key]} kind={key} />
                  {["monthly", "yearly"].includes(key) && (
                    <p className="muted">
                      Satın alma tarihi; bilinmiyorsa eklenme tarihi.{" "}
                      <a href={collectionHref("dateFallback")}>
                        {d.totals.acquisition_date_fallback ?? 0} kopyada
                        eklenme tarihi kullanıldı.
                      </a>
                    </p>
                  )}
                </details>
              ))}
            </div>

            <details id="stats-series" className="panel stat-disclosure">
              <summary>Seri tamamlama ({d.series.length})</summary>
              <div className="series-grid">
                {d.series.map((s, i) => (
                  <article className="series-card" key={i}>
                    <h3>
                      <a
                        href={collectionHref("seriesScope", s.name, {
                          scopeYear: s.year,
                          scopeSegment: s.segment,
                        })}
                      >
                        {s.name}
                      </a>
                    </h3>
                    <p>{details(s.year, s.segment) || "Kategori bilinmiyor"}</p>
                    <a
                      className="series-progress-link"
                      href={collectionHref("seriesScope", s.name, {
                        scopeYear: s.year,
                        scopeSegment: s.segment,
                      })}
                      aria-label={s.name + " serisindeki araçlarım"}
                    >
                      <strong>{s.owned} çeşit koleksiyonunda</strong>
                      {s.completeness_verified ? (
                        <>
                          <progress value={s.owned} max={s.total} />
                          <p>
                            %{Math.round((s.owned / s.total) * 100)} · {s.owned}
                            /{s.total}
                          </p>
                        </>
                      ) : (
                        <p>
                          Kapsam doğrulanmadı. Kesin tamamlanma yüzdesi
                          gösterilmez.
                        </p>
                      )}
                    </a>
                    <div className="actions">
                      <a
                        className="button"
                        href={collectionHref("seriesScope", s.name, {
                          scopeYear: s.year,
                          scopeSegment: s.segment,
                        })}
                      >
                        Sahip Olduklarım
                      </a>
                      <a
                        className="button"
                        href={
                          "#catalog?" +
                          new URLSearchParams({
                            series: s.name,
                            ...(s.year != null ? { year: s.year } : {}),
                            ...(s.segment ? { type: s.segment } : {}),
                            owned: "no",
                          })
                        }
                      >
                        Eksik Araçlar
                      </a>
                    </div>
                  </article>
                ))}
              </div>
              {!d.series.length && (
                <p className="soft-empty">
                  Koleksiyonuna araç ekledikçe seri takibi burada görünür.
                </p>
              )}
            </details>
          </>
        )}
      </Resource>
    </>
  );
}
function Bars({ data, kind }) {
  const max = Math.max(1, ...data.map((x) => x.count));
  return (
    <div className="bar-chart">
      {data.length ? (
        data.map((x, i) => (
          <a
            className="bar-row"
            key={i}
            href={collectionHref(kind, x.label)}
            aria-label={`${chartValue(kind === "packaging" ? packagingLabels[x.label] || x.label : x.label)}: ${x.count} araç`}
          >
            <span
              title={chartValue(
                kind === "packaging"
                  ? packagingLabels[x.label] || x.label
                  : x.label,
              )}
            >
              {kind === "packaging"
                ? packagingLabels[x.label] || chartValue(x.label)
                : chartValue(x.label)}
            </span>
            <div>
              <i style={{ width: (100 * x.count) / max + "%" }} />
            </div>
            <strong>{x.count}</strong>
          </a>
        ))
      ) : (
        <p>Henüz veri yok.</p>
      )}
    </div>
  );
}
