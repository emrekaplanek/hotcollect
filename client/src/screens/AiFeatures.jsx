import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, {useState} from "react";
import { useApp } from "../App";
import { readStored, writeStored } from "../lib";
const labels = {
  brand: "Marka",
  modelName: "Model",
  productCode: "Ürün kodu",
  releaseYear: "Yıl",
  series: "Seri",
  vehicleType: "Araç tipi",
  color: "Renk",
  wheelType: "Jant",
  tampos: "Baskı ve desenler",
  packagingStatus: "Ambalaj",
  treasureHuntIndicators: "Treasure Hunt işaretleri",
  superTreasureHuntIndicators: "Super Treasure Hunt işaretleri",
  additionalVisualAttributes: "Diğer görsel ayrıntılar",
  confidenceIndicators: "Güven notları",
};
// Part of every consent text for image analysis; the backend keeps scans for the same 30 days.
// Never ticked in advance: Google Play asks for an affirmative action. The choice is remembered.
const CONSENT = "hotcollect-ai-trial-consent";
export const startingConsent = () => readStored(CONSENT) === "yes";
// AI can follow when a free scan or a Hot Point is left; Pro has no count (null).
export const canUseAi = (m) => m?.aiLeft !== 0 || m?.hotPoints > 0;
export const paysWithPoint = (m) => m?.aiLeft === 0 && m?.hotPoints > 0;
// On Google's free service the photos may also be used by Google, so the consent must say so.
export const ScanNotice = () => (
  <>{_t("m_ce8c53bd")}{useApp().session?.aiTrial && (
      <>
        {" "}{_t("m_2504626c")}</>
    )}
  </>
);
// Stands right above "Analizi Başlat": AI only runs when this is ticked and the device found nothing.
export function AiConsent({ value, onChange, disabled, children }) {
  useHCTranslation(["common","aifeatures"]);

  const { membership: m } = useApp();
  const [expanded,setExpanded]=useState(false);
  return (
    <>
      <label className="checkbox consent">
        <input
          type="checkbox"
          checked={value}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.checked);
            writeStored(CONSENT, e.target.checked ? "yes" : "no");
          }}
        />
        <span id="scan-consent-details" className={expanded ? "" : "consent-clamped"}>
          {children} <ScanNotice />
        </span>
      </label>
      <button type="button" className="consent-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{_t(expanded ? "feedback.readLess" : "feedback.readMore")}</button>
      {value && paysWithPoint(m) && (
        <p className="warning">{_t("m_d1a16e94", {p0: m.hotPoints})}</p>
      )}
    </>
  );
}
// Readable list of what the photo analysis noticed; empty fields are left out.
export default function AiFeatures({ features = {} }) {
  useHCTranslation(["common","aifeatures"]);

  const rows = Object.entries(labels)
    .map(([key, label]) => [label, [features[key]].flat().filter(Boolean)])
    .filter(([, values]) => values.length);
  if (!rows.length)
    return <p>{_t("m_74c467a2")}</p>;
  return (
    <dl className="ai-features">
      {rows.map(([label, values]) => (
        <div key={label}>
          <dt>{_ui(label)}</dt>
          <dd>{values.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}
