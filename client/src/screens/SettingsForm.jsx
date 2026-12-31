import React, { useEffect, useRef, useState } from "react";
import { useApp } from "../App";
import { Modal } from "../components";
import { request } from "../lib";

// Reads and writes "iyzico.apiKey" style names in a nested settings object.
const read = (o, path) => path.split(".").reduce((v, k) => v?.[k], o);
const write = (o, path, value) => {
  const [head, ...rest] = path.split(".");
  return {
    ...o,
    [head]: rest.length ? write(o[head] || {}, rest.join("."), value) : value,
  };
};

export function Switch({ label, note, ...props }) {
  return (
    <label className="switch">
      <input type="checkbox" role="switch" {...props} />
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
    </label>
  );
}

export function Confirm({ title, lines, action, busy, close, confirm }) {
  return (
    <Modal title={title} close={close}>
      <div className="stack">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <div className="actions">
          <button className="primary" disabled={busy} onClick={confirm}>
            {action}
          </button>
          <button onClick={close}>Vazgeç</button>
        </div>
      </div>
    </Modal>
  );
}

// One settings record: every save carries the version it was read with, so two admins
// cannot silently overwrite each other.
// `risks(next, stored)` lists what deserves a second look; saving then asks first.
export default function SettingsForm({ path, stored, children, risks, saved }) {
  const { act, busy } = useApp();
  const [value, setValue] = useState(stored.value);
  const [asking, setAsking] = useState(null);
  const dirty = JSON.stringify(value) !== JSON.stringify(stored.value);
  const root = useRef(null);
  useEffect(() => {
    if (!dirty) return;
    const text = "Kaydedilmemiş değişikliklerin var. Yine de çıkılsın mı?";
    const unload = (e) => e.preventDefault();
    // Links are the only way out inside the app; the form is asked before the address changes.
    const click = (e) => {
      const link = e.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || root.current?.contains(link))
        return;
      if (!confirm(text)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => {
      removeEventListener("beforeunload", unload);
      document.removeEventListener("click", click, true);
    };
  }, [dirty]);
  const set = (name, next) => setValue((old) => write(old, name, next));
  const field = (name, label, props = {}) => {
    const { note, type = "text", optional, ...rest } = props;
    return (
      <label key={name}>
        {label}
        <input
          type={type}
          autoComplete="off"
          spellCheck={false}
          value={read(value, name) ?? ""}
          onChange={(e) =>
            set(
              name,
              type === "number"
                ? e.target.value !== ""
                  ? Number(e.target.value)
                  : optional
                    ? null
                    : ""
                : e.target.value,
            )
          }
          {...rest}
        />
        {note && <small>{note}</small>}
      </label>
    );
  };
  const toggle = (name, label, note, props) => (
    <Switch
      key={name}
      label={label}
      note={note}
      checked={Boolean(read(value, name))}
      onChange={(e) => set(name, e.target.checked)}
      {...props}
    />
  );
  const choose = (name, label, options) => (
    <label key={name}>
      {label}
      <select
        value={read(value, name) ?? options[0][0]}
        onChange={(e) => set(name, e.target.value)}
      >
        {options.map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
  const save = async () => {
    if (
      await act(
        () => request(path, { value, version: stored.version }, "PUT"),
        "Ayarlar kaydedildi.",
      )
    ) {
      setAsking(null);
      saved?.();
    }
  };
  return (
    <>
      <form
        ref={root}
        className="settings-form"
        onSubmit={(e) => {
          e.preventDefault();
          const lines = risks?.(value, stored.value) || [];
          if (lines.length) setAsking(lines);
          else save();
        }}
      >
        {children({ field, toggle, choose, set, value })}
        <div className="actions settings-actions">
          <button className="primary" disabled={busy || !dirty}>
            Kaydet
          </button>
          <button
            type="button"
            disabled={busy || !dirty}
            onClick={() => setValue(stored.value)}
          >
            Vazgeç
          </button>
          {dirty ? (
            <small role="status">Kaydedilmemiş değişiklik var.</small>
          ) : (
            stored.updatedAt && (
              <small>
                Son değişiklik:{" "}
                {new Date(stored.updatedAt).toLocaleString("tr-TR")}
              </small>
            )
          )}
        </div>
      </form>
      {asking && (
        <Confirm
          title="Bu değişikliği onaylıyor musun?"
          lines={asking}
          action="Onayla ve kaydet"
          busy={busy}
          close={() => setAsking(null)}
          confirm={save}
        />
      )}
    </>
  );
}
