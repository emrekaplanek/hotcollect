import React, { useEffect, useRef } from "react";
import { Car, Plus, Check, X, Camera } from "lucide-react";

import VehicleImage from "./VehicleImage";

export function Modal({ title, children, close, wide = false }) {
  const ref = useRef();
  useEffect(() => {
    const prev = document.activeElement;
    const node = ref.current;
    node.focus();
    const key = (e) => {
      if (e.key === "Escape") close();
      if (e.key !== "Tab") return;
      const items = [
        ...node.querySelectorAll(
          'button,a,input,select,textarea,[tabindex="0"]',
        ),
      ].filter((x) => !x.disabled);
      if (!items.length) return;
      if (e.shiftKey && document.activeElement === items[0]) {
        e.preventDefault();
        items.at(-1).focus();
      } else if (!e.shiftKey && document.activeElement === items.at(-1)) {
        e.preventDefault();
        items[0].focus();
      }
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    node.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = overflow;
      node.removeEventListener("keydown", key);
      prev?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        className={"modal-box " + (wide ? "wide" : "")}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <header>
          <h2>{title}</h2>
          <button className="icon-button" onClick={close} aria-label="Kapat">
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function Empty({
  title = "Henüz araç yok.",
  text = "İlk aracını tara veya katalogdan bir çeşit seç.",
  action,
}) {
  return (
    <div className="empty">
      <Car size={48} />
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Skeleton() {
  return (
    <div className="vehicle-grid" aria-label="Yükleniyor" aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  );
}
export function VehicleCard({ item, open, collect, pickList, extra }) {
  const c = item.catalog || {};
  const rare = c.rarity;
  return (
    <article className="vehicle-card">
      <button
        className="vehicle-open"
        onClick={() => open(item)}
        aria-label={`${c.title || "Bilinmeyen model"} detayları`}
      >
        <div className="vehicle-photo">
          <VehicleImage item={item} />
          {rare && (
            <span
              className={
                "rarity " + (rare === "Super Treasure Hunt" ? "gold" : "")
              }
            >
              {rare}
            </span>
          )}
          {(item.owned || item.quantity) && (
            <span className="ownership">
              <Check size={14} />
              <span>
                Koleksiyonunda{item.quantity ? ` · ${item.quantity} adet` : ""}
              </span>
            </span>
          )}
        </div>
        <div className="vehicle-copy">
          <small>
            {c.oem || "Marka belirtilmemiş"} ·{" "}
            {c.release_year ?? "Yıl bilinmiyor"}
          </small>
          <h3>{c.title || "Model belirtilmemiş"}</h3>
          <p>{c.series_name || "Seri belirtilmemiş"}</p>
          <span>
            {c.body_color ?? "Renk bilinmiyor"}
            {c.scale ? ` · ${c.scale}` : ""}
          </span>
        </div>
      </button>
      <footer>
        {extra}
        {collect && (
          <button
            className="primary card-collect"
            onClick={() => collect(item)}
            aria-label={`${c.title || "Araç"} koleksiyonuma ekle`}
          >
            <Car size={17} aria-hidden="true" />
            <span className="label-long">
              {item.owned || item.quantity
                ? "Kopya Ekle"
                : "Koleksiyonuma Ekle"}
            </span>
            <span className="label-short" aria-hidden="true">
              Ekle
            </span>
          </button>
        )}
        {pickList && (
          <button
            className="card-list"
            onClick={() => pickList(item)}
            aria-label={`${c.title || "Araç"} listelerime ekle`}
            title="Listelerime ekle"
          >
            <Plus size={19} aria-hidden="true" />
          </button>
        )}
      </footer>
    </article>
  );
}
export function Pager({ page, total, size = 24, setPage }) {
  return (
    total > size && (
      <nav className="pager" aria-label="Sayfalama">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Önceki
        </button>
        <span>
          {page} / {Math.ceil(total / size)}
        </span>
        <button
          disabled={page * size >= total}
          onClick={() => setPage(page + 1)}
        >
          Sonraki
        </button>
      </nav>
    )
  );
}
