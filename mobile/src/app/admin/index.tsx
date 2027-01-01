import { t as _t, ui as _ui } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { ChevronRight,Activity,ChartColumn,CircleAlert,CreditCard,History,Languages,Megaphone,MessagesSquare,PackageSearch,ScanLine,Search,Settings,ShieldCheck,UserCog,Users,Wrench} from "lucide-react-native";
import React, {useState} from "react";
import type { Row as Data } from "@/lib/api";
import { can, useApp, useColors, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { seesMissing } from "@/screens/missing";
import { seesProblems } from "@/screens/problems";
import { seesScans } from "@/screens/scans";
import { Badge, Panel, Resource, Row, Screen, SearchBox, T, Tap } from "@/ui/kit";

const adminIcons:Record<string,typeof Settings>={"/admin/review":ShieldCheck,"/admin/missing":PackageSearch,"/admin/users":Users,"/admin/plans":CreditCard,"/admin/ads":Megaphone,"/admin/scan-rules":ScanLine,"/admin/analytics":ChartColumn,"/admin/site":Settings,"/admin/localization":Languages,"/admin/seo":Search,"/admin/diagnostics":Activity,"/admin/admins":UserCog,"/admin/moderation":MessagesSquare,"/admin/problems":CircleAlert,"/admin/scans":History};
export default function AdminHome() {
  useHCTranslation(["common"]);

  const [find,setFind]=useState("");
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
      <SearchBox label={_t("feedback.searchAdmin")} placeholder={_t("feedback.searchAdmin")} value={find} onChange={setFind}/>
      {items.filter(([,title])=>_ui(title).toLocaleLowerCase().includes(find.toLocaleLowerCase())).map(([to,title])=>{
       const Icon=adminIcons[to]||Settings;
       return <Tap key={to} label={_ui(title)} onPress={()=>router.push(to as Href)}><Panel style={{paddingVertical:10,paddingHorizontal:12,minHeight:56,justifyContent:"center"}}><Row gap={10}><Icon size={20} color={c.accentText}/><T style={{flex:1,fontSize:15}}>{_ui(title)}</T>{waiting[to]?<Badge text={_t("m_abc88c3a",{p0:waiting[to]})} tone="accent"/>:null}<ChevronRight size={18} color={c.muted}/></Row></Panel></Tap>;
      })}
    </Screen>
  );
}
