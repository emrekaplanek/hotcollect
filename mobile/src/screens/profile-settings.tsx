import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import React, { useState } from "react";
import { View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useApp, useColors, useResource } from "@/lib/state";
import { CollectionPicker } from "@/ui/forms";
import { Button, Field, Panel, Resource, Row, Select, Sheet, T, Tap, Toggle } from "@/ui/kit";
import { radius } from "@/ui/theme";
import { Disclosure } from "./saved-filters";
import { shareLink } from "./share";
import { profileRoute } from "./social";

const sharing: [string, string][] = [
  ["showCounts", "Fiziksel araç adedimi göster"], ["showRarity", "Nadir araç özetimi göster"], ["showSpending", "Para birimine göre kayıtlı alış toplamımı göster"],
  ["rankSpending", "Kayıtlı alış toplamı sıralamasına katıl"], ["commentsEnabled", "Garaj yorumlarını aç"], ["socialNotifications", "Topluluk bildirimlerini al"],
];
const notices: [string, string][] = [["social", "Beğeni ve takip"], ["responses", "Yorum ve yanıtlar"], ["moderation", "Moderasyon ve içerik itirazları"], ["account", "Hesap durumu ve itiraz sonuçları"]];
/** The backend replaces the whole profile, so every field is sent back, also the ones without a control. */
export const profileForm = (d: Data) => ({
  username: d.username || "", slug: d.slug || "", displayName: d.display_name || "", name: d.name || _t("m_ba4834ec"), bio: d.bio || "", tags: d.tags || "", public: d.public ?? true,
  showCounts: d.show_counts || false, showRarity: d.show_rarity || false, showSpending: d.show_spending || false, rankSpending: d.rank_spending || false, shareActivity: d.share_activity || false,
  commentsEnabled: d.comments_enabled || false, socialNotifications: d.social_notifications ?? true, notificationPreferences: d.notification_preferences || {}, featured: d.featured || [],
  showCollection: d.show_collection ?? false, showLists: d.show_lists ?? true, shareCollection: d.share_collection ?? false, searchVisible: d.search_visible ?? false, version: d.version || 0,
});
export function ProfileSettings() {
  useHCTranslation(["common","profilesettings"]);

  const { revision } = useApp();
  const state = useResource<Data>("/community/mine", revision);
  return <Resource state={state}>{(d) => <><Form key={d.version || 0} data={d} /><Blocked /><ListSharing data={d} /></>}</Resource>;
}
function Form({ data }: { data: Data }) {
  useHCTranslation(["common","profilesettings"]);

  const { act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const [form, set] = useState<Data>(() => profileForm(data));
  const [sheet, setSheet] = useState<"" | "pick" | "preview">("");
  const change = (patch: Data) => set((old) => ({ ...old, ...patch }));
  return (
    <>
      <Panel>
        <T kind="h2">{_t("m_eaefeddc")}</T>
        <T kind="muted">{_t("m_2b559262")}</T>
        <Field label={_t("m_c66a0ce4")} maxLength={60} value={form.displayName} onChangeText={(displayName) => change({ displayName })} />
        <Field label={_t("m_d474d015")} maxLength={40} autoCapitalize="none" autoCorrect={false} value={form.username} onChangeText={(username) => change({ username })} hint={_t("m_12817b3a")} />
        <Field label={_t("m_778f5406")} multiline maxLength={500} value={form.bio} onChangeText={(bio) => change({ bio })} />
        <Field label={_t("m_94b31695")} maxLength={160} value={form.tags} onChangeText={(tags) => change({ tags })} />
        <T kind="h3">{_t("m_60878359")}</T>
        {([[true, _t("m_72f08188"), _t("m_38a91f0f")], [false, _t("m_406ad718"), _t("m_3aa864dd")]] as const).map(([value, title, hint]) => (
          <Tap key={title} label={_t("m_8425e7c6", {p0: title, p1: form.public === value ? _t("m_edde88c2") : "", p2: hint})} onPress={() => change({ public: value })} style={{ borderWidth: form.public === value ? 2 : 1, borderColor: form.public === value ? c.accent : c.line, borderRadius: radius.m, padding: 12, gap: 2 }}>
            <T kind="strong">{title}</T><T kind="small">{_ui(hint)}</T>
          </Tap>
        ))}
        <T kind="h3">{_t("m_fd4a9ffa")}</T>
        <Toggle label={_t("m_0778dbe2")} value={form.showCollection} onChange={(showCollection) => change({ showCollection })} />
        <Toggle label={_t("m_31e42b8e")} value={form.showLists} onChange={(showLists) => change({ showLists })} />
        <T kind="small">{_t("m_a3b0fac1")}</T>
        <T kind="h3">{_t("m_6a2ae5c6")}</T>
        <Toggle label={_t("m_cda94075")} value={form.shareCollection} disabled={!form.public} onChange={(shareCollection) => change({ shareCollection })} />
        <Toggle label={_t("m_285cde22")} value={form.searchVisible} disabled={!form.public} onChange={(searchVisible) => change({ searchVisible })} />
        <T kind="small">{_t("m_227a1271")}</T>
        {data.public && data.share_collection ? <Button title={_t("m_486aeb50")} onPress={() => void shareLink(`/tr/collectors/${data.username}`)} /> : null}
        <T kind="h3">{_t("m_19a75464")}</T>
        {sharing.map(([key, label]) => <Toggle key={key} label={_ui(label)} value={form[key]} onChange={(on) => change({ [key]: on, ...(key === "showSpending" && !on ? { rankSpending: false } : {}) })} />)}
        <Disclosure title={_t("m_a744d4a9")}>
          {notices.map(([key, label]) => <Toggle key={key} label={_ui(label)} value={form.notificationPreferences[key] ?? true} disabled={!form.socialNotifications} onChange={(on) => change({ notificationPreferences: { ...form.notificationPreferences, [key]: on } })} />)}
        </Disclosure>
        <Button title={_t("m_4fb8fc84", {p0: form.featured.length})} onPress={() => setSheet("pick")} />
        <Row>
          <Button title={_t("m_480ddda5")} onPress={() => setSheet("preview")} style={{ flex: 1 }} />
          <Button kind="primary" title={_t("m_060e5be2")} loading={busy} disabled={!form.displayName.trim()} style={{ flex: 1 }} onPress={() => void act(() => request("/community/mine", form, "PUT"), _t("m_81112728"))} />
        </Row>
      </Panel>
      {data.public && data.username ? (
        <Panel>
          <T kind="h3">{_t("m_4bab385c")}</T>
          <T selectable>{`${API_URL}/u/${data.username}`}</T>
          <Row>
            <Button title={_t("m_2938f2ed")} onPress={() => void shareLink(`/u/${data.username}`)} style={{ flex: 1 }} />
            <Button title={_t("m_28529d6a")} onPress={() => router.push(profileRoute(data.username))} style={{ flex: 1 }} />
          </Row>
        </Panel>
      ) : null}
      {sheet === "pick" ? <CollectionPicker title={_t("m_66bc12f2")} hint={_t("m_ec7ed5b9")} initial={form.featured} max={6} allowEmpty action={_t("m_9a225bda")} close={() => setSheet("")} done={(featured) => (change({ featured }), true)} /> : null}
      {sheet === "preview" ? (
        <Sheet title={_t("m_b072776c")} close={() => setSheet("")}>
          <View><T kind="h2">{form.displayName}</T><T kind="strong">@{form.username}</T></View>
          {form.bio ? <T>{form.bio}</T> : null}
          <T kind="muted">{`${API_URL}/u/${form.username}`}</T>
          {sharing.filter(([k]) => ["showCounts", "showRarity", "showSpending"].includes(k) && form[k]).map(([k, label]) => <T key={k}>• {_ui(label)}</T>)}
          <T kind="muted">{_t("m_d80119cf")}</T>
        </Sheet>
      ) : null}
    </>
  );
}
function Blocked() {
  useHCTranslation(["common","profilesettings"]);

  const { revision, act, busy } = useApp();
  const state = useResource<Data[]>("/community/blocks", revision);
  return (
    <Disclosure title={_t("m_f0033ff7")}>
      <Resource state={state} rows={1}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">{_t("m_d3111932")}</T> : null}
            {items.map((b) => <Row key={b.public_id}><T style={{ flex: 1 }}>{b.name}</T><Button compact title={_t("m_c5926bb8")} label={_t("m_289fcc4d", {p0: b.name})} disabled={busy} onPress={() => void act(() => request(`/community/garages/${b.public_id}/block`, { active: false }, "PUT"), _t("m_49577c63"))} /></Row>)}
          </>
        )}
      </Resource>
    </Disclosure>
  );
}
function ListSharing({ data }: { data: Data }) {
  useHCTranslation(["common","profilesettings"]);

  const { lists, act, busy, revision } = useApp();
  const spaces = useResource<Data>("/community/spaces?page=1", revision);
  return (
    <Panel>
      <T kind="h2">{_t("m_5e41f1b7")}</T>
      <T kind="muted">{_t("m_5d157c8d")}</T>
      {lists.map((l) => {
        const shared = data.public_lists?.find((x: Data) => x.id === l.id);
        return (
          <View key={l.id} style={{ gap: 6 }}>
            <Toggle label={l.name} hint={shared?.public ? _t("m_72f08188") : _t("m_406ad718")} disabled={busy} value={!!shared?.public} onChange={(on) => void act(() => request("/community/lists/" + l.id, { public: on }, "PUT"), on ? _t("m_9dd033cb") : _t("m_eecaf179"))} />
            <Select label={_t("m_742068ef", {p0: l.name})} hideLabel disabled={busy} value={shared?.space_id ?? ""} options={[{ value: "", label: _t("m_3d00c8ee") }, ...(spaces.data?.items ?? []).map((s: Data) => ({ value: s.id, label: s.name }))]}
              onChange={(space) => void act(() => request(`/community/lists/${l.id}/space`, { space: space || null }, "PUT"), _t("m_8a5539b6"))} />
          </View>
        );
      })}
    </Panel>
  );
}
