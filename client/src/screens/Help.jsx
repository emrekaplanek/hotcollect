import { getCulture, t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import GettingStarted from "./GettingStarted";
import { ReportProblem } from "./Problems";
import { useSite } from "../site";
import { LegalLinks } from "./Legal";
export default function Help() {
  useHCTranslation(["common","help"]);

  const { scanLimit } = useSite();
  return (
    <>
      <div className="page-heading">
        <h1>{_t("m_570d662f")}</h1>
      </div>
      <GettingStarted />
      <section className="panel">
        <h2>{_t("m_848a0b96")}</h2>
        <p>{_t("m_80f99d79")}</p>
        <p>{_t("m_84b68dc4")}{" "}{scanLimit === null ? _t("m_032d0c46") : _t("help.scanTotal", {count:scanLimit})}{" "}{_t("m_6c071347")}{" "}<a href="#pro">{_t("m_e6721965")}</a>
        </p>
        <p>{_t("m_c450c06b")}</p>
      </section>
      <section className="panel">
        <h2>{_t("m_6145d073")}</h2>
        <p>{_t("m_8d3024aa")}</p>
        <a href="#profile">{_t("m_ecb8a56c")}</a>
      </section>
      <section className="panel">
        <h2>{_t("m_f46075e0")}</h2>
        <p>{_t("m_84ce8803")}</p>
        <p>{_t("m_d610c020")}</p>
        <p>{_t("m_c41912da")}</p>
        <p>{_t("m_5990dc20")}</p>
        <p>{_t("m_bdaaba52")}</p>
        <p className="legal-links">
          <LegalLinks />
        </p>
      </section>
      <section className="panel">
        <h2>{_t("m_2e120638")}</h2>
        <ReportProblem />
        <p>{_t("m_32bea0c0")}</p>
        <a href={"/support?lang=" + (getCulture() === "tr-TR" ? "tr" : "en")}>{_t("app.support")}</a>
      </section>
    </>
  );
}
