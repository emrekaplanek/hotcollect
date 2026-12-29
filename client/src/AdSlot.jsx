import React, { useEffect, useRef } from "react";
import { useApp } from "./App";
import { request } from "./lib";

const names = {
  catalog: "Katalog",
  detail: "Araç detayı",
  collection: "Koleksiyon",
  scan: "Tarama sonucu",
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

// One Google ad for Standard members. Pro members never receive ad settings, so nothing is drawn.
export default function AdSlot({ placement }) {
  const { session } = useApp();
  const ads = session?.ads;
  const shown = Boolean(ads?.placements?.[placement]);
  const { clientId, slot } = ads?.web || {};
  const real = shown && !ads.test && Boolean(clientId && slot && pageNonce());
  const box = useRef(null);
  useEffect(() => {
    if (!real) return;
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
      .then(() => box.current && window.adsbygoogle.push({}))
      .catch(() => {});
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
  }, [real, clientId, placement]);
  if (!shown || !(ads.test || real)) return null;
  return (
    <aside className="ad-slot" aria-label="Reklam">
      <small>Reklam</small>
      {real ? (
        <ins
          ref={box}
          className="adsbygoogle"
          data-ad-client={clientId}
          data-ad-slot={slot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      ) : (
        <div className="ad-slot-test">
          Deneme modu: {names[placement]} reklamı burada görünecek.
        </div>
      )}
    </aside>
  );
}
