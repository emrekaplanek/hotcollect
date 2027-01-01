import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { request } from "../lib";
import placeholder from "../assets/vehicle.webp";

export default function VehicleGallery({ item, onReport }) {
  useHCTranslation(["common","vehiclegallery"]);

  const id = item.variant_id;
  // Published by members and administrators; only these can be reported.
  const approved = [item.photo_id, ...(item.gallery || [])]
    .filter(Boolean)
    .map((photo) => ({ id: photo, src: "/api/v1/photos/" + photo }));
  const [local, setLocal] = useState([]);
  const [selected, setSelected] = useState(null);
  const [failed, setFailed] = useState(new Set());
  const start = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function refresh() {
      try {
        if (document.hidden) return;
        const hashes = await request(
          "/local-images/gallery/" + id,
          undefined,
          undefined,
          controller.signal,
        );
        if (Array.isArray(hashes) && !controller.signal.aborted)
          setLocal(
            [...new Set(hashes)]
              .filter((h) => /^[a-f0-9]{64}$/.test(h))
              .map((h) => "/api/v1/local-images/" + id + "/" + h),
          );
      } catch {
        // Keep the current images when the optional archive is temporarily unavailable.
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 30000);
      }
    }
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id]);

  const photos = [...approved.map((p) => p.src), ...local].filter(
    (src) => !failed.has(src),
  );
  const index = Math.max(0, photos.indexOf(selected));
  const multiple = photos.length > 1;
  const shown = approved.find((p) => p.src === photos[index]);
  const move = (delta) =>
    setSelected(photos[(index + delta + photos.length) % photos.length]);
  function skip(src) {
    if (src === photos[index])
      setSelected(photos[index + 1] || photos[index - 1] || null);
    setFailed((previous) => new Set(previous).add(src));
  }
  function keyDown(e) {
    if (
      !multiple ||
      !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
    )
      return;
    e.preventDefault();
    if (e.key === "Home") setSelected(photos[0]);
    else if (e.key === "End") setSelected(photos.at(-1));
    else move(e.key === "ArrowRight" ? 1 : -1);
  }

  return (
    <div
      className="vehicle-gallery"
      role="region"
      aria-label={_t("m_2c529f78")}
      tabIndex={multiple ? 0 : undefined}
      onKeyDown={keyDown}
    >
      <div
        className="detail-visual"
        onPointerDown={(e) => {
          if (!multiple || !e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          start.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerCancel={() => (start.current = null)}
        onPointerUp={(e) => {
          const origin = start.current;
          start.current = null;
          if (!origin || !multiple || !e.isPrimary) return;
          const dx = e.clientX - origin.x;
          if (
            Math.abs(dx) > 36 &&
            Math.abs(dx) > Math.abs(e.clientY - origin.y)
          )
            move(dx < 0 ? 1 : -1);
        }}
      >
        {photos.length ? (
          <div
            className="photo-track"
            style={{ transform: "translateX(" + -100 * index + "%)" }}
          >
            {photos.map((src, i) => (
              <img
                key={src}
                draggable={false}
                aria-hidden={index !== i}
                alt={item.catalog.title + " · " + (i + 1)}
                src={src}
                loading={i === index ? "eager" : "lazy"}
                onError={() => skip(src)}
              />
            ))}
          </div>
        ) : (
          <>
            <img
              className="model-preview"
              src={placeholder}
              alt={_t("m_ef270407")}
            />
            <span className="placeholder-label">{_t("m_2bd02a45")}</span>
          </>
        )}
        {item.catalog.rarity && (
          <span className="rarity gold">{item.catalog.rarity}</span>
        )}
      </div>
      {multiple && (
        <div className="gallery-controls">
          <button
            className="icon-button"
            aria-label={_t("m_46c9d647")}
            onClick={() => move(-1)}
          >
            <ChevronLeft />
          </button>
          <span aria-live="polite" aria-atomic="true">
            {index + 1} / {photos.length}
          </span>
          <button
            className="icon-button"
            aria-label={_t("m_09974ec2")}
            onClick={() => move(1)}
          >
            <ChevronRight />
          </button>
        </div>
      )}
      {shown && onReport && (
        <button className="gallery-report" onClick={() => onReport(shown.id)}>{_t("m_272af07b")}</button>
      )}
    </div>
  );
}
