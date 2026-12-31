import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useState } from "react";
import { Resource, useApp, useResource } from "../App";
import { Modal } from "../components";
import VehicleImage from "../VehicleImage";
import { request } from "../lib";
export default function CollectionListPicker({
  listId,
  close,
  done,
  initialSelected = [],
  maxSelection = 200,
  title,
  hint,
}) {
  useHCTranslation(["common","collectionlistpicker"]);

  const { revision, act, busy } = useApp();
  const [q, setQ] = useState(""),
    [term, setTerm] = useState(""),
    [page, setPage] = useState(1),
    [selected, setSelected] = useState(new Set(initialSelected));
  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);
  const state = useResource(
    "/collection?" + new URLSearchParams({ q: term, page, pageSize: 24 }),
    revision,
  );
  const toggle = (id) =>
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  return (
    <Modal
      title={
        title ||
        (done ? _t("m_66bc12f2") : _t("m_b1db105e"))
      }
      close={close}
      wide
    >
      <p>
        {hint ||
          (done
            ? _t("m_31babb72")
            : _t("m_580b9ee8"))}
      </p>
      <label>{_t("m_3d6f395a")}<input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={_t("m_71026688")}
        />
      </label>
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.length ? (
              <div className="collection-picker-grid">
                {d.items.map((item) => (
                  <label
                    className={
                      "collection-picker-item" +
                      (selected.has(item.variant_id) ? " selected" : "")
                    }
                    key={item.variant_id}
                  >
                    <input
                      type="checkbox"
                      checked={selected.has(item.variant_id)}
                      onChange={() => toggle(item.variant_id)}
                      disabled={
                        busy ||
                        (!selected.has(item.variant_id) &&
                          selected.size >= maxSelection)
                      }
                    />
                    <VehicleImage item={item} />
                    <span>
                      <strong>{item.catalog.title || _t("m_34fe914a")}</strong>
                      <small>
                        {[
                          item.catalog.release_year,
                          item.catalog.series_name,
                          item.catalog.body_color,
                          item.catalog.wheel_types,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <div className="panel">
                <h3>{term ? _t("m_2cf6d7b1") : _t("m_be9ec98f")}</h3>
                <p>
                  {term
                    ? _t("m_c4571729")
                    : _t("m_972c21dd")}
                </p>
                {!term && (
                  <a className="button" href="#catalog" onClick={close}>{_t("m_739da4a1")}</a>
                )}
              </div>
            )}
            {d.total > 24 && (
              <div className="actions">
                <button
                  disabled={page === 1 || busy}
                  onClick={() => setPage((p) => p - 1)}
                >{_t("m_2037d289")}</button>
                <span>{_t("m_af10ec03", {p0: page})}</span>
                <button
                  disabled={page * 24 >= d.total || busy}
                  onClick={() => setPage((p) => p + 1)}
                >{_t("m_c2bc7132")}</button>
              </div>
            )}
          </>
        )}
      </Resource>
      <div className="actions collection-picker-footer">
        <span aria-live="polite">{_t("m_88af8c97", {p0: selected.size})}</span>
        <button
          disabled={!selected.size || busy}
          onClick={() => setSelected(new Set())}
        >{_t("m_fba63539")}</button>
        <button
          className="primary"
          disabled={(!selected.size && !done) || busy}
          onClick={async () => {
            if (done) {
              const result = await done([...selected]);
              if (result !== false) close();
              return;
            }
            if (
              await act(
                () =>
                  request(`/lists/${listId}/items/bulk`, {
                    variantIds: [...selected],
                  }),
                _t("m_13d27b25"),
              )
            )
              close();
          }}
        >{_t("m_1b281491")}</button>
      </div>
    </Modal>
  );
}
