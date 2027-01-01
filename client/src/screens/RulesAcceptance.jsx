import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp } from "../App";

/** Remembered per account in this browser. The server refuses a new post without the acceptance. */
export function useRules() {
  const { session } = useApp();
  const key = `hotcollect-community-rules-${session.publicId || "guest"}`;
  const [remembered] = useState(() => {
    try {
      return localStorage.getItem(key) === "true";
    } catch {
      return false;
    }
  });
  const [accepted, setAccepted] = useState(remembered);
  const accept = (value) => {
    setAccepted(value);
    try {
      localStorage.setItem(key, String(value));
    } catch {
      // Without storage the box simply appears again next time.
    }
  };
  return { remembered, accepted, accept };
}

export function RulesAcceptance({ rules }) {
  useHCTranslation(["common"]);

  return (
    <>
      <small>
        {_t("rules.summary")}{" "}
        <a href="/#terms" target="_blank" rel="noreferrer">{_t("rules.read")}</a>
      </small>
      {!rules.remembered && (
        <label className="check">
          <input
            type="checkbox"
            required
            checked={rules.accepted}
            onChange={(e) => rules.accept(e.target.checked)}
          />{_t("rules.accept")}</label>
      )}
    </>
  );
}
