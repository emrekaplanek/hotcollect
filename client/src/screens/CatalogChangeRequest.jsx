import React, { useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
import { EDITABLE_FIELDS, shownValue } from "../catalogFields";
import "../catalogChanges.css";

const known = (v) => v !== null && v !== undefined && v !== "";

// A user suggests fixes to a vehicle's catalog fields; an admin approves them.
export default function CatalogChangeRequest({ variantId, catalog, close }) {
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
    <Modal title="Bilgi Düzeltme Öner" wide close={close}>
      <p className="change-intro">
        <strong>{catalog.title}</strong> için değiştirmek istediğin alanları
        düzelt. Yalnız değiştirdiğin alanlar admin onayına gider.
      </p>
      <form
        className="form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!count) return notify("Mevcut bilgilerden farklı bir değer gir.");
          if (
            await act(
              () =>
                request(`/catalog/${variantId}/change-requests`, {
                  changes: changed,
                  note: note.trim() || null,
                }),
              "Düzeltme önerin admin onayına gönderildi.",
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
                  {label}
                  {unknown && <em>Bilinmiyor</em>}
                </span>
                <input
                  value={values[key]}
                  inputMode={key === "release_year" ? "numeric" : undefined}
                  maxLength={key === "title" ? 160 : 120}
                  placeholder={unknown ? "Biliyorsan yaz" : ""}
                  onChange={(e) =>
                    setValues((old) => ({ ...old, [key]: e.target.value }))
                  }
                />
                {edited && <small>Şu an: {shownValue(catalog[key])}</small>}
              </label>
            );
          })}
        </div>
        <label>
          Açıklama (isteğe bağlı)
          <textarea
            rows={3}
            maxLength={1000}
            value={note}
            placeholder="Örneğin: Kartonetin arkasında 2015 yazıyor."
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="button" onClick={close}>
            Vazgeç
          </button>
          <button className="primary" disabled={busy || !count}>
            {count ? `${count} değişikliği gönder` : "Değişiklik yok"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
