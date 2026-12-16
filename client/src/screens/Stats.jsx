import React from "react";
import { useApp, useResource, Resource } from "../App";
import { money } from "../lib";
import {
  Car,
  Layers,
  Tags,
  Flame,
  Trophy,
  Package,
  PackageOpen,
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
                  "#stats-series",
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
                <a
                  className="kpi"
                  key={k}
                  href={href}
                  onClick={(e) => {
                    if (!href.startsWith("#stats-")) return;
                    e.preventDefault();
                    document
                      .getElementById(href.slice(1))
                      ?.scrollIntoView({ behavior: "smooth" });
                  }}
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
                  <small>
                    {k === "completed_series"
                      ? "Serileri gör ↓"
                      : "Araçları gör ↗"}
                  </small>
                </a>
              ))}
            </div>
            <section className="panel">
              <h2>Kayıtlı harcama</h2>
              <div className="spending">
                {d.spending.length ? (
                  d.spending.map((s) => (
                    <div key={s.currency}>
                      <strong>{money(s.amount, s.currency)}</strong>
                      <p>{s.priced_count} fiziksel kopyanın alış fiyatı</p>
                    </div>
                  ))
                ) : (
                  <p>Henüz alış fiyatı girilmedi.</p>
                )}
              </div>
              <p className="muted">
                {d.totals.unpriced} kopyanın fiyatı bilinmiyor; sıfır kabul
                edilmedi. Para birimleri birleştirilmez. Piyasa değeri
                hesaplanmaz.
              </p>
            </section>
            <div className="chart-grid">
              {[
                ["brand", "Marka dağılımı"],
                ["year", "Çıkış yılı dağılımı"],
                ["series", "Seri dağılımı"],
                ["packaging", "Ambalaj dağılımı"],
                ["monthly", "Aylık edinimler"],
                ["yearly", "Yıllık edinimler"],
              ].map(([key, title]) => (
                <section className="panel" key={key}>
                  <h2>{title}</h2>
                  <Bars data={d.charts[key]} />
                </section>
              ))}
            </div>

            <section id="stats-series">
              <h2>Seri tamamlama</h2>
              <div className="series-grid">
                {d.series.map((s, i) => (
                  <article className="series-card" key={i}>
                    <h3>{s.name}</h3>
                    <p>
                      {s.year} · {s.segment}
                    </p>
                    <strong>{s.owned} çeşit koleksiyonunda</strong>
                    {s.completeness_verified ? (
                      <>
                        <progress value={s.owned} max={s.total} />
                        <p>
                          {Math.round((s.owned / s.total) * 100)}% · {s.owned}/
                          {s.total}
                        </p>
                      </>
                    ) : (
                      <p>
                        Kapsam doğrulanmadı. Kesin tamamlanma yüzdesi
                        gösterilmez.
                      </p>
                    )}
                    <div className="actions">
                      <a
                        className="button"
                        href={
                          "#catalog?" +
                          new URLSearchParams({
                            series: s.name,
                            year: s.year,
                            type: s.segment,
                            owned: "yes",
                          })
                        }
                      >
                        Sahip Olduklarım
                      </a>
                      <a
                        className="button"
                        href={
                          "#catalog?" +
                          new URLSearchParams({
                            series: s.name,
                            year: s.year,
                            type: s.segment,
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
            </section>
          </>
        )}
      </Resource>
    </>
  );
}
function Bars({ data }) {
  const max = Math.max(1, ...data.map((x) => x.count));
  return (
    <div className="bar-chart">
      {data.length ? (
        data.map((x, i) => (
          <div className="bar-row" key={i}>
            <span title={x.label || "Bilinmiyor"}>
              {{
                Carded: "Kartonetli",
                Loose: "Kartonetsiz",
                Unknown: "Bilinmiyor",
              }[x.label] ||
                x.label ||
                "Bilinmiyor"}
            </span>
            <div>
              <i style={{ width: (100 * x.count) / max + "%" }} />
            </div>
            <strong>{x.count}</strong>
          </div>
        ))
      ) : (
        <p>Henüz veri yok.</p>
      )}
    </div>
  );
}
