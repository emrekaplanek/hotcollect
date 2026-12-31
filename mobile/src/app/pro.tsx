import * as WebBrowser from "expo-web-browser";
import { Check, Crown } from "lucide-react-native";
import { useLocalSearchParams } from "expo-router";
import React from "react";
import { Platform, View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { manageSubscription, useStore } from "@/lib/store";
import { day } from "@/lib/tools";
import { AiRights, ConvertPoints, useScanLimit } from "@/screens/pro-offer";
import { Badge, Button, Panel, Resource, Row, Screen, T } from "@/ui/kit";

const lira = (v: number) => "₺" + Number(v).toLocaleString("tr-TR", { minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2, maximumFractionDigits: 2 });
const sources: Record<string, string> = { iyzico: "Web aboneliği", apple: "App Store aboneliği", google: "Google Play aboneliği", admin: "Yönetici tarafından açıldı" };
const standard = (limit?: number): [string, string?][] => [["Koleksiyonuna sınırsız araç ekle"], ["Kartonet ve taban yazısını sınırsız oku", "Okuma kendi cihazında yapılır."], ["Katalog, listeler, istatistikler ve topluluk"], [limit === undefined ? "Ücretsiz yapay zekâ taraması" : `Toplam ${limit} yapay zekâ taraması`, "Hak bir kez verilir. Bitince her tarama 1 Hot Point."]];
const pro: [string, string?][] = [["Sınırsız yapay zekâ taraması", "Yazısı okunamayan araçlar da aranır."], ["Telefonun ana ekranından hızlı tarama", "Widget ile kartonetli veya kartonetsiz tara."], ["Reklamsız kullanım"], ["Standart plandaki her şey", "Sınırsız araç dahil."]];

function Features({ items }: { items: [string, string?][] }) {
  const c = useColors();
  return <>{items.map(([title, note]) => <Row key={title} gap={10} style={{ alignItems: "flex-start" }}><Check size={19} color={c.success} /><View style={{ flex: 1 }}><T>{title}</T>{note ? <T kind="small">{note}</T> : null}</View></Row>)}</>;
}
const widgetHelp = Platform.OS === "ios"
  ? "Ana ekranda boş bir yere basılı tut, Düzenle'ye ve Araç Takımı Ekle'ye dokun, HotCollect'i seç."
  : "Ana ekranda boş bir yere basılı tut, Widget'lar'a dokun, HotCollect'i seç.";

export default function Pro() {
  const { membership: m, pro: isPro, session, revision } = useApp();
  const c = useColors();
  const scanLimit = useScanLimit();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const pricing = useResource<Data>("/pricing", revision);
  const productId: string | null = m?.stores?.[Platform.OS] ?? null;
  const store = useStore(isPro ? null : productId, m?.accountToken);
  const open = (url: string) => void WebBrowser.openBrowserAsync(url);
  return (
    <Screen title="Fiyatlandırma" subtitle="İki planda da koleksiyonuna sınırsız araç ekleyebilirsin.">
      {from === "widget" && !isPro ? <Panel><T kind="strong">Ana ekrandan hızlı tarama Pro'ya özel.</T><T kind="muted">Standart planda aynı taramayı Araç Tara sekmesinden yapabilirsin.</T></Panel> : null}
      {isPro && m ? <MyPro m={m} /> : null}
      <Resource state={pricing}>
        {(p) => {
          // The store's own price is what will be charged, so it always wins over the one in the settings.
          const shown = store.product?.displayPrice ?? lira(p.amount);
          const discount = p.percent > 0 && (!store.product || Number(store.product.price) === Number(p.amount));
          return (
            <>
              <Panel style={{ borderColor: c.accent, borderWidth: 2 }}>
                <Row style={{ justifyContent: "space-between" }}><T kind="h2">Pro</T>{isPro ? <Badge tone="accent" text="Şu anki planın" /> : discount ? <Badge tone="accent" text={`%${p.percent} indirim`} /> : null}</Row>
                <T kind="h1">{shown} <T kind="muted">/ yıl</T></T>
                {discount ? (p.showOldPrice
                  ? <T kind="muted" accessibilityLabel={`Önceki fiyat ${lira(p.listAmount)}`} style={{ textDecorationLine: "line-through" }}>{lira(p.listAmount)}</T>
                  : <T kind="muted">Lansman indirimi. Lansman sonrası {lira(p.listAmount)}.</T>) : null}
                <Features items={pro} />
                {isPro ? null : (
                  <>
                    <Button kind="primary" icon={Crown} title="Pro'ya yükselt" loading={store.buying || store.state === "loading"} disabled={store.state !== "ready"} onPress={() => void store.buy()} />
                    {store.state === "off" ? <T kind="muted">Ödeme henüz açılmadı. Açıldığında buradan Pro'ya geçebileceksin.</T> : null}
                    {store.state === "failed" ? <T kind="muted">Mağazaya ulaşılamadı. Biraz sonra tekrar dene.</T> : null}
                    {store.state === "ready" ? (
                      <>
                        <T kind="small">Bir yıllık abonelik. {Platform.OS === "ios" ? "Apple" : "Google Play"} hesabından {shown} çekilir ve dönem bitmeden kapatmazsan her yıl yenilenir. Pro özelliklerin kesilmemesi için yenilemeyi açık tutmanı öneririz; istediğin zaman mağazanın abonelik ayarlarından kapatabilirsin.</T>
                        <Button title="Satın alımı geri yükle" disabled={store.buying} onPress={() => void store.restore()} />
                      </>
                    ) : null}
                  </>
                )}
                <Row wrap>
                  {p.termsUrl ? <Button kind="link" title="Satış sözleşmesi" onPress={() => open(p.termsUrl)} /> : null}
                  {Platform.OS === "ios" ? <Button kind="link" title="Kullanım koşulları" onPress={() => open("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")} /> : null}
                  {p.privacyUrl ? <Button kind="link" title="Gizlilik politikası" onPress={() => open(p.privacyUrl)} /> : null}
                </Row>
              </Panel>
              <Panel>
                <Row style={{ justifyContent: "space-between" }}><T kind="h2">Standart</T>{m && !isPro ? <Badge text="Şu anki planın" /> : null}</Row>
                <T kind="h1">Ücretsiz</T>
                <Features items={standard(scanLimit)} />
                {isPro ? null : <><AiRights link={false} /><ConvertPoints /></>}
              </Panel>
            </>
          );
        }}
      </Resource>
      {session?.aiTrial ? <T kind="small">Yapay zekâ taraması deneme aşamasında. Yoğun saatlerde Google'ın ücretsiz kullanım sınırı dolabilir; bu durumda tarama kısa süre bekletilir ve hakkından düşmez.</T> : null}
    </Screen>
  );
}
function MyPro({ m }: { m: Data }) {
  const { act, busy } = useApp();
  const s = m.subscription;
  const renew = (autoRenew: boolean) => void act(() => request("/membership/renewal", { autoRenew }, "PUT"), autoRenew ? "Otomatik yenileme açıldı." : "Otomatik yenileme kapatıldı.");
  return (
    <Panel>
      <T kind="h2">Pro üyeliğin açık</T>
      <T>{s ? sources[s.source] : "Yönetici hesapları her zaman Pro'dur."}{s?.paid_until ? ` · ${day(s.paid_until)} tarihine kadar` : ""}{s?.test ? " · Deneme ödemesi" : ""}</T>
      {s?.source === "iyzico" ? (
        <>
          <T kind="muted">{s.auto_renew ? "Otomatik yenileme açık. 14 gün önce haber veririz." : "Otomatik yenileme kapalı; üyeliğin bu tarihte biter. Pro özelliklerin kesilmesin istiyorsan açık tutmanı öneririz."}</T>
          <Button kind={s.auto_renew ? "plain" : "primary"} disabled={busy} title={s.auto_renew ? "Otomatik yenilemeyi kapat" : "Otomatik yenilemeyi aç (önerilir)"} onPress={() => renew(!s.auto_renew)} />
        </>
      ) : null}
      {s?.source === "apple" || s?.source === "google" ? (
        <>
          <T kind="muted">Pro özelliklerin kesilmemesi için otomatik yenilemeyi açık tutmanı öneririz.</T>
          {(s.source === "apple") === (Platform.OS === "ios") ? <Button title="Aboneliği yönet" onPress={() => void manageSubscription(m.stores?.[Platform.OS] ?? null)} /> : <T kind="muted">Yenilemeyi satın aldığın mağazanın abonelik ayarlarından yönetebilirsin.</T>}
        </>
      ) : null}
      <T kind="strong">Ana ekrana hızlı tarama ekle</T>
      <T kind="muted">{widgetHelp}</T>
    </Panel>
  );
}
