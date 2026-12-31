import { t as _t, ui as _ui } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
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
  useHCTranslation(["common"]);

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
            <strong>{_ui(label)}</strong>
            <small>{note}</small>
          </span>
        </label>
      ))}
      <div className="cookie-actions">
        <button className="primary">{_t("m_e18ef4dc")}</button>
        <button type="button" onClick={() => save(ALL)}>{_t("m_a684da46")}</button>
        <button type="button" onClick={() => save(NONE)}>{_t("m_362c2aab")}</button>
      </div>
    </form>
  );
}

// Accepting and refusing take the same one tap. Nothing optional runs while this is open.
export default function CookieConsent({ page }) {
  useHCTranslation(["common"]);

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
    <section className="cookie-banner" aria-label={_t("m_9bb0f411")}>
      <div>
        <h2>{_t("m_b27a2ea4")}</h2>
        <p>{_t("m_fc86d39d")}{" "}
          <a href="/#cookies">{_t("m_14347c0f")}</a>
        </p>
        {open ? (
          <CookieChoices />
        ) : (
          <div className="cookie-actions">
            <button type="button" onClick={() => apply(ALL, site)}>{_t("m_a684da46")}</button>
            <button type="button" onClick={() => apply(NONE, site)}>{_t("m_362c2aab")}</button>
            <button type="button" onClick={() => setOpen(true)}>{_t("m_23cea553")}</button>
          </div>
        )}
      </div>
    </section>
  );
}
