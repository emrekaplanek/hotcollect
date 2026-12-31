import { t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import React from "react";
import { can, useApp } from "@/lib/state";
import { AuditLog, CatalogChanges, ManufacturerRecords, PhotoContributions, PhotoReports } from "@/screens/catalog-admin";
import { VerificationList } from "@/screens/verification";
import { Screen, T } from "@/ui/kit";

/** Sections the account may not open are neither requested nor shown; the backend checks every call again. */
export default function AdminReview() {
  useHCTranslation(["common"]);

  const { session } = useApp();
  if (!session?.admin) return <Screen><T>{_t("m_46b85ff9")}</T></Screen>;
  const review = can(session, "ModerationReview");
  const catalog = can(session, "CatalogManage");
  return (
    <Screen title={_t("m_2c492f77")} subtitle={_t("m_12b8df3c")}>
      {review ? <><VerificationList admin /><PhotoContributions /></> : null}
      {catalog ? <><CatalogChanges /><ManufacturerRecords /></> : null}
      {review ? <PhotoReports /> : null}
      {can(session, "AuditRead") ? <AuditLog /> : null}
    </Screen>
  );
}
