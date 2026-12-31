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
  const { session, revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const founder = useResource<Data>(session?.owner ? "/access/founder" : null, revision);
  const problems = useResource<Data>(seesProblems(session) ? "/admin/problem-reports" : null, revision);
  const missing = useResource<Data>(seesMissing(session) ? "/admin/catalog/missing-vehicles" : null, revision);
  const waiting: Record<string, number> = { "/admin/problems": Number(problems.data?.total) || 0, "/admin/missing": Number(missing.data?.total) || 0 };
  if (!session?.admin && !session?.moderator && !session?.owner) return <Screen title="Admin Paneli"><T>Bu alan için yönetici yetkisi gerekir.</T></Screen>;
  // Vehicle review also needs the Admin role; moderators only handle the community.
  const items = ([
    ["/admin/review", "Araç ve fotoğraf doğrulama", !!session.admin && can(session, "ModerationReview")],
    ["/admin/missing", "Eksik araç bildirimleri", seesMissing(session)],
    ["/admin/users", "Kullanıcılar ve planlar", can(session, "UsersRead")],
    ["/admin/plans", "Üyelik ve ödeme", !!session.admin && can(session, "PaymentsManage")],
    ["/admin/ads", "Reklamlar", !!session.admin && can(session, "AdsManage")],
    ["/admin/analytics", "Analytics ve Firebase", !!session.admin && can(session, "SettingsManage")],
    ["/admin/site", "Marka ve hukuki bilgiler", !!session.admin && can(session, "SettingsManage")],
    ["/admin/seo", "Google ve açık sayfalar", !!session.admin && can(session, "SettingsManage")],
    ["/admin/scan-rules", "Tarama hakkı ve Hot Point", !!session.admin && can(session, "CreditsManage")],
    ["/admin/diagnostics", "Reklam ve ölçüm teşhisi", !!session.admin && (can(session, "AdsManage") || can(session, "SettingsManage"))],
    ["/admin/admins", "Adminler", can(session, "AdminsRead")],
    ["/admin/moderation", "Topluluk moderasyonu", can(session, "ModerationReview")],
    ["/admin/problems", "Teknik sorun bildirimleri", seesProblems(session)],
    ["/admin/scans", "Üye taramaları", seesScans(session)],
  ] as [string, string, boolean][]).filter(([, , open]) => open);
  return (
    <Screen title="Admin Paneli">
      {session.owner ? (
        <Resource state={founder} rows={1}>
          {(d) => (
            <Panel>
              <T kind="strong">{d.pinned && d.identity?.current_identity && d.identity?.verified ? "✓ Kurucu kimliği doğrulandı ve korunuyor" : "Kurucu kimliği doğrulanmalı"}</T>
              {d.identity?.pinned_at ? <T kind="small">Kimlik eşleştirme: {moment(d.identity.pinned_at)}</T> : null}
            </Panel>
          )}
        </Resource>
      ) : null}
      {items.map(([to, title]) => <Tap key={to} label={title} onPress={() => router.push(to as Href)}><Panel><Row><T kind="h3" style={{ flex: 1 }}>{title}</T>{waiting[to] ? <Badge text={`${waiting[to]} bekliyor`} tone="accent" /> : null}<ChevronRight size={20} color={c.muted} /></Row></Panel></Tap>)}
    </Screen>
  );
}
