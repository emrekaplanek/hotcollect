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
    </span>
  );
}
