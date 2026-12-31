import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import React from "react";
import { Empty, Screen } from "@/ui/kit";
export default function NotFound() {
  useHCTranslation(["common"]);

  const router = useRouter();
  return <Screen><Empty title={_t("m_4e799ba2")} text={_t("m_cc1f53a1")} action={_t("m_0fbc0487")} onAction={() => router.replace("/")} /></Screen>;
}
