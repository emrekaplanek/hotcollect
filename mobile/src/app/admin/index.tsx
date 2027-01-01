import { t as _t, ui as _ui } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import React from "react";
import type { Row as Data } from "@/lib/api";
import { can, useApp, useColors, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { seesMissing } from "@/screens/missing";
import { seesProblems } from "@/screens/problems";
import { seesScans } from "@/screens/scans";
import { Badge, Panel, Resource, Row, Screen, T, Tap } from "@/ui/kit";

export default function AdminHome() {
  useHCTranslation(["common"]);

  const { session, revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const founder = useResource<Data>(session?.owner ? "/access/founder" : null, revision);
  const problems = useResource<Data>(seesProblems(session) ? "/admin/problem-reports" : null, revision);
  const missing = useResource<Data>(seesMissing(session) ? "/admin/catalog/missing-vehicles" : null, revision);
  const waiting: Record<string, number> = { "/admin/problems": Number(problems.data?.total) || 0, "/admin/missing": Number(missing.data?.total) || 0 };
  if (!session?.admin && !session?.moderator && !session?.owner) return <Screen title={_t("m_5cd28fc9")}><T>{_t("m_46b85ff9")}</T></Screen>;
  // Vehicle review also needs the Admin role; moderators only handle the community.
  const items = ([
    ["/admin/review", _t("m_2c492f77"), !!session.admin && can(session, "ModerationReview")],
    ["/admin/missing", _t("m_76fa4895"), seesMissing(session)],
    ["/admin/users", _t("m_c46affef"), can(session, "UsersRead")],
    ["/admin/plans", _t("m_52705067"), !!session.admin && can(session, "PaymentsManage")],
    ["/admin/ads", "Reklamlar", !!session.admin && can(session, "AdsManage")],
    ["/admin/analytics", _t("m_da816351"), !!session.admin && can(session, "SettingsManage")],
    ["/admin/site", _t("m_bad1ced3"), !!session.admin && can(session, "SettingsManage")],
    ["/admin/localization", _t("localization.title"), !!session.admin && can(session, "SettingsManage")],
    ["/admin/seo", _t("m_4a154386"), !!session.admin && can(session, "SettingsManage")],
    ["/admin/scan-rules", _t("m_8580c6b7"), !!session.admin && can(session, "CreditsManage")],
    ["/admin/diagnostics", _t("m_d65075ad"), !!session.admin && (can(session, "AdsManage") || can(session, "SettingsManage"))],
    ["/admin/admins", "Adminler", can(session, "AdminsRead")],
    ["/admin/moderation", _t("m_364a1dfb"), can(session, "ModerationReview")],
    ["/admin/problems", _t("m_9bc6f45e"), seesProblems(session)],
    ["/admin/scans", _t("m_935d8705"), seesScans(session)],
  ] as [string, string, boolean][]).filter(([, , open]) => open);
  return (
    <Screen title={_t("m_5cd28fc9")}>
      {session.owner ? (
        <Resource state={founder} rows={1}>
          {(d) => (
            <Panel>
              <T kind="strong">{d.pinned && d.identity?.current_identity && d.identity?.verified ? _t("m_c255fc75") : _t("m_597e585b")}</T>
              {d.identity?.pinned_at ? <T kind="small">{_t("m_680cd4ed")}{" "}{moment(d.identity.pinned_at)}</T> : null}
            </Panel>
          )}
        </Resource>
      ) : null}
      {items.map(([to, title]) => <Tap key={to} label={title} onPress={() => router.push(to as Href)}><Panel><Row><T kind="h3" style={{ flex: 1 }}>{_ui(title)}</T>{waiting[to] ? <Badge text={_t("m_abc88c3a", {p0: waiting[to]})} tone="accent" /> : null}<ChevronRight size={20} color={c.muted} /></Row></Panel></Tap>)}
    </Screen>
  );
}
