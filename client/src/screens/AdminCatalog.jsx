import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
export default function AdminCatalog() {
  const { act, busy, revision, notify } = useApp();
  const [form, setForm] = useState(null);
  const models = useResource("/admin/catalog/models", revision);
  return (
    <section className="panel">
      <h2>Doğrulanmış Üretici Kaydı</h2>
      <p>
        Yeni araç kaydı yalnız güvenilir üretici belgesiyle oluşturulur. Gemini
        önerileri üretici verisi değildir. Mevcut çeşitleri ürün koduna göre
        birleştirmeyin.
      </p>
      <div className="actions">
        <button onClick={() => setForm("model")}>+ Araç Modeli Oluştur</button>
        <button onClick={() => setForm("variant")}>
          + Kataloğa Yeni Çeşit Ekle
        </button>
      </div>
      {form && (
        <Modal
          title={
            form === "model"
              ? "Üretici Verisinden Model"
              : "Üretici Bilgileriyle Çeşit Ekle"
          }
          close={() => setForm(null)}
        >
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              if (form === "model") {
                if (
                  await act(
                    () =>
                      request("/admin/catalog/models", {
                        brand: f.get("brand") || null,
                        modelName: f.get("title"),
                        vehicleType: f.get("type") || null,
                        sourceUrl: f.get("url"),
                      }),
                    "Model oluşturuldu.",
                  )
                )
                  setForm(null);
              } else {
                const catalog = { title: f.get("title") };
                for (const key of [
                  "sku",
                  "oem",
                  "series_name",
                  "segment",
                  "body_color",
                  "wheel_types",
                  "scale",
                  "mainline_index",
                  "series_index",
                  "rarity",
                ])
                  if (f.get(key) !== "") catalog[key] = f.get(key);
                if (f.get("release_year") !== "")
                  catalog.release_year = Number(f.get("release_year"));
                const result = await act(
                  () =>
                    request("/admin/catalog/variants", {
                      sourceUrl: f.get("url"),
                      sourceRecordId: f.get("sourceId"),
                      evidence: f.get("evidence"),
                      manufacturerVerified: true,
                      modelId: f.get("modelId"),
                      catalog,
                    }),
                  "Katalog çeşidi oluşturuldu.",
                );
                if (result) {
                  setForm(null);
                  notify("Çeşit oluşturuldu: " + result.id);
                }
              }
            }}
          >
            <label>
              Üretici belge bağlantısı
              <input
                name="url"
                type="url"
                required
                placeholder="https://…mattel.com/…"
              />
            </label>
            <label>
              Model adı
              <input name="title" required maxLength={160} />
            </label>
            {form === "model" ? (
              <>
                <label>
                  Marka
                  <input name="brand" maxLength={100} />
                </label>
                <label>
                  Araç tipi
                  <input name="type" maxLength={100} />
                </label>
              </>
            ) : (
              <>
                <label>
                  Araç modeli
                  <select name="modelId" required>
                    <option value="">Doğrulanmış model seç</option>
                    {models.data?.map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.brand} · {m.model_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Üreticinin bu çeşide verdiği benzersiz kimlik
                  <input
                    name="sourceId"
                    required
                    maxLength={160}
                    placeholder="Yalnız SKU değildir"
                  />
                </label>
                <div className="form-grid">
                  {[
                    ["sku", "Ürün kodu"],
                    ["oem", "Marka"],
                    ["release_year", "Çıkış yılı"],
                    ["series_name", "Seri"],
                    ["segment", "Kategori"],
                    ["body_color", "Renk"],
                    ["wheel_types", "Jant"],
                    ["scale", "Ölçek"],
                    ["mainline_index", "Mainline numarası"],
                    ["series_index", "Seri numarası"],
                    ["rarity", "Kaynak nadirlik etiketi"],
                  ].map(([k, t]) => (
                    <label key={k}>
                      {t}
                      <input
                        name={k}
                        type={k === "release_year" ? "number" : "text"}
                        maxLength={500}
                        min={1968}
                        max={2100}
                      />
                    </label>
                  ))}
                </div>
                <label>
                  Doğrulama gerekçesi
                  <textarea name="evidence" required maxLength={4000} />
                </label>
                <label className="checkbox">
                  <input required type="checkbox" />
                  Bu çeşidi güvenilir üretici belgesinden doğruladım; Gemini
                  önerisini kaynak olarak kullanmadım.
                </label>
              </>
            )}
            <button className="primary" disabled={busy}>
              Kaydı Oluştur
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
