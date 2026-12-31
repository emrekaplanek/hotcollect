import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
export default function AdminCatalog() {
  useHCTranslation(["common","admincatalog"]);

  const { act, busy, revision, notify } = useApp();
  const [form, setForm] = useState(null);
  const models = useResource("/admin/catalog/models", revision);
  return (
    <section className="panel">
      <h2>{_t("m_e69e7aec")}</h2>
      <p>{_t("m_368799e4")}</p>
      <div className="actions">
        <button onClick={() => setForm("model")}>{_t("m_3dc7f641")}</button>
        <button onClick={() => setForm("variant")}>{_t("m_f93f11da")}</button>
      </div>
      {form && (
        <Modal
          title={
            form === "model"
              ? _t("m_0a0d8c7f")
              : _t("m_e7fdf52b")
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
                    _t("m_d26fe548"),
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
                  _t("m_49d3ff2f"),
                );
                if (result) {
                  setForm(null);
                  notify("Çeşit oluşturuldu: " + result.id);
                }
              }
            }}
          >
            <label>{_t("m_0b44be04")}<input
                name="url"
                type="url"
                required
                placeholder={_t("m_253ff65d")}
              />
            </label>
            <label>{_t("m_570f483e")}<input name="title" required maxLength={160} />
            </label>
            {form === "model" ? (
              <>
                <label>{_t("m_99709e73")}<input name="brand" maxLength={100} />
                </label>
                <label>{_t("m_91c40bfa")}<input name="type" maxLength={100} />
                </label>
              </>
            ) : (
              <>
                <label>{_t("m_9be90ffe")}<select name="modelId" required>
                    <option value="">{_t("m_491c52f6")}</option>
                    {models.data?.map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.brand} · {m.model_name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>{_t("m_70062e6d")}<input
                    name="sourceId"
                    required
                    maxLength={160}
                    placeholder={_t("m_9c8aa98d")}
                  />
                </label>
                <div className="form-grid">
                  {[
                    ["sku", _t("m_069b0bf2")],
                    ["oem", _t("m_99709e73")],
                    ["release_year", _t("m_9bb56d53")],
                    ["series_name", _t("m_fdac3b34")],
                    ["segment", _t("m_81ea5329")],
                    ["body_color", _t("m_702c7783")],
                    ["wheel_types", "Jant"],
                    ["scale", _t("m_22088854")],
                    ["mainline_index", _t("m_5f82c46c")],
                    ["series_index", _t("m_5a977b7e")],
                    ["rarity", _t("m_81080691")],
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
                <label>{_t("m_369467fb")}<textarea name="evidence" required maxLength={4000} />
                </label>
                <label className="checkbox">
                  <input required type="checkbox" />{_t("m_a00cde4c")}</label>
              </>
            )}
            <button className="primary" disabled={busy}>{_t("m_493be83d")}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
