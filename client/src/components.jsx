import React, { useEffect, useRef } from "react";
import { Car, Plus, Check, X, Camera } from "lucide-react";

export function Ghost({ carded = false, angle = "Front", className = "" }) {
  return (
    <svg
      className={"ghost " + className}
      viewBox="0 0 400 250"
      fill="none"
      role="img"
      aria-label={
        carded
          ? "Düz zemindeki kartoneti yukarıdan ve paralel çekin"
          : `${angle}: sağ ön çapraz 45 derece araç hizalama rehberi`
      }
    >
      <defs>
        <pattern id="grid" width="25" height="25" patternUnits="userSpaceOnUse">
          <path d="M25 0H0V25" stroke="currentColor" opacity=".12" />
        </pattern>
      </defs>
      <rect width="400" height="250" fill="url(#grid)" />
      {carded ? (
        <g stroke="currentColor" strokeWidth="2">
          <rect
            x="128"
            y="32"
            width="145"
            height="192"
            rx="8"
            fill="currentColor"
            fillOpacity=".05"
          />
          <path d="M170 32V22H230V32M145 61H255M145 74H232M145 86H200" />
          <rect x="142" y="111" width="116" height="90" rx="14" />
          <path d="M153 166L164 152H232L245 166V179H153Z" />
          <circle cx="174" cy="180" r="8" />
          <circle cx="224" cy="180" r="8" />
          <path d="M285 27L320 10L340 37L305 54Z" stroke="#F97316" />
          <path
            d="M305 53L254 98M320 54L275 149"
            strokeDasharray="5 6"
            stroke="#F97316"
          />
        </g>
      ) : (
        <g
          transform={
            angle === "Base" || angle === "BaseText"
              ? "rotate(180 200 125)"
              : ""
          }
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <path
            d="M47 154L92 118L155 98L194 64L278 82L316 122L354 149L346 184L267 208L69 180Z"
            fill="currentColor"
            fillOpacity=".05"
          />
          <path d="M92 118L239 144L316 122M155 98L239 113L278 82M194 64L239 113L239 144M47 154L239 188L354 149M239 144V188L267 208M92 118L69 180M316 122L346 184M155 98L160 172M278 82L291 166" />
          <path d="M190 74L162 99L226 110L215 79Z" />
          <ellipse
            cx="106"
            cy="180"
            rx="19"
            ry="24"
            transform="rotate(-15 106 180)"
            fill="var(--surface)"
          />
          <ellipse
            cx="288"
            cy="181"
            rx="19"
            ry="24"
            transform="rotate(-15 288 181)"
            fill="var(--surface)"
          />
          <ellipse cx="106" cy="180" rx="10" ry="14" />
          <ellipse cx="288" cy="181" rx="10" ry="14" />
          <path
            d="M239 158L265 151M319 145L339 149"
            stroke="#F97316"
            strokeWidth="4"
          />
          <path
            d="M30 215L364 106M223 235L373 181"
            stroke="#F97316"
            strokeDasharray="6 6"
            opacity=".6"
          />
        </g>
      )}
      <path
        d="M20 55V20H55M345 20H380V55M20 195V230H55M345 230H380V195"
        stroke="#F97316"
        strokeWidth="3"
      />
    </svg>
  );
}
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
  title = "Garajında yeni hikâyelere yer var.",
  text = "İlk aracını tara veya katalogdan bir varyant seç.",
  action,
}) {
  return (
    <div className="empty">
      <Ghost />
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
export function VehicleCard({ item, open, wishlist, extra }) {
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
          {item.photo_id ? (
            <img
              src={"/api/v1/photos/" + item.photo_id}
              alt={c.title || "Araç fotoğrafı"}
              loading="lazy"
            />
          ) : (
            <>
              <Ghost />
              <span className="placeholder-label">Katalog fotoğrafı yok</span>
            </>
          )}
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
        {wishlist && (
          <button
            className="icon-button"
            onClick={() => wishlist(item)}
            aria-label={`${c.title} istek listesine ekle`}
          >
            <Plus size={18} />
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
