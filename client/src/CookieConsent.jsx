import React, { useState } from "react";
import { consent, saveConsent, useConsent, NONE } from "./consent";
import { useSite } from "./site";

export const COOKIE_KINDS = [
  [
    "necessary",
    "Zorunlu",
    "Oturumun, güvenlik ve bu tercihin saklanması. Kapatılamaz.",
  ],
  [
    "analytics",
    "Analitik",
    "Hangi ekranların kullanıldığını Google Analytics ile sayar. Adın, e-postan ve aramaların gönderilmez.",
  ],
  [
    "advertising",
    "Reklam",
    "Google reklamlarının yüklenmesi. Reklamlar sana göre kişiselleştirilmez.",
  ],
  [
    "preferences",
    "Tercih",
    "Tema, sayfa boyutu ve çekim rehberi seçimini bu tarayıcıda hatırlar.",
  ],
];
const ALL = { analytics: true, advertising: true, preferences: true };

// What a page may load is fixed when it is served, so a changed answer about Google needs a fresh page.
function apply(choice, site) {
  const before = consent();
  saveConsent(choice, site.consentVersion);
  const changed = (kind) => Boolean(before[kind]) !== Boolean(choice[kind]);
  if (
    (site.analytics && changed("analytics")) ||
    (site.ads === "live" && changed("advertising"))
  )
    location.reload();
}

export function CookieChoices({ saved }) {
  const site = useSite();
  const chosen = useConsent();
  const [value, setValue] = useState(() =>
    chosen.version === site.consentVersion ? chosen : NONE,
  );
  const save = (choice) => {
    setValue(choice);
    apply(choice, site);
    saved?.();
  };
  return (
    <form
      className="cookie-choices"
      onSubmit={(e) => {
        e.preventDefault();
        save(value);
      }}
    >
      {COOKIE_KINDS.map(([key, label, note]) => (
        <label className="switch" key={key}>
          <input
            type="checkbox"
            role="switch"
            disabled={key === "necessary"}
            checked={key === "necessary" || Boolean(value[key])}
            onChange={(e) => setValue({ ...value, [key]: e.target.checked })}
          />
          <span>
            <strong>{label}</strong>
            <small>{note}</small>
          </span>
        </label>
      ))}
      <div className="cookie-actions">
        <button className="primary">Tercihlerimi kaydet</button>
        <button type="button" onClick={() => save(ALL)}>
          Tümünü kabul et
        </button>
        <button type="button" onClick={() => save(NONE)}>
          Zorunlu olmayanları reddet
        </button>
      </div>
    </form>
  );
}

// Accepting and refusing take the same one tap. Nothing optional runs while this is open.
export default function CookieConsent({ page }) {
  const site = useSite();
  const chosen = useConsent();
  const [open, setOpen] = useState(false);
  if (
    !site.ready ||
    chosen.version === site.consentVersion ||
    page === "cookie-preferences"
  )
    return null;
  return (
    <section className="cookie-banner" aria-label="Çerez tercihleri">
      <div>
        <h2>Çerez tercihin</h2>
        <p>
          Zorunlu çerezler siteyi çalıştırır. Analitik, reklam ve tercih için
          olanları yalnız izin verirsen kullanırız.{" "}
          <a href="/#cookies">Çerez politikası</a>
        </p>
        {open ? (
          <CookieChoices />
        ) : (
          <div className="cookie-actions">
            <button type="button" onClick={() => apply(ALL, site)}>
              Tümünü kabul et
            </button>
            <button type="button" onClick={() => apply(NONE, site)}>
              Zorunlu olmayanları reddet
            </button>
            <button type="button" onClick={() => setOpen(true)}>
              Özelleştir
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
