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
        (done ? "Vitrin araçlarını seç" : "Koleksiyonumdan listeye ekle")
      }
      close={close}
      wide
    >
      <p>
        {hint ||
          (done
            ? "Vitrine en fazla 6 araç seçebilirsin."
            : "Araçlar koleksiyonunda kalır. Listede bulunanlar tekrar eklenmez.")}
      </p>
      <label>
        Koleksiyonumda ara
        <input
          autoFocus
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Model, marka veya ürün kodu"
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
                      <strong>{item.catalog.title || "Katalog aracı"}</strong>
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
                <h3>{term ? "Aracın bulunamadı" : "Koleksiyonun henüz boş"}</h3>
                <p>
                  {term
                    ? "Farklı bir isim veya ürün koduyla ara."
                    : "Önce koleksiyonuna araç ekleyebilirsin."}
                </p>
                {!term && (
                  <a className="button" href="#catalog" onClick={close}>
                    Kataloğu keşfet
                  </a>
                )}
              </div>
            )}
            {d.total > 24 && (
              <div className="actions">
                <button
                  disabled={page === 1 || busy}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Önceki
                </button>
                <span>Sayfa {page}</span>
                <button
                  disabled={page * 24 >= d.total || busy}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Sonraki
                </button>
              </div>
            )}
          </>
        )}
      </Resource>
      <div className="actions collection-picker-footer">
        <span aria-live="polite">{selected.size} araç seçildi</span>
        <button
          disabled={!selected.size || busy}
          onClick={() => setSelected(new Set())}
        >
          Seçimi temizle
        </button>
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
                "Seçtiğin araçlar listene eklendi.",
              )
            )
              close();
          }}
        >
          Seçilenleri Ekle
        </button>
      </div>
    </Modal>
  );
}
