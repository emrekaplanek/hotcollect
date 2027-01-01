import {t as _t} from "../locale.js";
import {useLocale} from "../i18n";
import React from "react";
import { SearchX, TriangleAlert } from "lucide-react";
import "./scan-options.css";

export const IDENTIFIED =
  "Aracı yapay zekâ ile tespit ettik ancak koleksiyonda bulunmuyor";

// A scan that ended without a car. It must catch the eye at once, so it is the largest text on the page.
export default function ScanOutcome({ title, text, note, problem = false, children, ref }) {
  useLocale("common");
  const Icon = problem ? TriangleAlert : SearchX;
  return (
    <div className="scan-outcome" role="status" ref={ref}>
      <Icon size={44} aria-hidden="true" />
      <div>
        <h2>{title === IDENTIFIED ? _t("feedback.noMatch") : title}</h2>
        {text && <p>{text}</p>}
        {note && <small>{note}</small>}
        {children}
      </div>
    </div>
  );
}
