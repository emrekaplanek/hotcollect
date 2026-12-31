import { t as _t, ui as _ui } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
import React, { useEffect, useState } from "react";
import { request } from "./lib";
import placeholder from "./assets/vehicle.webp";

// One lookup per batch of mounted cards. Retry only missing or failed images.
const pending = new Map();
let timer;
function schedule(delay) {
  clearTimeout(timer);
  timer = setTimeout(lookup, delay);
}
async function lookup() {
  if (!pending.size) return;
  schedule(30000);
  if (document.hidden) return;
  const ids = Array.from(pending.keys());
  for (let start = 0; start < ids.length; start += 100) {
    try {
      const data = await request(
        "/local-images/lookup",
        ids.slice(start, start + 100),
      );
      for (const [id, hash] of Object.entries(data)) {
        if (!/^[a-f0-9]{64}$/.test(hash)) continue;
        pending.get(id)?.forEach((setHash) => setHash(hash));
      }
    } catch {
      /* The optional local archive may be offline. */
    }
  }
}

function LocalImage({ id, title, detail }) {
  useHCTranslation(["common"]);

  const [hash, setHash] = useState(null);
  const [retry, setRetry] = useState(false);
  useEffect(() => {
    if (hash || !id) return;
    if (!pending.has(id)) pending.set(id, new Set());
    const listeners = pending.get(id);
    listeners.add(setHash);
    if (!retry) schedule(20);
    else if (pending.size === 1) schedule(30000);
    return () => {
      listeners.delete(setHash);
      if (!listeners.size) pending.delete(id);
      if (!pending.size) clearTimeout(timer);
    };
  }, [id, hash, retry]);
  if (hash)
    return (
      <img
        loading="lazy"
        src={`/api/v1/local-images/${id}/${hash}`}
        alt={title || _t("m_caa36889")}
        onError={() => {
          setRetry(true);
          setHash(null);
        }}
      />
    );
  return (
    <>
      <img
        className="model-preview"
        src={placeholder}
        alt={_t("m_ef270407")}
        loading="lazy"
      />
      {detail ? (
        <p>{_t("m_2bd02a45")}</p>
      ) : (
        <span className="placeholder-label">{_t("m_2bd02a45")}</span>
      )}
    </>
  );
}

export default function VehicleImage({
  item,
  detail = false,
  publicView = false,
}) {
  useHCTranslation(["common"]);

  const [failed, setFailed] = useState(null);
  if (item.photo_id && failed !== item.photo_id)
    return (
      <img
        loading="lazy"
        src={
          "/api/v1/" +
          (publicView ? "community/" : "") +
          "photos/" +
          item.photo_id
        }
        alt={item.catalog?.title || _t("m_caa36889")}
        onError={() => {
          setFailed(item.photo_id);
        }}
      />
    );
  const id = publicView ? undefined : item.variant_id?.toLowerCase();
  return (
    <LocalImage
      key={id}
      id={id}
      title={item.catalog?.title}
      detail={detail}
    />
  );
}
