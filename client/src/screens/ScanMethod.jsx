import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import { ScanLine, Sparkles, Library } from "lucide-react";
import "./scan-method.css";

export default function ScanMethod({
  method,
  title,
  detail,
  working = false,
  compact = false,
}) {
  useHCTranslation(["common","scanmethod"]);

  const Icon =
    method === "ai" ? Sparkles : method === "catalog" ? Library : ScanLine;
  return (
    <section
      className={"scan-method" + (compact ? " compact" : "")}
      aria-label={_t("m_2ac5c1a7")}
      data-method={method}
      aria-busy={working}
    >
      <Icon size={compact ? 16 : 24} aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        {detail && <p>{detail}</p>}
      </div>
      {working && <span className="status-badge">{_t("m_aaf957d0")}</span>}
    </section>
  );
}
