import React from "react";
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
// Ticked in advance on Sema's decision (2026-12-29); a member who unticks it stays unticked.
const CONSENT = "hotcollect-ai-trial-consent";
export const startingConsent = () => readStored(CONSENT) !== "no";
// AI can follow when a free scan or a Hot Point is left; Pro has no count (null).
export const canUseAi = (m) => m?.aiLeft !== 0 || m?.hotPoints > 0;
export const paysWithPoint = (m) => m?.aiLeft === 0 && m?.hotPoints > 0;
// On Google's free service the photos may also be used by Google, so the consent must say so.
export const ScanNotice = () => (
  <>
    Fotoğraflarım 30 gün saklanır ve kötüye kullanımı önlemek için yetkili
    yöneticiler inceleyebilir.
    {useApp().session?.aiTrial && (
      <>
        {" "}
        Deneme sürümünde Google'ın ücretsiz hizmeti kullanılır: Google
        fotoğrafları kendi ürünlerini geliştirmek için kullanabilir ve
        çalışanları inceleyebilir. 18 yaşından büyüğüm; fotoğrafta kişi, plaka
        veya özel bilgi yok.
      </>
    )}
  </>
);
// Stands right above "Analizi Başlat": AI only runs when this is ticked and the device found nothing.
export function AiConsent({ value, onChange, disabled, children }) {
  const { membership: m } = useApp();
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
        <span>
          {children} <ScanNotice />
        </span>
      </label>
      {value && paysWithPoint(m) && (
        <p className="warning">
          Ücretsiz yapay zekâ hakkın bitti. Yapay zekâ devreye girerse 1 Hot
          Point kullanılır; {m.hotPoints} puanın var. Sonuç alınamazsa puanın
          geri verilir.
        </p>
      )}
    </>
  );
}
// Readable list of what the photo analysis noticed; empty fields are left out.
export default function AiFeatures({ features = {} }) {
  const rows = Object.entries(labels)
    .map(([key, label]) => [label, [features[key]].flat().filter(Boolean)])
    .filter(([, values]) => values.length);
  if (!rows.length)
    return <p>Fotoğraftan ayırt edici bir özellik okunamadı.</p>;
  return (
    <dl className="ai-features">
      {rows.map(([label, values]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{values.join(", ")}</dd>
        </div>
      ))}
    </dl>
  );
}
