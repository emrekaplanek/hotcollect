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
  const Icon =
    method === "ai" ? Sparkles : method === "catalog" ? Library : ScanLine;
  return (
    <section
      className={"scan-method" + (compact ? " compact" : "")}
      aria-label="Tarama yöntemi"
      data-method={method}
      aria-busy={working}
    >
      <Icon size={compact ? 16 : 24} aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        {detail && <p>{detail}</p>}
      </div>
      {working && <span className="status-badge">İşleniyor</span>}
    </section>
  );
}
