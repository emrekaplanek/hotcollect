import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import React from "react";
import { PRO_AND_ADS_HIDDEN } from "@/lib/config";
import { useApp } from "@/lib/state";
import { GettingStarted } from "@/screens/home";
import { ReportProblem } from "@/screens/problems";
import { LegalLinks } from "@/screens/legal";
import { useScanLimit } from "@/screens/pro-offer";
import { Button, Panel, Screen, T } from "@/ui/kit";

const Box = ({ title, children }: { title: string; children: React.ReactNode }) => <Panel><T kind="h2">{title}</T>{children}</Panel>;
export default function Help() {
  useHCTranslation(["common"]);

  const { signedIn } = useApp();
  const router = useRouter();
  const limit = useScanLimit();
  return (
    <Screen title={_t("m_570d662f")}>
      <GettingStarted force />
      <Box title={_t("m_848a0b96")}>
        <T>{_t("m_6f6c8e41")}</T>
        <T>{_t("m_c450c06b")}</T>
      </Box>
      <Box title={_t("m_6145d073")}>
        <T>{_t("m_1be027fc")}{" "}{limit === undefined ? "" : `${limit} `}{_t("m_5652f5d1")}</T>
        {signedIn ? <Button title={_t("m_faa8afd2")} onPress={() => router.push("/settings")} /> : null}
      </Box>
      <Box title={_t("m_f46075e0")}>
        <T>{_t("m_d2257b15")}</T>
        <T>{_t("m_d610c020")}</T>
        <T>{_t("m_d9d58f1e")}</T>
        <T>{_t("m_6884d406")}</T>
        <T>{PRO_AND_ADS_HIDDEN ? _t("app.noAds") : _t("m_6f35b55b")}</T>
        <LegalLinks />
        <T>{_t("m_8822a073")}</T>
      </Box>
      <Box title={_t("m_2e120638")}>
        {signedIn ? <ReportProblem /> : null}
        <T>{_t("app.independence")}</T>
        <T kind="small">{_t("app.rights")}</T>
      </Box>
    </Screen>
  );
}
