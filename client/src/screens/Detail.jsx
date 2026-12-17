import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import VehicleGallery from "./VehicleGallery";
import { Modal } from "../components";
import { request, defaultInstance } from "../lib";
import { InstanceForm } from "./Collection";
import PhotoContribution from "./PhotoContribution";
export default function Detail({ id }) {
  const { revision, chooseList, act, busy } = useApp(),
    state = useResource("/catalog/" + id, revision);
  const [add, setAdd] = useState(false),
    [contribute, setContribute] = useState(false),
    [report, setReport] = useState(false);
  return (
    <Resource state={state}>
      {(item) => {
        const c = item.catalog;
        return (
          <>
            <a href="#catalog" className="back-link">
              ← Kataloğa dön
            </a>
            <div className="detail-layout">
              <VehicleGallery
                key={item.variant_id}
                item={item}
                onReport={() => setReport(true)}
              />
              <section className="detail-info">
                <p className="eyebrow">
                  {c.oem || "MARKA BİLİNMİYOR"} ·{" "}
                  {c.release_year ?? "YIL BİLİNMİYOR"}
                </p>
                <h1>{c.title}</h1>
                <p>{c.series_name || "Seri belirtilmemiş"}</p>
                {item.owned && (
                  <div className="success-note">✓ Bu çeşit koleksiyonunda.</div>
                )}
                <dl className="specs">
                  {[
                    ["Ürün kodu", "sku"],
                    ["Çıkış yılı", "release_year"],
                    ["Marka", "oem"],
                    ["Araç kategorisi", "segment"],
                    ["Ürün grubu", "assortment"],
                    ["Seri", "series_name"],
                    ["Renk", "body_color"],
                    ["Jant", "wheel_types"],
                    ["Ölçek", "scale"],
                    ["Mainline numarası", "mainline_index"],
                    ["Seri numarası", "series_index"],
                    ["Taban malzemesi", "base_material"],
                    ["Taban rengi", "base_color"],
                    ["İç renk", "interior_colors"],
                    ["Üretim ülkesi", "country_of_origin"],
                    ["Kalıp kodu", "casting_number"],
                    ["Nadirlik", "rarity"],
                  ].map(([label, k]) => (
                    <div key={k}>
                      <dt>{label}</dt>
                      <dd>
                        {!Object.hasOwn(c, k)
                          ? "Alan yok"
                          : c[k] === null
                            ? "Bilinmiyor"
                            : c[k] === ""
                              ? "Boş"
                              : c[k]}
                      </dd>
                    </div>
                  ))}
                </dl>
                <div className="actions">
                  <button className="primary" onClick={() => setAdd(true)}>
                    {item.owned
                      ? "Yeni Fiziksel Kopya Ekle"
                      : "Koleksiyonuma Ekle"}
                  </button>
                  <button onClick={() => chooseList(item)}>Listeme Ekle</button>
                </div>

                {item.contribution_reserved ? (
                  <p className="muted">
                    Bu araç için admin onayı bekleyen bir fotoğraf katkısı var.
                  </p>
                ) : (
                  <button onClick={() => setContribute(true)}>
                    Kendi Fotoğrafımla Kataloğa Katkıda Bulun
                  </button>
                )}
              </section>
            </div>
            {add && (
              <Modal
                title={
                  item.owned ? "Yeni Fiziksel Kopya" : "Koleksiyonuma Ekle"
                }
                close={() => setAdd(false)}
              >
                <InstanceForm
                  initial={defaultInstance}
                  submit={async (instance) => {
                    if (
                      await act(
                        () =>
                          request("/collection", {
                            variantId: id,
                            instance,
                            addCopy: item.owned,
                          }),
                        "Aracın garajına eklendi.",
                      )
                    )
                      setAdd(false);
                  }}
                  busy={busy}
                />
              </Modal>
            )}
            {contribute && (
              <PhotoContribution
                catalog={c}
                variantId={id}
                close={() => setContribute(false)}
              />
            )}
            {report && (
              <Modal
                title="Fotoğrafı Şikâyet Et"
                close={() => setReport(false)}
              >
                <form
                  className="form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    if (
                      await act(
                        () =>
                          request(`/photos/${item.photo_id}/reports`, {
                            reason: f.get("reason"),
                            notes: f.get("notes"),
                          }),
                        "Şikâyetin kaydedildi.",
                      )
                    )
                      setReport(false);
                  }}
                >
                  <label>
                    Neden
                    <select name="reason">
                      {[
                        ["Inappropriate", "Uygunsuz içerik"],
                        ["PersonalData", "Kişisel veri"],
                        ["WrongVehicle", "Yanlış araç"],
                        ["LowQuality", "Düşük kalite"],
                        ["Copyright", "Telif hakkı"],
                        ["Other", "Diğer"],
                      ].map(([v, t]) => (
                        <option value={v} key={v}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Açıklama
                    <textarea name="notes" maxLength={1000} />
                  </label>
                  <button className="primary" disabled={busy}>
                    Şikâyeti Gönder
                  </button>
                </form>
              </Modal>
            )}
          </>
        );
      }}
    </Resource>
  );
}
