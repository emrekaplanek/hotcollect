import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React from "react";
import { VerificationList } from "@/screens/verification";
import { Screen } from "@/ui/kit";
export default function Requests() {
  useHCTranslation(["common"]);

  return <Screen title={_t("m_96df701a")} subtitle={_t("m_5962bc97")}><VerificationList /></Screen>;
}
