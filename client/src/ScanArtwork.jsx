import { t as _t } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
import React from "react";
import cardedSmall from "./assets/scan/carded-480.jpg";
import carded from "./assets/scan/carded-900.jpg";
import looseSmall from "./assets/scan/loose-480.jpg";
import loose from "./assets/scan/loose-900.jpg";
import underside from "./assets/scan/underside.png";
import sideSmall from "./assets/scan/side-480.jpg";
import side from "./assets/scan/side-900.jpg";
import "./scan-artwork.css";

const artwork = {
  Carded: [
    cardedSmall,
    carded,
    "m_dfb0bc60",
  ],
  Loose: [
    looseSmall,
    loose,
    "m_dc65d3e0",
  ],
  Base: [underside, underside, "scan.undersideAlt", 1254],
  Side: [
    sideSmall,
    side,
    "m_2d383a81",
  ],
};

// Presentation artwork only: never added to uploaded images or camera capture.
export default function ScanArtwork({
  type = "Loose",
  className = "",
  sizes = _t("m_8f00bc6f"),
}) {
  useHCTranslation(["common"]);

  const [small, large, alt, pixels = 900] = artwork[type] || artwork.Loose;
  // The wrapper keeps the old .scan-artwork sizing hooks; the overlay is
  // decorative motion (sweep beam + glow) and stops under reduced motion.
  return (
    <span className={"scan-artwork " + className} data-type={type}>
      <img
        className="scan-artwork-img"
        src={large}
        srcSet={small === large ? undefined : `${small} 480w, ${large} 900w`}
        sizes={sizes}
        width={pixels}
        height={pixels}
        alt={_t(alt)}
        loading="lazy"
        decoding="async"
      />
      <span className="scan-artwork-beam" aria-hidden="true" />
      <span className="scan-artwork-grid" aria-hidden="true" />
    </span>
  );
}
