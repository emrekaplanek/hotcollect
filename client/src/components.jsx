import { t as _t } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
import React, {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import loadingLight from "./assets/loading/loading-light.gif";
import loadingDark from "./assets/loading/loading-dark.gif";
import {
  Car,
  ArrowLeftRight,
  Plus,
  Check,
  X,
  Camera,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import VehicleImage from "./VehicleImage";
import { useApp } from "./App";
import { readStored, writeStored } from "./lib";
import { swatch } from "./bodyColor";

export function Modal({ title, children, close, wide = false }) {
  useHCTranslation(["common"]);

  const ref = useRef();
  // The key listener is added once, so it reads the current close handler from here.
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    const prev = document.activeElement;
    const node = ref.current;
    node.focus();
    const key = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        latest.current();
      }
      if (e.key !== "Tab") return;
      const items = [
        ...node.querySelectorAll(
          'button,a,input,select,textarea,[tabindex="0"]',
        ),
      ].filter((x) => !x.disabled);
      if (!items.length) return;
      if (
        e.shiftKey &&
        (document.activeElement === items[0] || document.activeElement === node)
      ) {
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
          <button className="icon-button" onClick={close} aria-label={_t("m_66e09026")}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function ColorDot({ name }) {
  useHCTranslation(["common"]);

  const background = swatch(name);
  return background ? (
    <i className="color-dot" style={{ background }} aria-hidden="true" />
  ) : null;
}
export function Empty({
  title = _t("m_e2553452"),
  text = _t("m_fd40603c"),
  action,
}) {
  useHCTranslation(["common"]);

  return (
    <div className="empty">
      <Car size={48} />
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
// Every mounted Skeleton counts as one pending load; one shared overlay shows
// the loading animation over a dimmed, blurred page while any load is pending.
let pendingLoads = 0;
const loadListeners = new Set();
function changeLoads(delta) {
  pendingLoads += delta;
  loadListeners.forEach((listener) => listener());
}
function subscribeLoads(listener) {
  loadListeners.add(listener);
  return () => loadListeners.delete(listener);
}
export function LoadingOverlay() {
  useHCTranslation(["common"]);

  const loading = useSyncExternalStore(subscribeLoads, () => pendingLoads > 0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!loading) return setVisible(false);
    // Fast loads finish before the overlay appears, so nothing flashes.
    const timer = setTimeout(() => setVisible(true), 250);
    return () => clearTimeout(timer);
  }, [loading]);
  if (!visible) return null;
  return createPortal(
    <div className="loading-overlay" role="status" aria-live="polite">
      <img className="loading-light" src={loadingLight} alt="" />
      <img className="loading-dark" src={loadingDark} alt="" />
      <span className="sr-only">{_t("m_e937c437")}</span>
    </div>,
    document.body,
  );
}
export function Skeleton() {
  useHCTranslation(["common"]);

  useEffect(() => {
    changeLoads(1);
    return () => changeLoads(-1);
  }, []);
  return (
    <div className="vehicle-grid" aria-label={_t("m_f966496b")} aria-busy="true">
      {Array.from({ length: 6 }, (_, i) => (
        <div className="skeleton" key={i} />
      ))}
    </div>
  );
}
export function VehicleCard({ item, open, collect, pickList, extra, className = "", metadata, compare = true }) {
  useHCTranslation(["common"]);

  const { comparisonIds, toggleComparison } = useApp();
  const c = item.catalog || {};
  const rare = c.rarity;
  return (
    <article className={`vehicle-card ${className}`.trim()}>
      <button
        className="vehicle-open"
        onClick={() => open(item)}
        aria-label={_t("m_e13827ac", {p0: c.title || "Bilinmeyen model"})}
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
            <span
              className="ownership"
              role="img"
              aria-label={_t("m_49d48704")}
              title={_t("m_49d48704")}
            >
              <Check size={18} strokeWidth={3} aria-hidden="true" />
              <span>{_t("m_da08cfed")}{item.quantity ? ` · ${item.quantity} adet` : ""}
              </span>
            </span>
          )}
        </div>
        <div className="vehicle-copy">
          <h3>{c.title || _t("m_b2e05a90")}</h3>
          <p className="vehicle-color">
            <ColorDot name={c.body_color} />
            {c.body_color || _t("m_448613cd")}
          </p>
          <p>
            {[c.release_year, c.series_name].filter(Boolean).join(", ") ||
              _t("m_cc834a5e")}
          </p>
        </div>
      </button>
      {metadata}
      <footer>
        {extra}
        {collect && (
          <button
            className="primary card-collect"
            onClick={() => collect(item)}
            aria-label={_t("m_8db88c6b", {p0: c.title || _t("m_8babf632")})}
          >
            <Car size={17} aria-hidden="true" />
            <span className="label-long">
              {item.owned || item.quantity
                ? _t("m_922e9e16")
                : _t("m_e3300f5d")}
            </span>
            <span className="label-short" aria-hidden="true">{_t("m_9c45e5e6")}</span>
          </button>
        )}
        {compare && <button
          className="icon-button compare-toggle"
          aria-pressed={comparisonIds.includes(item.variant_id)}
          onClick={() => toggleComparison(item.variant_id)}
          aria-label={_t("m_85ac96d8", {p0: c.title || "Araç"})}
          title={
            comparisonIds.includes(item.variant_id)
              ? _t("m_f8658355")
              : _t("m_fdff6b0d")
          }
        >
          <ArrowLeftRight size={18} aria-hidden="true" />
        </button>}
        {pickList && (
          <button
            className="card-list"
            onClick={() => pickList(item)}
            aria-label={_t("m_19f391fd", {p0: c.title || _t("m_8babf632")})}
            title={_t("m_09c689df")}
          >
            <Plus size={19} aria-hidden="true" />
          </button>
        )}
      </footer>
    </article>
  );
}
export const PAGE_SIZES = [30, 50, 80, 100, 200];
const PAGE_SIZE_KEY = "hotcollect-page-size";
export function usePageSize() {
  const [size, setSize] = useState(() => {
    try {
      const v = Number(readStored(PAGE_SIZE_KEY));
      return PAGE_SIZES.includes(v) ? v : PAGE_SIZES[0];
    } catch {
      return PAGE_SIZES[0];
    }
  });
  const change = (v) => {
    setSize(v);
    writeStored(PAGE_SIZE_KEY, String(v));
  };
  return [size, change];
}
/* 1 … 4 5 6 … 21: first, last and two pages either side of the current one. */
export function pageNumbers(page, pages) {
  const set = new Set([1, pages]);
  for (let p = page - 2; p <= page + 2; p++)
    if (p >= 1 && p <= pages) set.add(p);
  const sorted = [...set].sort((a, b) => a - b),
    out = [];
  sorted.forEach((p, i) => {
    const prev = sorted[i - 1];
    if (prev && p - prev === 2) out.push(prev + 1);
    else if (prev && p - prev > 2) out.push("gap-" + p);
    out.push(p);
  });
  return out;
}
export function Pager({ page, total, size = 24, setPage, setSize, anchor }) {
  useHCTranslation(["common"]);

  const pages = Math.max(1, Math.ceil(Number(total || 0) / size));
  // Removing the last item of the last page leaves an empty page; step back to one that exists.
  useEffect(() => {
    if (total && page > pages) setPage(pages);
  }, [total, page, pages]);
  const goTo = (p) => {
    setPage(p);
    // A list lower on the page scrolls to its own heading instead of the page top.
    if (anchor?.current)
      anchor.current.scrollIntoView({ behavior: "smooth", block: "start" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  };
  if (!total || (pages <= 1 && (!setSize || total <= PAGE_SIZES[0])))
    return null;
  return (
    <nav className="pager" aria-label={_t("m_312563fc")}>
      {pages > 1 && (
        <div className="pager-pages">
          <button
            className="pager-step"
            aria-label={_t("m_2037d289")}
            disabled={page <= 1}
            onClick={() => goTo(page - 1)}
          >
            <ChevronLeft size={17} aria-hidden="true" />
            <span className="pager-step-text">{_t("m_2037d289")}</span>
          </button>
          {pageNumbers(page, pages).map((p) =>
            typeof p === "string" ? (
              <span key={p} className="pager-gap" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={p}
                className={"pager-number" + (p === page ? " active" : "")}
                aria-current={p === page ? "page" : undefined}
                aria-label={_t("m_af10ec03", {p0: p})}
                onClick={() => p !== page && goTo(p)}
              >
                {p}
              </button>
            ),
          )}
          <button
            className="pager-step"
            aria-label={_t("m_c2bc7132")}
            disabled={page >= pages}
            onClick={() => goTo(page + 1)}
          >
            <span className="pager-step-text">{_t("m_c2bc7132")}</span>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
      {setSize && (
        <label className="pager-size">{_t("m_3862a7db")}<select
            value={size}
            onChange={(e) => {
              setSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>{_t("count.vehicles", {count: n})}</option>
            ))}
          </select>
        </label>
      )}
    </nav>
  );
}
