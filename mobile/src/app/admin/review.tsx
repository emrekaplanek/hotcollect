import React from "react";
import { can, useApp } from "@/lib/state";
import { AuditLog, CatalogChanges, ManufacturerRecords, PhotoContributions, PhotoReports } from "@/screens/catalog-admin";
import { VerificationList } from "@/screens/verification";
import { Screen, T } from "@/ui/kit";

/** Sections the account may not open are neither requested nor shown; the backend checks every call again. */
export default function AdminReview() {
  const { session } = useApp();
  if (!session?.admin) return <Screen><T>Bu alan için yönetici yetkisi gerekir.</T></Screen>;
  const review = can(session, "ModerationReview");
  const catalog = can(session, "CatalogManage");
  return (
    <Screen title="Araç ve fotoğraf doğrulama" subtitle="Yapay zekâ tahminleri ve katalog eşleşmeleri ayrı incelenir.">
      {review ? <><VerificationList admin /><PhotoContributions /></> : null}
      {catalog ? <><CatalogChanges /><ManufacturerRecords /></> : null}
      {review ? <PhotoReports /> : null}
      {can(session, "AuditRead") ? <AuditLog /> : null}
    </Screen>
  );
}
