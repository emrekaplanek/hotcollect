import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Heart,
  Check,
  Pause,
  Play,
} from "lucide-react";
import { useApp, useResource } from "../App";
import VehicleImage from "../VehicleImage";
import { ColorDot } from "../components";
const selections = [
  {
    label: "Super Treasure Hunt",
    short: "STH",
    tag: "Özel detayların peşinde",
    tone: "gold",
  },
  {
    label: "Treasure Hunt",
    short: "TH",
    tag: "Küçük detay, büyük keşif",
    tone: "orange",
  },
  {
    label: "Chase",
    short: "CHASE",
    tag: "Seçkinin farklı yüzü",
    tone: "orange",
  },
];
export default function HomeSpotlight() {
  useHCTranslation(["common","homespotlight"]);

  const { revision, open, wish, busy } = useApp();
  const sth = useResource(
    "/catalog?" +
      new URLSearchParams({
        year: 2027,
        rarity: "Super Treasure Hunt",
        pageSize: 8,
      }),
    revision,
  );
  const th = useResource(
    "/catalog?" +
      new URLSearchParams({ year: 2027, rarity: "Treasure Hunt", pageSize: 8 }),
    revision,
  );
  const chase = useResource(
    "/catalog?" +
      new URLSearchParams({ year: 2027, rarity: "Chase", pageSize: 8 }),
    revision,
  );
  const states = [sth, th, chase];
  const slides = useMemo(
    () =>
      states.flatMap((s, index) =>
        (s.data?.items || []).map((item) => ({
          item,
          selection: selections[index],
        })),
      ),
    [sth.data, th.data, chase.data],
  );
  const [index, setIndex] = useState(0);
  const touch = useRef(null);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  // Only keyboard focus inside the carousel holds it; a resting mouse pointer does not,
  // so the slides start turning as soon as the home page opens.
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const m = matchMedia(_t("m_e6bfcf01"));
    const changed = () => setReduced(m.matches);
    m.addEventListener("change", changed);
    return () => m.removeEventListener("change", changed);
  }, []);
  useEffect(() => {
    if (slides.length < 2 || reduced || paused || focused) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [slides.length, reduced, paused, focused]);
  const current = slides[index % Math.max(1, slides.length)];
  useEffect(() => {
    if (index >= slides.length) setIndex(0);
  }, [slides.length]);
  const move = (n) => setIndex((i) => (i + n + slides.length) % slides.length);
  const loading = states.some((s) => s.loading) && !slides.length;
  if (!current)
    return (
      <section
        className="spotlight-empty panel"
        aria-label={_t("m_90814118")}
      >
        <h2>{_t("m_7523594e")}</h2>
        <p role="status">
          {loading
            ? _t("m_11f4dc9b")
            : states.some((s) => s.error)
              ? _t("m_09932a42")
              : _t("m_9094a11d")}
        </p>
        <a className="button" href="#catalog?year=2027">{_t("m_dd3d611b")}<ArrowUpRight size={17} />
        </a>
      </section>
    );
  const { item, selection } = current;
  const c = item.catalog || {};
  return (
    <section
      className={"home-spotlight " + selection.tone}
      aria-roledescription="karusel"
      aria-label={_t("m_90814118")}
      onFocusCapture={(e) => {
        if (e.target.matches?.(":focus-visible")) setFocused(true);
      }}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
      }}
    >
      <div className="spotlight-topline">
        <strong>{_t("m_7d81604d")}</strong>
        <a href="#catalog?year=2027">{_t("m_05f10eee")}</a>
      </div>
      <div
        className="spotlight-main"
        onTouchStart={(e) => {
          touch.current = {
            x: e.changedTouches[0].clientX,
            y: e.changedTouches[0].clientY,
          };
        }}
        onTouchEnd={(e) => {
          if (!touch.current) return;
          const dx = e.changedTouches[0].clientX - touch.current.x,
            dy = e.changedTouches[0].clientY - touch.current.y;
          if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5)
            move(dx < 0 ? 1 : -1);
          touch.current = null;
        }}
      >
        <div
          className="spotlight-copy"
          aria-live={paused ? "polite" : "off"}
          aria-atomic="true"
        >
          <span className="spotlight-rarity">{_ui(selection.label)}</span>
          <p className="spotlight-kicker">{selection.tag}</p>
          <h2>{c.title || _t("m_34fe914a")}</h2>
          <p className="spotlight-details">
            {c.body_color && (
              <span className="vehicle-color">
                <ColorDot name={c.body_color} />
                {c.body_color}
              </span>
            )}
            {[c.series_name, c.wheel_types].filter(Boolean).join(", ")}
          </p>
          {c.sku && (
            <small>
              {c.sku}
              {c.series_index ? " · " + c.series_index : ""}
            </small>
          )}
          <div className="actions">
            <button className="spotlight-primary" onClick={() => open(item)}>{_t("m_e944f2e3")}</button>
            <button
              className="spotlight-wish"
              disabled={busy}
              onClick={() => wish(item)}
            >
              <Heart size={18} />{_t("m_01c8e885")}</button>
          </div>
        </div>
        <button
          className="spotlight-visual"
          onClick={() => open(item)}
          aria-label={_t("m_e13827ac", {p0: c.title || _t("m_8babf632")})}
          key={item.variant_id}
        >
          <VehicleImage item={item} detail />
          {item.owned && (
            <span className="spotlight-owned">
              <Check size={16} strokeWidth={3} />{_t("m_49d48704")}</span>
          )}
        </button>
      </div>
      <footer className="spotlight-footer">
        <div className="spotlight-tabs" aria-label={_t("m_f15ddaf4")}>
          {selections.map((s, i) => {
            const first = slides.findIndex(
              (x) => x.selection.short === s.short,
            );
            return (
              <button
                key={s.short}
                disabled={first < 0}
                aria-pressed={selection.short === s.short}
                onClick={() => first >= 0 && setIndex(first)}
              >
                {s.short}
                <span>
                  {states[i].data?.total ?? states[i].data?.items?.length ?? 0}
                </span>
              </button>
            );
          })}
        </div>
        <div className="spotlight-controls">
          {!reduced && (
            <button
              className="icon-button"
              aria-label={
                paused ? _t("m_a5b98104") : _t("m_58a1a8f5")
              }
              onClick={() => {
                setPaused(!paused);
                if (paused) setFocused(false);
              }}
            >
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
          )}
          <button
            className="icon-button"
            disabled={slides.length < 2}
            aria-label={_t("m_fb266de5")}
            onClick={() => move(-1)}
          >
            <ChevronLeft size={22} />
          </button>
          <span aria-live={paused ? "polite" : "off"}>
            {String(index + 1).padStart(2, "0")} /{" "}
            {String(slides.length).padStart(2, "0")}
          </span>
          <button
            className="icon-button"
            disabled={slides.length < 2}
            aria-label={_t("m_5064d5b8")}
            onClick={() => move(1)}
          >
            <ChevronRight size={22} />
          </button>
        </div>
      </footer>
      <small className="spotlight-note">{_t("m_9ebe2eea")}</small>
    </section>
  );
}
