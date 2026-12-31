import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { t } from "../locale.js";
import { refreshContentTranslations, useLocale } from "../i18n";
import AdminBack from "./AdminBack";
export default function AdminLocalization() {
  useLocale();
  const kinds = [
    ["color", t("localization.color")],
    ["vehicle-type", t("localization.vehicle-type")],
    ["notification", t("localization.notification")],
  ];
  const { act, revision } = useApp();
  const [page, setPage] = useState(1),
    [missing, setMissing] = useState(false),
    [edit, setEdit] = useState(null);
  const state = useResource(
    "/admin/localization?page=" + page + "&missing=" + missing,
    revision,
  );
  const start = (row, culture) =>
    setEdit({
      kind: row?.kind || "color",
      key: row?.key || "",
      culture,
      title: row?.translations?.[culture]?.title || "",
      description: row?.translations?.[culture]?.description || "",
      version: row?.translations?.[culture]?.version || 0,
    });
  return (
    <>
      <AdminBack />
      <header className="section-head">
        <h1>{t("localization.title")}</h1>
      </header>
      <p>{t("localization.intro")}</p>
      <p>
        {t("localization.static")}{" "}
        <a href="#admin-seo">{t("localization.seo")}</a>
      </p>
      <div className="actions">
        <button className="primary" onClick={() => start(null, "en-US")}>
          {t("localization.new")}
        </button>
        <label>
          <input
            type="checkbox"
            checked={missing}
            onChange={(e) => {
              setMissing(e.target.checked);
              setPage(1);
            }}
          />
          {t("localization.onlyMissing")}
        </label>
      </div>
      <Resource state={state}>
        {(d) => (
          <>
            <div className="card-grid">
              {d.items.map((row) => (
                <section className="panel" key={row.kind + row.key}>
                  <h2>{row.key}</h2>
                  <small>
                    {row.kind} ·{" "}
                    {t(
                      Object.values(row.translations).filter((v) => v.title)
                        .length === 2
                        ? "localization.complete"
                        : "localization.missing",
                    )}
                  </small>
                  <div className="actions">
                    {["tr-TR", "en-US"].map((c) => (
                      <button key={c} onClick={() => start(row, c)}>
                        {c === "tr-TR" ? "Türkçe" : "English"} ·{" "}
                        {row.translations[c]?.title || "—"}
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
            {!d.items.length && <p>{t("localization.empty")}</p>}
            <div className="actions">
              <button
                aria-label={t("m_2037d289")}
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                ←
              </button>
              <span>{page}</span>
              <button
                aria-label={t("m_c2bc7132")}
                disabled={!d.hasMore}
                onClick={() => setPage((p) => p + 1)}
              >
                →
              </button>
            </div>
          </>
        )}
      </Resource>
      {edit && (
        <section className="panel">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(
                "/admin/localization",
                edit,
                () => {
                  setEdit(null);
                  void refreshContentTranslations().catch(() => {});
                },
                t("localization.saved"),
                "PUT",
              );
            }}
          >
            <h2>{edit.culture === "tr-TR" ? "Türkçe" : "English"}</h2>
            <label>
              {t("localization.kind")}
              <select
                disabled={edit.version > 0}
                value={edit.kind}
                onChange={(e) => setEdit({ ...edit, kind: e.target.value })}
              >
                {kinds.map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t("localization.key")}
              <input
                required
                maxLength={160}
                disabled={edit.version > 0}
                value={edit.key}
                onChange={(e) => setEdit({ ...edit, key: e.target.value })}
              />
            </label>
            <label>
              {t("localization.titleField")}
              <input
                maxLength={300}
                value={edit.title}
                onChange={(e) => setEdit({ ...edit, title: e.target.value })}
              />
            </label>
            <label>
              {t("localization.description")}
              <textarea
                maxLength={2000}
                value={edit.description}
                onChange={(e) =>
                  setEdit({ ...edit, description: e.target.value })
                }
              />
            </label>
            <div className="actions">
              <button className="primary">{t("m_80a231d5")}</button>
              <button type="button" onClick={() => setEdit(null)}>
                {t("m_66e09026")}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
