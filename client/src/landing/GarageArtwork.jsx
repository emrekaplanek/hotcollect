import React, { useId } from "react";

// Original vector illustration; it is not a catalog photo or a specific vehicle variant.
export default function GarageArtwork({
  tone = "orange",
  className = "",
  decorative = false,
}) {
  const id = useId().replace(/:/g, "");
  const colors = {
    orange: ["#ffb25b", "#f97316", "#b93d13"],
    blue: ["#a4c7ee", "#5a87bc", "#315274"],
    silver: ["#e3e7ea", "#9aa6b1", "#56616d"],
  }[tone];
  return (
    <svg
      viewBox="0 0 720 470"
      fill="none"
      className={"garage-artwork " + className}
      role={decorative ? undefined : "img"}
      aria-hidden={decorative || undefined}
      aria-labelledby={decorative ? undefined : id + "-title"}
    >
      {!decorative && (
        <title id={id + "-title"}>
          HotCollect için çizilmiş turuncu bir minyatür spor otomobil
          illüstrasyonu
        </title>
      )}
      <defs>
        <linearGradient
          id={id + "-paint"}
          x1="275"
          y1="155"
          x2="367"
          y2="360"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={colors[0]} />
          <stop offset=".52" stopColor={colors[1]} />
          <stop offset="1" stopColor={colors[2]} />
        </linearGradient>
        <linearGradient
          id={id + "-glass"}
          x1="334"
          y1="155"
          x2="405"
          y2="246"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="#8ea4ad" />
          <stop offset=".45" stopColor="#33464e" />
          <stop offset="1" stopColor="#121d23" />
        </linearGradient>
        <radialGradient id={id + "-shadow"}>
          <stop stopColor="#000" stopOpacity=".6" />
          <stop offset="1" stopColor="#000" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse
        cx="360"
        cy="354"
        rx="304"
        ry="74"
        transform="rotate(-13 360 354)"
        fill={"url(#" + id + "-shadow)"}
      />
      <g stroke="#b3c0cb" strokeOpacity=".1">
        <path d="M-20 351L493 156M40 394L553 199M100 437L613 242M160 480L673 285M-50 286L422 470M66 243L538 427M182 200L654 384M298 157L770 341" />
      </g>
      <g transform="translate(185 298) rotate(-17)">
        <ellipse rx="35" ry="46" fill="#101317" />
        <ellipse rx="23" ry="32" fill="#46505b" />
        <ellipse rx="14" ry="22" fill="#1d242b" />
      </g>
      <path
        d="M106 276L151 235L246 209L300 149Q308 141 320 139L405 119Q417 117 429 124L500 174L566 194L612 236L604 272L341 366L135 322Z"
        fill={"url(#" + id + "-paint)"}
        stroke={colors[2]}
        strokeWidth="1.5"
      />
      <path d="M340 333L612 236L604 272L341 366Z" fill={colors[2]} />
      <path d="M110 278L340 333L341 366L135 322Z" fill={colors[1]} />
      <path d="M246 209L320 153L411 132L474 177L373 214Z" fill={colors[0]} />
      <path
        d="M253 211L320 158L357 169L369 215L335 246Z"
        fill={"url(#" + id + "-glass)"}
      />
      <path
        d="M370 168L415 139L477 182L386 214Z"
        fill={"url(#" + id + "-glass)"}
      />
      <path
        d="M357 169L415 139M369 215L386 214"
        stroke={colors[0]}
        strokeWidth="5"
      />
      <path
        d="M145 239L247 216L330 249L312 293L187 270Z"
        fill={colors[0]}
        fillOpacity=".75"
      />
      <path
        d="M168 241L285 280M224 227L311 257"
        stroke="#fff"
        strokeOpacity=".32"
        strokeWidth="2"
      />
      <path
        d="M373 221L489 181L561 207L339 287"
        stroke={colors[0]}
        strokeWidth="3"
      />
      <path
        d="M401 235L402 303M489 210L491 273M405 292L520 252"
        stroke="#702d1a"
        strokeOpacity=".6"
        strokeWidth="2"
      />
      <path
        d="M432 240L450 234"
        stroke="#24292e"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M474 179L489 161L564 182L566 194Z" fill="#2b3035" />
      <path d="M482 162L553 183" stroke="#7a828a" strokeWidth="3" />
      <g transform="translate(369 330) rotate(19)">
        <ellipse rx="35" ry="47" fill="#101317" />
        <ellipse rx="25" ry="35" fill="#69747d" />
        <ellipse rx="21" ry="31" fill="#20282f" />
        <g stroke="#aeb9bf" strokeWidth="3">
          <path d="M0-28V28M-18-17L18 17M18-17L-18 17M-20 0H20" />
        </g>
        <ellipse rx="6" ry="8" fill="#aeb9bf" />
      </g>
      <g transform="translate(556 265) rotate(19)">
        <ellipse rx="29" ry="40" fill="#101317" />
        <ellipse rx="21" ry="30" fill="#69747d" />
        <ellipse rx="17" ry="26" fill="#20282f" />
        <g stroke="#aeb9bf" strokeWidth="2.5">
          <path d="M0-24V24M-15-14L15 14M15-14L-15 14M-16 0H16" />
        </g>
        <ellipse rx="5" ry="7" fill="#aeb9bf" />
      </g>
      <path d="M117 288L161 301L166 317L131 307Z" fill="#171d22" />
      <path d="M195 307L316 338L317 353L195 324Z" fill="#192128" />
      <path
        d="M127 267L168 279L166 287L122 275ZM279 307L325 320L322 329L274 316Z"
        fill="#fff2d2"
      />
      <path d="M193 325L320 358" stroke="#b9c0c3" strokeWidth="2" />
      <path d="M135 322L341 374L604 279" stroke="#10171c" strokeWidth="6" />
      <path d="M329 241L348 235L357 245L341 254Z" fill="#232e34" />
      <path d="M318 248L325 266" stroke={colors[2]} strokeWidth="3" />
      <path
        d="M176 232L237 215M382 149L408 143"
        stroke="#fff"
        strokeOpacity=".6"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
