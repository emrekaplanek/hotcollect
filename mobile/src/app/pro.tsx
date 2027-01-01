import { ui as _ui, getCulture } from '../lib/locale-core';
import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import * as WebBrowser from "expo-web-browser";
import { Check, Crown } from "lucide-react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import React from "react";
import { Platform, View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { PRO_AND_ADS_HIDDEN } from "@/lib/config";
import { useApp, useColors, useResource } from "@/lib/state";
import { manageSubscription, useStore } from "@/lib/store";
import { day } from "@/lib/tools";
import { AiRights, ConvertPoints, useScanLimit } from "@/screens/pro-offer";
import { Badge, Button, Panel, Resource, Row, Screen, T } from "@/ui/kit";

const lira = (v: number) => "₺" + Number(v).toLocaleString(getCulture(), { minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2, maximumFractionDigits: 2 });
const sources: Record<string, string> = { iyzico: "Web aboneliği", apple: "App Store aboneliği", google: "Google Play aboneliği", admin: "Yönetici tarafından açıldı" };
const standard = (limit?: number): [string, string?][] => [[_t("m_7cde97c0")], [_t("m_1efb70e6"), _t("m_8af5de2c")], [_t("m_006289cb")], [limit === undefined ? _t("m_12aeaf6f") : _t("m_57b0df2e", {p0: limit}), _t("m_04b24dcc")]];
const pro: [string, string?][] = [["Sınırsız yapay zekâ taraması", "Yazısı okunamayan araçlar da aranır."], ["Telefonun ana ekranından hızlı tarama", "Widget ile kartonetli veya kartonetsiz tara."], ["Reklamsız kullanım"], ["Standart plandaki her şey", "Sınırsız araç dahil."]];

function Features({ items }: { items: [string, string?][] }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return <>{items.map(([title, note]) => <Row key={title} gap={10} style={{ alignItems: "flex-start" }}><Check size={19} color={c.success} /><View style={{ flex: 1 }}><T>{_ui(title)}</T>{note ? <T kind="small">{_ui(note)}</T> : null}</View></Row>)}</>;
}
const widgetHelp = Platform.OS === "ios"
  ? "Ana ekranda boş bir yere basılı tut, Düzenle'ye ve Araç Takımı Ekle'ye dokun, HotCollect'i seç."
  : "Ana ekranda boş bir yere basılı tut, Widget'lar'a dokun, HotCollect'i seç.";

/** An old notification or link may still name this screen; without Pro it leads to the home page. */
export default function Pro() {
  return PRO_AND_ADS_HIDDEN ? <Redirect href="/" /> : <ProScreen />;
}
function ProScreen() {
  useHCTranslation(["common"]);

  const { membership: m, pro: isPro, session, revision } = useApp();
  const c = useColors();
  const scanLimit = useScanLimit();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const pricing = useResource<Data>("/pricing", revision);
  const productId: string | null = m?.stores?.[Platform.OS] ?? null;
  const store = useStore(isPro ? null : productId, m?.accountToken);
  const open = (url: string) => void WebBrowser.openBrowserAsync(url);
  return (
    <Screen title={_t("m_2fefe73a")} subtitle={_t("m_b31566dd")}>
      {from === "widget" && !isPro ? <Panel><T kind="strong">{_t("m_bbbb4ebc")}</T><T kind="muted">{_t("m_78fb7fd1")}</T></Panel> : null}
      {isPro && m ? <MyPro m={m} /> : null}
      <Resource state={pricing}>
        {(p) => {
          // The store's own price is what will be charged, so it always wins over the one in the settings.
          const shown = store.product?.displayPrice ?? lira(p.amount);
          const discount = p.percent > 0 && (!store.product || Number(store.product.price) === Number(p.amount));
          return (
            <>
              <Panel style={{ borderColor: c.accent, borderWidth: 2 }}>
                <Row style={{ justifyContent: "space-between" }}><T kind="h2">Pro</T>{isPro ? <Badge tone="accent" text={_t("m_efcf55b1")} /> : discount ? <Badge tone="accent" text={_t("m_a404202c", {p0: p.percent})} /> : null}</Row>
                <T kind="h1">{shown} <T kind="muted">{_t("m_a2d483fc")}</T></T>
                {discount ? (p.showOldPrice
                  ? <T kind="muted" accessibilityLabel={_t("m_3db72f38", {p0: lira(p.listAmount)})} style={{ textDecorationLine: "line-through" }}>{lira(p.listAmount)}</T>
                  : <T kind="muted">{_t("m_cb59eecd")}{" "}{lira(p.listAmount)}.</T>) : null}
                <Features items={pro} />
                {isPro ? null : (
                  <>
                    <Button kind="primary" icon={Crown} title={_t("m_44097489")} loading={store.buying || store.state === "loading"} disabled={store.state !== "ready"} onPress={() => void store.buy()} />
                    {store.state === "off" ? <T kind="muted">{_t("m_e7d9c160")}</T> : null}
                    {store.state === "failed" ? <T kind="muted">{_t("m_1620ccf4")}</T> : null}
                    {store.state === "ready" ? (
                      <>
                        <T kind="small">{_t("m_f5456f13")}{" "}{Platform.OS === "ios" ? "Apple" : _t("m_9d56abbc")}{" "}{_t("m_c8ef91da")}{" "}{shown}{" "}{_t("m_faf0ff77")}</T>
                        <Button title={_t("m_ec6312ca")} disabled={store.buying} onPress={() => void store.restore()} />
                      </>
                    ) : null}
                  </>
                )}
                <Row wrap>
                  {p.termsUrl ? <Button kind="link" title={_t("m_f088191c")} onPress={() => open(p.termsUrl)} /> : null}
                  {Platform.OS === "ios" ? <Button kind="link" title={_t("m_d7c1c774")} onPress={() => open("https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")} /> : null}
                  {p.privacyUrl ? <Button kind="link" title={_t("m_5d75f917")} onPress={() => open(p.privacyUrl)} /> : null}
                </Row>
              </Panel>
              <Panel>
                <Row style={{ justifyContent: "space-between" }}><T kind="h2">{_t("m_f0169238")}</T>{m && !isPro ? <Badge text={_t("m_efcf55b1")} /> : null}</Row>
                <T kind="h1">{_t("m_b89146f7")}</T>
                <Features items={standard(scanLimit)} />
                {isPro ? null : <><AiRights link={false} /><ConvertPoints /></>}
              </Panel>
            </>
          );
        }}
      </Resource>
      {session?.aiTrial ? <T kind="small">{_t("m_87245508")}</T> : null}
    </Screen>
  );
}
function MyPro({ m }: { m: Data }) {
  useHCTranslation(["common"]);

  const { act, busy } = useApp();
  const s = m.subscription;
  const renew = (autoRenew: boolean) => void act(() => request("/membership/renewal", { autoRenew }, "PUT"), autoRenew ? _t("m_6c4064f3") : _t("m_cdbf4142"));
  return (
    <Panel>
      <T kind="h2">{_t("m_4baa7a4f")}</T>
      <T>{s ? _ui(sources[s.source]) : _t("m_16759c36")}{s?.paid_until ? ` · ${_t("app.until", {p0: day(s.paid_until)})}` : ""}{s?.test ? " " + _t("m_3531d311") : ""}</T>
      {s?.source === "iyzico" ? (
        <>
          <T kind="muted">{s.auto_renew ? _t("m_acce098c") : _t("m_ab263bb5")}</T>
          <Button kind={s.auto_renew ? "plain" : "primary"} disabled={busy} title={s.auto_renew ? _t("m_1dcef3c8") : _t("m_dd9686cd")} onPress={() => renew(!s.auto_renew)} />
        </>
      ) : null}
      {s?.source === "apple" || s?.source === "google" ? (
        <>
          <T kind="muted">{_t("m_b9a1c35b")}</T>
          {(s.source === "apple") === (Platform.OS === "ios") ? <Button title={_t("m_da88d913")} onPress={() => void manageSubscription(m.stores?.[Platform.OS] ?? null)} /> : <T kind="muted">{_t("m_0627b47e")}</T>}
        </>
      ) : null}
      <T kind="strong">{_t("m_f2eae644")}</T>
      <T kind="muted">{_ui(widgetHelp)}</T>
    </Panel>
  );
}
