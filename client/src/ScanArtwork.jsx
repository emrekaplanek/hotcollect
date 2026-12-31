import { t as _t } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
import React from "react";
import cardedSmall from "./assets/scan/carded-480.jpg";
import carded from "./assets/scan/carded-900.jpg";
import looseSmall from "./assets/scan/loose-480.jpg";
import loose from "./assets/scan/loose-900.jpg";
import sideSmall from "./assets/scan/side-480.jpg";
import side from "./assets/scan/side-900.jpg";
import "./scan-artwork.css";

const artwork = {
  Carded: [
    cardedSmall,
    carded,
    "Kartonetli aracın turuncu hizalama köşeleriyle X-ray tarama illüstrasyonu",
  ],
  Loose: [
    looseSmall,
    loose,
    "Kartonetsiz aracın ön çapraz açıdan X-ray tarama illüstrasyonu",
  ],
  Side: [
    sideSmall,
    side,
    "Kartonetsiz aracın yan detaylarını gösteren X-ray tarama illüstrasyonu",
  ],
};

// Presentation artwork only: never added to uploaded images or camera capture.
export default function ScanArtwork({
  type = "Loose",
  className = "",
  sizes = _t("m_8f00bc6f"),
}) {
  useHCTranslation(["common"]);

  const [small, large, alt] = artwork[type] || artwork.Loose;
  // The wrapper keeps the old .scan-artwork sizing hooks; the overlay is
  // decorative motion (sweep beam + glow) and stops under reduced motion.
  return (
    <span className={"scan-artwork " + className} data-type={type}>
      <img
        className="scan-artwork-img"
        src={large}
        srcSet={`${small} 480w, ${large} 900w`}
        sizes={sizes}
        width="900"
        height="900"
        alt={alt}
        loading="lazy"
        decoding="async"
      />
      <span className="scan-artwork-beam" aria-hidden="true" />
      <span className="scan-artwork-grid" aria-hidden="true" />
    </span>
  );
}
