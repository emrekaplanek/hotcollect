import { getCulture } from '../lib/locale-core';
import { t as _t, ui as _ui } from "../lib/locale-core";
import { LanguagePicker, useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { PRO_AND_ADS_HIDDEN } from "@/lib/config";
import { can, useApp, useColors, useResource } from "@/lib/state";
import { day, statuses } from "@/lib/tools";
import { ProfileSettings } from "@/screens/profile-settings";
import { LegalLinks } from "@/screens/legal";
import { ConvertPoints } from "@/screens/pro-offer";
import { DeleteAccount } from "@/screens/delete-account";
import { Disclosure } from "@/screens/saved-filters";
import { Sessions } from "@/screens/sessions";
import { AccountStanding } from "@/screens/standing";
import { PointsBadge } from "@/screens/topbar";
import { Badge, Button, confirm, opts, Panel, Resource, Row, Screen, Select, Steps, T, Tap } from "@/ui/kit";
import type { ThemeChoice } from "@/ui/theme";

const megabytes = (bytes: number) => (bytes / 1048576).toLocaleString(getCulture(), { maximumFractionDigits: 1 });
export default function Settings() {
  useHCTranslation(["common"]);

  const { session, pro, theme, setTheme, act, busy, revision, signOut } = useApp();
  const router = useRouter();
  const colors=useColors();
  const [page, setPage] = useState(1);
  const points = useResource<Data>("/hot-points", revision);
  const history = useResource<Data>(`/hot-points/history?page=${page}`, revision);
  const photos = useResource<Data[]>("/my-photos", revision);
  const storage = useResource<Data>("/photo-storage", revision);
  const links = ([
    ["/pro", pro ? _t("m_9fa27f50") : _t("m_44097489"), !PRO_AND_ADS_HIDDEN], ["/garage-settings", _t("m_81252655"), true], ["/community", "Topluluk", true], ["/admin/moderation", _t("m_364a1dfb"), can(session, "ModerationReview")], ["/lists", _t("m_9d8bad15"), true], ["/stats", _t("m_d48d5222"), true],
    ["/scans", _t("m_d7c3851e"), true], ["/requests", _t("m_96df701a"), true], ["/notifications", "Bildirimler", true], ["/help", _t("m_570d662f"), true], ["/admin", _t("m_5cd28fc9"), !!(session?.admin || session?.moderator)],
  ] as [string, string, boolean][]).filter(([, , show]) => show);
  return (
    <Screen title={_t("m_0b8427a5")} subtitle={session?.name ?? undefined}>
      {session?.email ? <T kind="small">{session.email}</T> : null}
      {session?.admin ? <Badge text={_t("m_2e1ce3ba")} tone="accent" /> : null}
      <AccountStanding />
      <Panel><T kind="h3">{getCulture()==="tr-TR"?"Dil":"Language"}</T><LanguagePicker color={colors.text} borderColor={colors.line} backgroundColor={colors.surface}/></Panel>
      <Panel>
        <Resource state={points} rows={1}>{(d) => <Row><PointsBadge total={d.total} /><T kind="strong">{_t("m_45bb9cd2")}</T></Row>}</Resource>
        <T>{_t("m_92575f0e")}</T>
        <ConvertPoints />
        <Button kind="link" title={_t("m_0f2dd3dd")} onPress={() => router.push("/help")} style={{ alignSelf: "flex-start" }} />
        <Disclosure title={_t("m_71caa06e")}>
          <Resource state={history} rows={1}>
            {(d) => (
              <>
                {d.items?.length ? d.items.map((e: Data, i: number) => <Tap key={i} label={_t("m_7efdc923", {p0: e.title, p1: e.points})} disabled={!e.variant_id} onPress={() => router.push(`/vehicle/${e.variant_id}`)} style={{ minHeight: 44, justifyContent: "center" }}><T>{e.title}</T><T kind="small">{e.points > 0 ? "+" : ""}{e.points}{" "}{_t("m_73a19653")}{" "}{day(e.created_at)}</T></Tap>)
                  : <T kind="muted">{_t("m_0420de3b")}</T>}
                <Steps page={page} setPage={setPage} more={!!d.hasMore} />
              </>
            )}
          </Resource>
        </Disclosure>
      </Panel>
      <Panel>
        <T kind="h2">{_t("m_2059a0db")}</T>
        <Select label={_t("m_494e229c")} options={opts([["system", _t("m_915e43b4")], ["light", _t("m_af7076f2")], ["dark", _t("m_5e449606")]])} value={theme} onChange={(v) => setTheme(v as ThemeChoice)} />
      </Panel>
      <Disclosure title={_t("m_59066073")}>{links.map(([to, title]) => <Button key={to} title={title} onPress={() => router.push(to as Href)} />)}</Disclosure>
      <ProfileSettings />
      <Sessions />
      <T kind="h2">{_t("m_2f43b85c")}</T>
      {Number(storage.data?.limit) > 0 ? <T kind="muted">{_t("m_d4712d68")}{" "}{megabytes(storage.data!.used)} / {megabytes(storage.data!.limit)}{" "}{_t("m_1aaf28ac")}</T> : null}
      <Resource state={photos} rows={1}>
        {(rows) => rows.length ? rows.map((p) => (
          <Panel key={p.id}>
            <T kind="strong">{statuses[p.status] || p.status}</T>
            <T kind="muted">{p.consent ? _t("m_a6af6cf8") : _t("m_08d0bbef")}</T>
            <Row wrap>
              <Button compact title={_t("m_44862288")} onPress={() => router.push(`/vehicle/${p.variant_id}`)} />
              {p.status !== "Removed" ? <Button compact kind="danger" title={_t("m_1afa2eb0")} disabled={busy} onPress={() => confirm(_t("m_528fa0c4"), _t("m_d15db56f"), _t("m_40bc51c7"), () => void act(() => request("/photos/" + p.id, undefined, "DELETE"), _t("m_6b2c9f3c")))} /> : null}
            </Row>
          </Panel>
        )) : <T kind="muted">{_t("m_4d442b0a")}</T>}
      </Resource>
      <Panel>
        <T kind="h2">{_t("m_ed882915")}</T>
        <T>{_t("m_6fcdba52")}</T>
        <T>{session?.mock ? _t("m_dc7dd983") : _t("m_8c73b449")}</T>
        <Button title={_t("m_cbd1e11b")} disabled={busy} onPress={() => confirm(_t("m_3f63247b"), _t("m_6490bc5a"), _t("m_3f63247b"), () => void signOut())} />
        <LegalLinks />
        <DeleteAccount />
      </Panel>
    </Screen>
  );
}
