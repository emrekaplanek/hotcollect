import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp } from "../App";
import {
  preferenceKey,
  readPreference,
  writePreference,
} from "../collectorTools";
export default function GettingStarted({ count, force = false }) {
  useHCTranslation(["common","gettingstarted"]);

  const { session } = useApp();
  const key = preferenceKey(session, "welcome");
  const [dismissed, setDismissed] = useState(() => readPreference(key, false));
  if (!force && (count !== 0 || dismissed)) return null;
  return (
    <section className="panel getting-started" aria-labelledby="welcome-title">
      <h2 id="welcome-title">{_t("m_b20e3f7f")}</h2>
      <p>
        <strong>{_t("m_53ef680f")}</strong>{_t("m_c9dcb0ec")}{" "}
        <strong>{_t("m_c21490b6")}</strong>{_t("m_13c64e17")}</p>
      <ol className="getting-started-steps">
        <li>
          <h3>{_t("m_633b4cec")}</h3>
          <p>{_t("m_d4dfed91")}</p>
          <a className="button" href="#catalog">{_t("m_087021e1")}</a>{" "}
          <a className="button" href="#scan">{_t("m_4ca4910c")}</a>
        </li>
        <li>
          <h3>{_t("m_45333359")}</h3>
          <p>{_t("m_ca1bb575")}</p>
          <a className="button" href="#collection">{_t("m_6ec6d0bb")}</a>
        </li>
        <li>
          <h3>{_t("m_2c600548")}</h3>
          <p>{_t("m_d9a5a38f")}</p>
          <a className="button" href="#lists">{_t("m_9d8bad15")}</a>
        </li>
      </ol>
      {!force && (
        <button
          onClick={() => {
            writePreference(key, true);
            setDismissed(true);
          }}
        >{_t("m_36a489a5")}</button>
      )}
      <p className="muted">{_t("m_5a4222d2")}</p>
    </section>
  );
}
