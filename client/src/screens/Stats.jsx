import React from "react";
import { useApp, useResource, Resource, Kpi } from "../App";
import { money } from "../lib";
export default function Stats() {
  const { revision } = useApp();
  const state = useResource("/statistics", revision);
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">RAKAMLARIN ARKASINDAKİ TUTKU</p>
          <h1>Garajının hikâyesi</h1>
          <p>Gerçek kopyalarından hesaplanan koleksiyon istatistiklerin.</p>
        </div>
      </div>
      <Resource state={state}>
        {(d) => (
          <>
            <div className="kpi-grid stats-kpis">
              {[
                ["physical_count", "Fiziksel araç"],
                ["variant_count", "Benzersiz varyant"],
                ["model_count", "Farklı model etiketi"],
                ["treasure_hunt", "Treasure Hunt"],
                ["super_treasure_hunt", "Super Treasure Hunt"],
                ["completed_series", "Tamamlanan seri"],
                ["carded", "Kartonetli"],
                ["loose", "Kartonetsiz"],
              ].map(([k, label]) => (
                <Kpi key={k} label={label} value={d.totals[k]} />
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
            <p className="source-note">
              {d.dateBasis} Tarihi bilinmediği için eklenme tarihi kullanılan
              kopya: {d.totals.acquisition_date_fallback}.
            </p>
            <section>
              <h2>Seri tamamlama</h2>
              <div className="series-grid">
                {d.series.map((s, i) => (
                  <article className="series-card" key={i}>
                    <h3>{s.name}</h3>
                    <p>
                      {s.year} · {s.segment}
                    </p>
                    <strong>{s.owned} benzersiz varyant sende</strong>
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
