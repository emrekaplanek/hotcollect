import React from "react";
import black240 from "./assets/brand/logo-black-240.png";
import black480 from "./assets/brand/logo-black-480.png";
import white240 from "./assets/brand/logo-white-240.png";
import white480 from "./assets/brand/logo-white-480.png";

/* HotCollect wordmark: black lettering on light theme, white on dark theme. */
export default function Logo({ className = "", alt = "HotCollect" }) {
  return (
    <span className={"logo " + className}>
      <img
        className="logo-light"
        src={black240}
        srcSet={`${black240} 240w, ${black480} 480w`}
        sizes="240px"
        alt={alt}
        width="240"
        height="109"
        decoding="async"
      />
      <img
        className="logo-dark"
        src={white240}
        srcSet={`${white240} 240w, ${white480} 480w`}
        sizes="240px"
        alt={alt}
        width="240"
        height="108"
        decoding="async"
      />
      {/* Restore the car contours behind the static stripe clipped out of each PNG. */}
      <svg
        className="logo-scanner"
        viewBox="0 0 480 218"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          className="logo-light"
          fill="black"
          d="M346 23h30v7h-30z M346 49l30-1v4l-30 1z M346 67h30v4h-30z M346 95h30v6h-30z"
        />
        <path
          className="logo-dark"
          fill="white"
          d="M346 27h30v7h-30z M346 53l30-1v6.5l-30 .5z M346 94.5h30v6.5h-30z"
        />
        <rect
          className="scan-bar"
          x="355"
          y="1"
          width="13"
          height="111"
          rx="2"
          fill="#ff6800"
        />
      </svg>
    </span>
  );
}
