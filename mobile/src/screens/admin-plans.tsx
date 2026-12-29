import React, { useState } from "react";
import { View } from "react-native";
import { API_URL } from "@/lib/config";
import { request, type Row as Data } from "@/lib/api";
import { can, useApp, useColors, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, Field, Panel, Resource, Row, Screen, T, Toggle } from "@/ui/kit";
import { Disclosure } from "./saved-filters";

const n = (v: unknown) => Number(v || 0).toLocaleString("tr-TR");
const read = (o: any, path: string): any => path.split(".").reduce((v, k) => v?.[k], o);
const write = (o: any, path: string, value: unknown): any => {
  const [head, ...rest] = path.split(".");
  return { ...o, [head]: rest.length ? write(o?.[head] ?? {}, rest.join("."), value) : value };
};
const platforms: Record<string, string> = { web: "Web", ios: "iPhone", android: "Android" };
const placements: Record<string, string> = { catalog: "Katalog", detail: "Araç detayı", collection: "Koleksiyon", scan: "Tarama sonucu" };
const sources: Record<string, string> = { iyzico: "Web (iyzico)", apple: "App Store", google: "Google Play", admin: "Yönetici açtı" };

export const Stats = ({ items }: { items: [string, React.ReactNode][] }) => (
  <Row wrap gap={0}>{items.map(([label, value]) => <View key={label} accessible style={{ width: "50%", paddingVertical: 6, paddingRight: 8 }}><T kind="small">{label}</T><T kind="strong">{value}</T></View>)}</Row>
);
export function MemberSummary() {
  const { revision } = useApp();
  const state = useResource<Data>("/access/summary", revision);
  return (
    <Resource state={state} rows={1}>
      {(d) => <Panel><Stats items={[["Toplam üye", n(d.members)], ["Pro", n(d.pro)], ["Standart", n(d.standard)], ["AI hakkı biten", n(d.used_up)], ["Toplam AI taraması", n(d.ai_scans)], ["Son 7 gün aktif", n(d.active_7)], ["Son 30 gün aktif", n(d.active_30)], ["Son 30 gün katılan", n(d.joined_30)]]} /></Panel>}
    </Resource>
  );
}

type Tools = { field: (name: string, label: string, more?: { hint?: string; placeholder?: string; secret?: boolean }) => React.ReactElement; toggle: (name: string, label: string, hint?: string) => React.ReactElement };
/** One settings record. A save carries the version it was read with, so two administrators cannot overwrite each other. */
function SettingsForm({ path, stored, numbers = [], children }: { path: string; stored: Data; numbers?: string[]; children: (tools: Tools) => React.ReactNode }) {
  const { act, busy, notify } = useApp();
  const [value, setValue] = useState<Data>(stored.value);
  const set = (name: string, next: unknown) => setValue((old) => write(old, name, next));
  const save = () => {
    let ready = value;
    for (const name of numbers) {
      const number = Number(String(read(value, name) ?? "").trim().replace(",", ".") || NaN);
      if (!Number.isFinite(number)) return notify("Sayı alanlarını kontrol et.");
      ready = write(ready, name, number);
    }
    void act(() => request(path, { value: ready, version: stored.version }, "PUT"), "Ayarlar kaydedildi.");
  };
  return (
    <>
      {children({
        field: (name, label, { secret, ...more } = {}) => (
          <Field key={name} label={label} {...more} value={String(read(value, name) ?? "")} onChangeText={(v) => set(name, v)} autoCapitalize="none" autoCorrect={false} autoComplete="off"
            secureTextEntry={secret} keyboardType={numbers.includes(name) ? "decimal-pad" : "default"} />
        ),
        toggle: (name, label, hint) => <Toggle key={name} label={label} hint={hint} value={!!read(value, name)} onChange={(v) => set(name, v)} />,
      })}
      <Button kind="primary" title="Kaydet" loading={busy} onPress={save} />
      {stored.updatedAt ? <T kind="small">Son değişiklik: {moment(stored.updatedAt)}</T> : null}
    </>
  );
}
const Denied = ({ title }: { title: string }) => <Screen title={title}><T>Bu alan için yönetici yetkisi gerekir.</T></Screen>;

export function PlansScreen() {
  const { session, revision } = useApp();
  const allowed = !!session?.admin && can(session, "PaymentsManage");
  const pricing = useResource<Data>(allowed ? "/admin/pricing" : null, revision);
  const payments = useResource<Data>(allowed ? "/admin/payments" : null, revision);
  if (!allowed) return <Denied title="Üyelik ve ödeme" />;
  return (
    <Screen title="Üyelik ve ödeme">
      <Panel>
        <T kind="h2">Pro üyelikler</T>
        <Resource state={payments} rows={1}>
          {({ subscriptions }) => subscriptions.length ? subscriptions.map((s: Data) => (
            <View key={s.source}>
              <T kind="h3">{sources[s.source]}</T>
              <Stats items={[["Aktif", n(s.active)], ["Yenilemesi açık", n(s.renewing)], ["30 günde biten", n(s.ending_30)], ["Yıllık tutar", "₺" + n(s.yearly)]]} />
            </View>
          )) : <T kind="muted">Henüz Pro üyelik yok. Admin hesapları burada sayılmaz.</T>}
        </Resource>
      </Panel>
      <Panel>
        <T kind="h2">Fiyat</T>
        <Resource state={pricing}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/pricing" stored={d} numbers={["amount", "listAmount"]}>
              {({ field, toggle }) => (
                <>
                  {field("amount", "Yıllık Pro fiyatı (TL)")}
                  {field("listAmount", "Normal fiyat (TL)", { hint: "İndirim yüzdesi bu iki fiyattan hesaplanır." })}
                  {field("termsUrl", "Satış sözleşmesi adresi", { placeholder: "https://" })}
                  {field("privacyUrl", "Gizlilik politikası adresi", { placeholder: "https://" })}
                  {toggle("showOldPrice", "Normal fiyatı üstü çizili göster", "Bunu yalnız Pro gerçekten normal fiyattan satıldıysa aç. Uygulanmamış bir fiyatı üstü çizili göstermek yasak. Kapalıyken \"Lansman indirimi\" yazar.")}
                  <T kind="small">Buradaki fiyat yalnız gösterilir; iyzico, App Store ve Google Play fiyatlarını kendi panellerinde ayrıca değiştir.</T>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <Panel>
        <T kind="h2">Ödeme bağlantıları</T>
        <T kind="muted">Banka ve mağaza hesapların açılınca doldur. Gizli anahtarlar şifrelenerek saklanır ve bir daha gösterilmez; alanı boş bırakırsan kayıtlı anahtar korunur.</T>
        <Resource state={payments}>
          {({ settings: d }) => (
            <SettingsForm key={d.version} path="/admin/payments" stored={d}>
              {({ field, toggle }) => {
                const secret = (name: string, label: string) => field(name, label, { secret: true, placeholder: d.saved[name.split(".")[1]] ? "Kayıtlı · değiştirmek için yaz" : "Henüz girilmedi" });
                return (
                  <>
                    <T kind="h3">Web · iyzico</T>
                    {toggle("iyzico.enabled", "Web ödemesi açık")}
                    {toggle("iyzico.sandbox", "Deneme ortamı", "Açıkken yalnız adminler ödeme yapabilir.")}
                    {secret("iyzico.apiKey", "API anahtarı")}
                    {secret("iyzico.secretKey", "Gizli anahtar")}
                    {field("iyzico.planCode", "Ödeme planı kodu", { hint: "iyzico panelinde yıllık abonelik planı oluşturunca verilir." })}
                    <T kind="small" selectable>Bildirim adresi: {API_URL}/webhooks/iyzico</T>
                    <T kind="h3">iPhone · App Store</T>
                    {toggle("apple.enabled", "App Store ödemesi açık")}
                    {field("apple.bundleId", "Paket kimliği")}
                    {field("apple.productId", "Abonelik ürün kimliği")}
                    <T kind="small" selectable>Bildirim adresi (V2): {API_URL}/webhooks/apple</T>
                    <T kind="h3">Android · Google Play</T>
                    {toggle("google.enabled", "Google Play ödemesi açık")}
                    {field("google.packageName", "Paket adı")}
                    {field("google.productId", "Abonelik ürün kimliği")}
                    {secret("google.serviceAccount", "Hizmet hesabı (JSON dosyasının tamamı)")}
                    <T kind="small" selectable>Bildirim adresi: {API_URL}/webhooks/google</T>
                  </>
                );
              }}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
    </Screen>
  );
}

export function AdsScreen() {
  const { session, revision } = useApp();
  const allowed = !!session?.admin && can(session, "AdsManage");
  const state = useResource<Data>(allowed ? "/admin/ads" : null, revision);
  if (!allowed) return <Denied title="Reklamlar" />;
  return (
    <Screen title="Reklamlar" subtitle="Yalnız Standart üyeler reklam görür. Pro üyelere gösterilmez.">
      <Resource state={state}>
        {(d) => (
          <>
            <AdStats days={d.days} places={d.places} />
            <Panel>
              <T kind="h2">Reklam ayarları</T>
              <SettingsForm key={d.version} path="/admin/ads" stored={d} numbers={["everyScans", "minMinutes", "perDay"]}>
                {({ field, toggle }) => (
                  <>
                    {toggle("enabled", "Reklamlar açık")}
                    {toggle("testMode", "Deneme modu", "Telefonda Google'ın örnek reklamları, webde boş bir kutu görünür ve istatistik tutulmaz. Kendi gerçek reklamlarına tıklama; Google hesabı kapatabilir.")}
                    <T kind="h3">Nerede görünsün?</T>
                    {Object.entries(placements).map(([key, label]) => toggle(key, label))}
                    <T kind="small">Kamera, yönetim, ayar ve fiyatlandırma ekranlarında hiç reklam çıkmaz.</T>
                    <T kind="h3">Tam ekran reklam sıklığı (telefon)</T>
                    {field("everyScans", "Kaç taramada bir?", { hint: "0 yazarsan tam ekran reklam kapanır." })}
                    {field("minMinutes", "İki reklam arası en az (dakika)")}
                    {field("perDay", "Bir günde en çok")}
                    <T kind="h3">Web · AdSense</T>
                    {field("web.clientId", "Yayıncı kimliği", { placeholder: "ca-pub-…" })}
                    {field("web.slot", "Reklam birimi numarası")}
                    {[["android", "Android · AdMob"], ["ios", "iPhone · AdMob"]].map(([key, label]) => (
                      <React.Fragment key={key}>
                        <T kind="h3">{label}</T>
                        {field(key + ".appId", "Uygulama kimliği", { placeholder: "ca-app-pub-…~…", hint: "Telefon uygulaması hazırlanırken de girilmesi gerekir." })}
                        {field(key + ".banner", "Banner birimi", { placeholder: "ca-app-pub-…/…" })}
                        {field(key + ".interstitial", "Tam ekran birimi", { placeholder: "ca-app-pub-…/…" })}
                      </React.Fragment>
                    ))}
                  </>
                )}
              </SettingsForm>
            </Panel>
          </>
        )}
      </Resource>
    </Screen>
  );
}
function AdStats({ days, places }: { days: Data[]; places: Data[] }) {
  const c = useColors();
  const shown = days.reduce((sum, d) => sum + d.impressions, 0);
  const clicks = days.reduce((sum, d) => sum + d.clicks, 0);
  const top = Math.max(1, ...days.map((d) => d.impressions));
  const date = (v: string) => new Date(v).toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
  const rate = (a: number, b: number) => (b ? "%" + ((a / b) * 100).toLocaleString("tr-TR", { maximumFractionDigits: 2 }) : "–");
  return (
    <Panel>
      <T kind="h2">Son 30 gün</T>
      <Stats items={[["Gösterim", n(shown)], ["Tıklama", n(clicks)], ["Tıklama oranı", rate(clicks, shown)]]} />
      {shown ? (
        <>
          <T kind="small">Günlük gösterim · en yüksek gün: {n(top)}</T>
          <View accessible accessibilityLabel={`Günlük gösterim grafiği, en yüksek gün ${n(top)}`} style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 96 }}>
            {days.map((d) => <View key={d.day} style={{ flex: 1, height: `${(d.impressions / top) * 100}%`, minHeight: d.impressions ? 2 : 0, backgroundColor: c.accent, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />)}
          </View>
          <Row style={{ justifyContent: "space-between" }}><T kind="small">{date(days[0].day)}</T><T kind="small">{date(days[days.length - 1].day)}</T></Row>
          <Disclosure title="Günlük tablo">{days.filter((d) => d.impressions || d.clicks).map((d) => <T key={d.day}>{date(d.day)}: {n(d.impressions)} gösterim, {n(d.clicks)} tıklama</T>)}</Disclosure>
          <T kind="h3">Yerlere göre</T>
          {places.map((p) => <T key={p.platform + p.placement}>{platforms[p.platform]} · {placements[p.placement]}: {n(p.impressions)} gösterim, {n(p.clicks)} tıklama, {rate(p.clicks, p.impressions)}</T>)}
        </>
      ) : <T kind="muted">Henüz gerçek reklam gösterimi yok.</T>}
      <T kind="small">Bu sayılar uygulamanın kendi sayımıdır. Kazanç ve kesin rakamlar AdMob ve AdSense hesaplarındadır.</T>
    </Panel>
  );
}
