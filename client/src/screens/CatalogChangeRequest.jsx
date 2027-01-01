import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
import { EDITABLE_FIELDS, shownValue } from "../catalogFields";
import "../catalogChanges.css";

const known = (v) => v !== null && v !== undefined && v !== "";

// A user suggests fixes to a vehicle's catalog fields; an admin approves them.
export default function CatalogChangeRequest({ variantId, catalog, close }) {
  useHCTranslation(["common","catalogchangerequest"]);

  const { act, busy, notify } = useApp();
  const fields = EDITABLE_FIELDS.filter(
    ([, key]) => key === "title" || Object.hasOwn(catalog, key),
  );
  const [values, setValues] = useState(() =>
    Object.fromEntries(
      fields.map(([, key]) => [
        key,
        known(catalog[key]) ? String(catalog[key]) : "",
      ]),
    ),
  );
  const [note, setNote] = useState("");
  const changed = Object.fromEntries(
    fields
      .map(([, key]) => [key, values[key].trim()])
      .filter(
        ([key, value]) =>
          value && value !== (known(catalog[key]) ? String(catalog[key]) : ""),
      ),
  );
  const count = Object.keys(changed).length;
  return (
    <Modal title={_t("m_481c2ba6")} wide close={close}>
      <p className="change-intro">
        <strong>{catalog.title}</strong>{" "}{_t("m_2187648c")}</p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!count) return notify(_t("m_578aaddd"));
          if (
            await act(
              () =>
                request(`/catalog/${variantId}/change-requests`, {
                  changes: changed,
                  note: note.trim() || null,
                }),
              _t("m_6baaaad6"),
            )
          )
            close();
        }}
      >
        <div className="change-fields">
          {fields.map(([label, key]) => {
            const unknown = !known(catalog[key]);
            const edited = Object.hasOwn(changed, key);
            return (
              <label
                key={key}
                className={
                  "change-field" +
                  (unknown ? " unknown" : "") +
                  (edited ? " edited" : "")
                }
              >
                <span className="change-label">
                  {_ui(label)}
                  {unknown && <em>{_t("m_f70dcee9")}</em>}
                </span>
                <input
                  value={values[key]}
                  inputMode={key === "release_year" ? "numeric" : undefined}
                  maxLength={key === "title" ? 160 : 120}
                  placeholder={unknown ? _t("m_eee0208f") : ""}
                  onChange={(e) =>
                    setValues((old) => ({ ...old, [key]: e.target.value }))
                  }
                />
                {edited && <small>{_t("m_3140692b")}{" "}{shownValue(catalog[key])}</small>}
              </label>
            );
          })}
        </div>
        <label>{_t("m_73b88ea1")}<textarea
            rows={3}
            maxLength={1000}
            value={note}
            placeholder={_t("m_2593e1aa")}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="button" onClick={close}>{_t("m_5ad62e9f")}</button>
          <button className="primary" disabled={busy || !count}>
            {count ? _t("m_162ce312", {p0: count}) : _t("m_56f6ebbc")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
