import { t as _t } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
import React, { useEffect, useRef, useState } from "react";
import { useApp } from "./App";
import { request } from "./lib";
import { useSite } from "./site";
import { useConsent } from "./consent";

// Every place on the web where an ad may appear. Sign-in, admin, legal, settings, pricing and error pages have none,
// and the scan screen only shows one beside a finished result.
export const AD_PLACES = {
  home: {
    name: "Ana sayfa",
    page: "#home",
    type: "Banner",
    note: "Son eklenen araçların altında.",
  },
  catalog: {
    name: "Katalog",
    page: "#catalog",
    type: "Banner",
    note: "Araç listesinin altında, sayfa numaralarından önce.",
  },
  feed: {
    name: "Katalog içi",
    page: "#catalog",
    type: "Liste içi",
    note: "12. araçtan sonra, tam satır. Araç kartlarına benzemez.",
  },
  detail: {
    name: "Araç detayı",
    page: "#vehicle",
    type: "Banner",
    note: "Araç bilgilerinin altında.",
  },
  collection: {
    name: "Koleksiyon",
    page: "#collection",
    type: "Banner",
    note: "Koleksiyon listesinin altında.",
  },
  scan: {
    name: "Tarama sonucu",
    page: "#scan",
    type: "Banner",
    note: "Yalnız sonuç geldikten sonra; çekim ve yükleme sırasında çıkmaz.",
  },
};

let script;
// The server allows Google's script only on a page that carries this one-time value.
const pageNonce = () =>
  document.querySelector('meta[property="csp-nonce"]')?.nonce || "";
function loadScript(client, nonce) {
  script ||= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.async = true;
    s.nonce = nonce;
    s.crossOrigin = "anonymous";
    s.src =
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" +
      encodeURIComponent(client);
    s.onload = resolve;
    s.onerror = reject;
    document.head.append(s);
  });
  return script;
}

// The server has already decided whether this member, address and environment may have ads. What is left here is what
// only the browser knows: the visitor's consent, the screen and how much content the page has.
export function useAdvertising(placement, items) {
  const { session } = useApp();
  const site = useSite();
  const chosen = useConsent();
  const ads = session?.ads;
  const mode = ads?.web?.mode;
  if (!ads?.placements?.[placement] || !["live", "test"].includes(mode))
    return null;
  // The emergency switch reaches an open page through the site settings, before the session is read again.
  if (site.ready && site.ads !== mode) return null;
  const place = ads.places?.[placement] || {};
  if (items !== undefined && items < (place.minItems || 0)) return null;
  const wide = matchMedia(_t("m_16edbba8")).matches;
  if (
    (place.device === "desktop" && !wide) ||
    (place.device === "mobile" && wide)
  )
    return null;
  if (mode === "test") return { test: true };
  const { clientId, slot } = ads.web;
  const allowed =
    chosen.version === site.consentVersion && chosen.advertising && pageNonce();
  return allowed && clientId && (place.slot || slot)
    ? { test: false, clientId, slot: place.slot || slot }
    : null;
}

// `items`: how many real entries the page shows; a page with too little content gets no ad.
export default function AdSlot({ placement, items }) {
  useHCTranslation(["common"]);

  const ad = useAdvertising(placement, items);
  if (!ad) return null;
  return (
    <aside className={"ad-slot ad-" + placement} aria-label={_t("m_8e378c7d")}>
      <small>{_t("m_8e378c7d")}</small>
      {ad.test ? (
        <div className="ad-slot-test">{_t("m_4dffe693", {p0: AD_PLACES[placement].name})}</div>
      ) : (
        <GoogleAd {...ad} placement={placement} />
      )}
    </aside>
  );
}
function GoogleAd({ clientId, slot, placement }) {
  useHCTranslation(["common"]);

  const box = useRef(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let counted = false,
      timer;
    const report = (kind) =>
      request("/ads/events", { platform: "web", placement, kind }).catch(
        () => {},
      );
    const queue = (window.adsbygoogle ||= []);
    // Ads follow the page, not the person.
    queue.requestNonPersonalizedAds = 1;
    loadScript(clientId, pageNonce())
      // One request per box; Google marks a box it has already filled.
      .then(
        () =>
          box.current &&
          !box.current.dataset.adsbygoogleStatus &&
          window.adsbygoogle.push({}),
      )
      .catch(() => setFailed(true));
    // Counted once the ad is filled and half of it stayed on screen for a second.
    const watcher = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (!entry.isIntersecting || counted) return;
        timer = setTimeout(function check() {
          if (box.current?.dataset.adStatus === "filled") {
            counted = true;
            report("impression");
          } else timer = setTimeout(check, 1000);
        }, 1000);
      },
      { threshold: 0.5 },
    );
    if (box.current) watcher.observe(box.current);
    // A click inside Google's frame is only visible as the page losing focus to it.
    const blur = () =>
      setTimeout(() => {
        if (box.current?.contains(document.activeElement)) report("click");
      });
    window.addEventListener("blur", blur);
    return () => {
      clearTimeout(timer);
      watcher.disconnect();
      window.removeEventListener("blur", blur);
    };
  }, [clientId, slot, placement]);
  return (
    <ins
      ref={box}
      className="adsbygoogle"
      // The space stays reserved, so a missing ad never moves the page.
      style={failed ? { visibility: "hidden" } : undefined}
      data-ad-client={clientId}
      data-ad-slot={slot}
      data-ad-format="auto"
      data-full-width-responsive="true"
    />
  );
}
