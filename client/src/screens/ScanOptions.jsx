import { ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import "./scan-options.css";

// The ways to go on when the member does not like the outcome: equal tiles, never hidden in a menu.
export default function ScanOptions({ title, text, children }) {
  useHCTranslation(["common","scanoptions"]);

  return (
    <section className="scan-options" aria-label={title}>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      <div>{children}</div>
    </section>
  );
}
export function ScanOption({ icon: Icon, title, hint, ...rest }) {
  useHCTranslation(["common","scanoptions"]);

  return (
    <button type="button" className="scan-option" aria-label={title} {...rest}>
      <Icon size={24} aria-hidden="true" />
      <span>
        <strong>{title}</strong>
        <small aria-hidden="true">{_ui(hint)}</small>
      </span>
    </button>
  );
}
