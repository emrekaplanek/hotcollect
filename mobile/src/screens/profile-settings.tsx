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
  username: d.username || "", slug: d.slug || "", displayName: d.display_name || "", name: d.name || "Garajım", bio: d.bio || "", tags: d.tags || "", public: d.public ?? true,
  showCounts: d.show_counts || false, showRarity: d.show_rarity || false, showSpending: d.show_spending || false, rankSpending: d.rank_spending || false, shareActivity: d.share_activity || false,
  commentsEnabled: d.comments_enabled || false, socialNotifications: d.social_notifications ?? true, notificationPreferences: d.notification_preferences || {}, featured: d.featured || [],
  showCollection: d.show_collection ?? false, showLists: d.show_lists ?? true, shareCollection: d.share_collection ?? false, searchVisible: d.search_visible ?? false, version: d.version || 0,
});
export function ProfileSettings() {
  const { revision } = useApp();
  const state = useResource<Data>("/community/mine", revision);
  return <Resource state={state}>{(d) => <><Form key={d.version || 0} data={d} /><Blocked /><ListSharing data={d} /></>}</Resource>;
}
function Form({ data }: { data: Data }) {
  const { act, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const [form, set] = useState<Data>(() => profileForm(data));
  const [sheet, setSheet] = useState<"" | "pick" | "preview">("");
  const change = (patch: Data) => set((old) => ({ ...old, ...patch }));
  return (
    <>
      <Panel>
        <T kind="h2">Profil ve paylaşım</T>
        <T kind="muted">Profilini kimlerin göreceğini seç. Koleksiyonun özel, garajların seçtiğin araçlardan oluşur.</T>
        <Field label="Görünen ad" maxLength={60} value={form.displayName} onChangeText={(displayName) => change({ displayName })} />
        <Field label="Kullanıcı adı" maxLength={40} autoCapitalize="none" autoCorrect={false} value={form.username} onChangeText={(username) => change({ username })} hint="Benzersiz @kullanıcı adın. Görünen adın ise kartlarda yazan isimdir." />
        <Field label="Kısa açıklama" multiline maxLength={500} value={form.bio} onChangeText={(bio) => change({ bio })} />
        <Field label="Temalar / etiketler" maxLength={160} value={form.tags} onChangeText={(tags) => change({ tags })} />
        <T kind="h3">Profil görünürlüğü</T>
        {([[true, "Herkese açık", "Diğer koleksiyoncular profilini ve açık garajlarını keşfedebilir."], [false, "Özel", "Profilin keşifte ve herkese açık bağlantıda görünmez."]] as const).map(([value, title, hint]) => (
          <Tap key={title} label={`${title}${form.public === value ? ", seçili" : ""}. ${hint}`} onPress={() => change({ public: value })} style={{ borderWidth: form.public === value ? 2 : 1, borderColor: form.public === value ? c.accent : c.line, borderRadius: radius.m, padding: 12, gap: 2 }}>
            <T kind="strong">{title}</T><T kind="small">{hint}</T>
          </Tap>
        ))}
        <T kind="h3">Profilde görünen bölümler</T>
        <Toggle label="Koleksiyonumu profilimde göster" value={form.showCollection} onChange={(showCollection) => change({ showCollection })} />
        <Toggle label="Paylaştığım listeleri profilimde göster" value={form.showLists} onChange={(showLists) => change({ showLists })} />
        <T kind="small">Koleksiyon bölümünde yalnız araçların katalog bilgileri görünür; fiyat, not ve tarih paylaşılmaz.</T>
        <T kind="h3">HotCollect dışında</T>
        <Toggle label="Koleksiyonumun herkese açık bir sayfası olsun" value={form.shareCollection} disabled={!form.public} onChange={(shareCollection) => change({ shareCollection })} />
        <Toggle label="Profilim arama motorlarında çıkabilsin" value={form.searchVisible} disabled={!form.public} onChange={(searchVisible) => change({ searchVisible })} />
        <T kind="small">Koleksiyon sayfanı bağlantıyı bilen herkes üye olmadan görebilir: adın, kısa açıklaman ve araçların. Fiyat, not ve kopya bilgileri yer almaz. İkisi de yalnız profilin herkese açıkken çalışır; kapatınca sayfa hemen kapanır, arama motorlarının listesinden silinmesi zaman alabilir.</T>
        {data.public && data.share_collection ? <Button title="Koleksiyon sayfanı paylaş" onPress={() => void shareLink(`/tr/collectors/${data.username}`)} /> : null}
        <T kind="h3">Paylaşım tercihleri</T>
        {sharing.map(([key, label]) => <Toggle key={key} label={label} value={form[key]} onChange={(on) => change({ [key]: on, ...(key === "showSpending" && !on ? { rankSpending: false } : {}) })} />)}
        <Disclosure title="Bildirim türleri">
          {notices.map(([key, label]) => <Toggle key={key} label={label} value={form.notificationPreferences[key] ?? true} disabled={!form.socialNotifications} onChange={(on) => change({ notificationPreferences: { ...form.notificationPreferences, [key]: on } })} />)}
        </Disclosure>
        <Button title={`Vitrin araçlarını seç · ${form.featured.length}/6`} onPress={() => setSheet("pick")} />
        <Row>
          <Button title="Önizle" onPress={() => setSheet("preview")} style={{ flex: 1 }} />
          <Button kind="primary" title="Tercihleri kaydet" loading={busy} disabled={!form.displayName.trim()} style={{ flex: 1 }} onPress={() => void act(() => request("/community/mine", form, "PUT"), "Profil ayarların kaydedildi.")} />
        </Row>
      </Panel>
      {data.public && data.username ? (
        <Panel>
          <T kind="h3">Kalıcı profil bağlantın</T>
          <T selectable>{`${API_URL}/u/${data.username}`}</T>
          <Row>
            <Button title="Bağlantıyı paylaş" onPress={() => void shareLink(`/u/${data.username}`)} style={{ flex: 1 }} />
            <Button title="Profili görüntüle" onPress={() => router.push(profileRoute(data.username))} style={{ flex: 1 }} />
          </Row>
        </Panel>
      ) : null}
      {sheet === "pick" ? <CollectionPicker title="Vitrin araçlarını seç" hint="Profil kartında gösterilecek en fazla 6 araç seç. Seçimin, tercihleri kaydettiğinde uygulanır." initial={form.featured} max={6} allowEmpty action="Seçimi Kullan" close={() => setSheet("")} done={(featured) => (change({ featured }), true)} /> : null}
      {sheet === "preview" ? (
        <Sheet title="Ziyaretçinin göreceği bilgiler" close={() => setSheet("")}>
          <View><T kind="h2">{form.displayName}</T><T kind="strong">@{form.username}</T></View>
          {form.bio ? <T>{form.bio}</T> : null}
          <T kind="muted">{`${API_URL}/u/${form.username}`}</T>
          {sharing.filter(([k]) => ["showCounts", "showRarity", "showSpending"].includes(k) && form[k]).map(([k, label]) => <T key={k}>• {label}</T>)}
          <T kind="muted">Notlar, tekil alış fiyatları ve kişisel fotoğraflar paylaşılmaz.</T>
        </Sheet>
      ) : null}
    </>
  );
}
function Blocked() {
  const { revision, act, busy } = useApp();
  const state = useResource<Data[]>("/community/blocks", revision);
  return (
    <Disclosure title="Engellediğim hesaplar">
      <Resource state={state} rows={1}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">Engellediğin hesap yok.</T> : null}
            {items.map((b) => <Row key={b.public_id}><T style={{ flex: 1 }}>{b.name}</T><Button compact title="Engeli kaldır" label={`${b.name} engelini kaldır`} disabled={busy} onPress={() => void act(() => request(`/community/garages/${b.public_id}/block`, { active: false }, "PUT"), "Engel kaldırıldı.")} /></Row>)}
          </>
        )}
      </Resource>
    </Disclosure>
  );
}
function ListSharing({ data }: { data: Data }) {
  const { lists, act, busy, revision } = useApp();
  const spaces = useResource<Data>("/community/spaces?page=1", revision);
  return (
    <Panel>
      <T kind="h2">Liste paylaşımı</T>
      <T kind="muted">Açtığın listeler profilinde görünür. İstersen bir garajına da bağlayabilirsin.</T>
      {lists.map((l) => {
        const shared = data.public_lists?.find((x: Data) => x.id === l.id);
        return (
          <View key={l.id} style={{ gap: 6 }}>
            <Toggle label={l.name} hint={shared?.public ? "Herkese açık" : "Özel"} disabled={busy} value={!!shared?.public} onChange={(on) => void act(() => request("/community/lists/" + l.id, { public: on }, "PUT"), on ? "Liste herkese açıldı." : "Liste özel yapıldı.")} />
            <Select label={`${l.name} garajı`} hideLabel disabled={busy} value={shared?.space_id ?? ""} options={[{ value: "", label: "Garaja bağlama" }, ...(spaces.data?.items ?? []).map((s: Data) => ({ value: s.id, label: s.name }))]}
              onChange={(space) => void act(() => request(`/community/lists/${l.id}/space`, { space: space || null }, "PUT"), "Liste bağlantısı kaydedildi.")} />
          </View>
        );
      })}
    </Panel>
  );
}
