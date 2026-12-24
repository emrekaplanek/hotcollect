import React from "react";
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
export const ScanNotice = () => (
  <>
    Fotoğraflarım 30 gün saklanır ve kötüye kullanımı önlemek için yetkili
    yöneticiler inceleyebilir.
  </>
);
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
