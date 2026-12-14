import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Ghost, Modal } from "../components";
import { request, defaultInstance, readImage } from "../lib";
import { InstanceForm } from "./Collection";
export default function Detail({ id }) {
  const { revision, chooseList, wish, act, busy, notify } = useApp(),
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
              <div className="detail-visual">
                {item.photo_id ? (
                  <img src={"/api/v1/photos/" + item.photo_id} alt={c.title} />
                ) : (
                  <>
                    <Ghost />
                    <p>Onaylı katalog fotoğrafı bulunmuyor.</p>
                  </>
                )}
                {c.rarity && <span className="rarity gold">{c.rarity}</span>}
              </div>
              <section className="detail-info">
                <p className="eyebrow">
                  {c.oem || "MARKA BİLİNMİYOR"} ·{" "}
                  {c.release_year ?? "YIL BİLİNMİYOR"}
                </p>
                <h1>{c.title}</h1>
                <p>{c.series_name || "Seri belirtilmemiş"}</p>
                {item.owned && (
                  <div className="success-note">
                    ✓ Bu varyant koleksiyonunda.
                  </div>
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
                          ? "Kaynakta alan yok"
                          : c[k] === null
                            ? "Bilinmiyor"
                            : c[k] === ""
                              ? "Kaynakta boş"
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
                  <button onClick={() => wish(item)}>
                    + Almak İstediklerim
                  </button>
                </div>
                <small className="muted">Kalıcı varyant kimliği: {id}</small>
                <p className="source-note">
                  Kaynak: {item.source_repository} · {item.source_path} ·{" "}
                  {item.source_id}. Gemini tahmini değildir; kaynak verisidir,
                  üretici doğrulaması yapılmamıştır.
                </p>
                {!item.contribution_reserved && (
                  <button onClick={() => setContribute(true)}>
                    Kendi Fotoğrafımla Kataloğa Katkıda Bulun
                  </button>
                )}
                {item.photo_id && (
                  <button onClick={() => setReport(true)}>
                    Fotoğrafı Şikâyet Et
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
              <Contribution variantId={id} close={() => setContribute(false)} />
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
function Contribution({ variantId, close }) {
  const { act, busy, notify } = useApp();
  const [image, setImage] = useState(null);
  return (
    <Modal title="Katalog Fotoğrafı Katkısı" close={close}>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!image) return notify("Fotoğraf seçin.");
          const result = await act(() =>
            request("/photo-contributions", {
              variantId,
              image,
              consent: true,
              aiConsent: true,
            }),
          );
          if (result) {
            notify(
              result.status === "Approved"
                ? "Fotoğraf katalogda yayımlandı."
                : `Fotoğraf yayımlanmadı. Sonuç: ${result.status}${result.isMock ? " · Mock analiz" : ""}`,
            );
            close();
          }
        }}
      >
        <p>
          Yalnızca kendi çektiğin ve paylaşma hakkına sahip olduğun fotoğrafı
          gönder. İnsan, yansıma ve kişisel bilgi içermeyen sade bir arka plan
          kullan.
        </p>
        <label>
          Fotoğraf
          <input
            required
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              try {
                setImage(await readImage(e.target.files[0]));
              } catch (err) {
                notify(err.message);
              }
            }}
          />
        </label>
        <label className="checkbox">
          <input required type="checkbox" />
          Fotoğrafın bana ait olduğunu ve genel katalogda yayımlanmasına izin
          verdiğimi onaylıyorum. İznimi Profil'den geri çekebilirim.
        </label>
        <label className="checkbox">
          <input required type="checkbox" />
          Fotoğrafın moderasyon ve varyant kontrolü için Google Gemini'ye
          gönderilmesine izin veriyorum.
        </label>
        <button className="primary" disabled={busy}>
          {busy ? "Kontrol ediliyor…" : "Katkıyı Gönder"}
        </button>
      </form>
    </Modal>
  );
}
