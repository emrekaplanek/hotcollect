import { getCulture } from '../lib/locale-core';
import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React from "react";
import { View } from "react-native";
import { API_URL } from "@/lib/config";
import type { Row as Data } from "@/lib/api";
import { can, useApp, useColors, useResource } from "@/lib/state";
import { Panel, Resource, Row, Screen, T } from "@/ui/kit";
import { Disclosure } from "./saved-filters";
import { SettingsForm } from "./settings-form";

const n = (v: unknown) => Number(v || 0).toLocaleString(getCulture());
const platforms: Record<string, string> = { web: "Web", ios: "iPhone", android: "Android" };
export const placements: Record<string, string> = { home: "Ana sayfa", feed: "Katalog içi", catalog: "Katalog", detail: "Araç detayı", collection: "Koleksiyon", scan: "Tarama sonucu" };
const sources: Record<string, string> = { iyzico: "Web (iyzico)", apple: "App Store", google: "Google Play", admin: "Yönetici açtı" };

export const Stats = ({ items }: { items: [string, React.ReactNode][] }) => (
  <Row wrap gap={0}>{items.map(([label, value]) => <View key={label} accessible style={{ width: "50%", paddingVertical: 6, paddingRight: 8 }}><T kind="small">{_ui(label)}</T><T kind="strong">{value}</T></View>)}</Row>
);
export function MemberSummary() {
  useHCTranslation(["common","adminplans"]);

  const { revision } = useApp();
  const state = useResource<Data>("/access/summary", revision);
  return (
    <Resource state={state} rows={1}>
      {(d) => <Panel><Stats items={[[_t("m_f1da7d58"), n(d.members)], ["Pro", n(d.pro)], [_t("m_f0169238"), n(d.standard)], [_t("m_a196b84f"), n(d.used_up)], [_t("m_7a930158"), n(d.ai_scans)], [_t("m_58954b1a"), n(d.active_7)], [_t("m_a4b7314a"), n(d.active_30)], [_t("m_ab668687"), n(d.joined_30)]]} /></Panel>}
    </Resource>
  );
}

export const Denied = ({ title }: { title: string }) => <Screen title={title}><T>{_t("m_46b85ff9")}</T></Screen>;

export function PlansScreen() {
  useHCTranslation(["common","adminplans"]);

  const { session, revision } = useApp();
  const allowed = !!session?.admin && can(session, "PaymentsManage");
  const pricing = useResource<Data>(allowed ? "/admin/pricing" : null, revision);
  const payments = useResource<Data>(allowed ? "/admin/payments" : null, revision);
  if (!allowed) return <Denied title={_t("m_52705067")} />;
  return (
    <Screen title={_t("m_52705067")}>
      <Panel>
        <T kind="h2">{_t("m_95c4affd")}</T>
        <Resource state={payments} rows={1}>
          {({ subscriptions }) => subscriptions.length ? subscriptions.map((s: Data) => (
            <View key={s.source}>
              <T kind="h3">{_ui(sources[s.source])}</T>
              <Stats items={[["Aktif", n(s.active)], [_t("m_307329f9"), n(s.renewing)], [_t("m_73e46126"), n(s.ending_30)], [_t("m_0a3f2215"), "₺" + n(s.yearly)]]} />
            </View>
          )) : <T kind="muted">{_t("m_5aad5e11")}</T>}
        </Resource>
      </Panel>
      <Panel>
        <T kind="h2">{_t("m_e663f33e")}</T>
        <Resource state={pricing}>
          {(d) => (
            <SettingsForm key={d.version} path="/admin/pricing" stored={d} numbers={["amount", "listAmount"]}>
              {({ field, toggle }) => (
                <>
                  {field("amount", _t("m_4a83357b"))}
                  {field("listAmount", _t("m_2283e256"), { hint: _t("m_e8edaaf7") })}
                  {field("termsUrl", _t("m_2ebc6be4"), { placeholder: "https://" })}
                  {field("privacyUrl", _t("m_a95c8b3d"), { placeholder: "https://" })}
                  {toggle("showOldPrice", _t("m_3727263c"), _t("m_b9d2501d"))}
                  <T kind="small">{_t("m_3314b0fb")}</T>
                </>
              )}
            </SettingsForm>
          )}
        </Resource>
      </Panel>
      <Panel>
        <T kind="h2">{_t("m_efc7517c")}</T>
        <T kind="muted">{_t("m_1e7ad502")}</T>
        <Resource state={payments}>
          {({ settings: d }) => (
            <SettingsForm key={d.version} path="/admin/payments" stored={d}>
              {({ field, toggle }) => {
                const secret = (name: string, label: string) => field(name, label, { secret: true, placeholder: d.saved[name.split(".")[1]] ? _t("m_b6f1e900") : _t("m_1381c014") });
                return (
                  <>
                    <T kind="h3">{_t("m_d49b1c35")}</T>
                    {toggle("iyzico.enabled", _t("m_a62f49c6"))}
                    {toggle("iyzico.sandbox", _t("m_9ae17973"), _t("m_67e3e904"))}
                    {secret("iyzico.apiKey", _t("m_94bda94d"))}
                    {secret("iyzico.secretKey", _t("m_7e7c6d1b"))}
                    {field("iyzico.planCode", _t("m_67d77133"), { hint: _t("m_f5413933") })}
                    <T kind="small" selectable>{_t("m_83328ec0", {p0: API_URL})}</T>
                    <T kind="h3">{_t("m_59e4da1f")}</T>
                    {toggle("apple.enabled", _t("m_e098c452"))}
                    {field("apple.bundleId", _t("m_723f5366"))}
                    {field("apple.productId", _t("m_029c8892"))}
                    <T kind="small" selectable>{_t("m_8dd75bd8", {p0: API_URL})}</T>
                    <T kind="h3">{_t("m_b6eb411e")}</T>
                    {toggle("google.enabled", _t("m_aa506a1d"))}
                    {field("google.packageName", _t("m_f1bd4906"))}
                    {field("google.productId", _t("m_029c8892"))}
                    {secret("google.serviceAccount", _t("m_631782d1"))}
                    <T kind="small" selectable>{_t("m_8b18ccb2", {p0: API_URL})}</T>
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

export function AdStats({ days, places }: { days: Data[]; places: Data[] }) {
  useHCTranslation(["common","adminplans"]);

  const c = useColors();
  const shown = days.reduce((sum, d) => sum + d.impressions, 0);
  const clicks = days.reduce((sum, d) => sum + d.clicks, 0);
  const top = Math.max(1, ...days.map((d) => d.impressions));
  const date = (v: string) => new Date(v).toLocaleDateString(getCulture(), { day: "numeric", month: "short" });
  const rate = (a: number, b: number) => (b ? "%" + ((a / b) * 100).toLocaleString(getCulture(), { maximumFractionDigits: 2 }) : "–");
  return (
    <Panel>
      <T kind="h2">{_t("m_dad97279")}</T>
      <Stats items={[[_t("m_d2251636"), n(shown)], [_t("m_3d231b12"), n(clicks)], [_t("m_ce667f33"), rate(clicks, shown)]]} />
      {shown ? (
        <>
          <T kind="small">{_t("m_719474ae")}{" "}{n(top)}</T>
          <View accessible accessibilityLabel={_t("m_232e77ae", {p0: n(top)})} style={{ flexDirection: "row", alignItems: "flex-end", gap: 2, height: 96 }}>
            {days.map((d) => <View key={d.day} style={{ flex: 1, height: `${(d.impressions / top) * 100}%`, minHeight: d.impressions ? 2 : 0, backgroundColor: c.accent, borderTopLeftRadius: 3, borderTopRightRadius: 3 }} />)}
          </View>
          <Row style={{ justifyContent: "space-between" }}><T kind="small">{date(days[0].day)}</T><T kind="small">{date(days[days.length - 1].day)}</T></Row>
          <Disclosure title={_t("m_9b727f1f")}>{days.filter((d) => d.impressions || d.clicks).map((d) => <T key={d.day}>{date(d.day)}: {n(d.impressions)}{" "}{_t("m_faf4854e")}{" "}{n(d.clicks)}{" "}{_t("m_fac964f2")}</T>)}</Disclosure>
          <T kind="h3">{_t("m_8e009fa3")}</T>
          {places.map((p) => <T key={p.platform + p.placement}>{platforms[p.platform]} · {_ui(placements[p.placement])}: {n(p.impressions)}{" "}{_t("m_faf4854e")}{" "}{n(p.clicks)}{" "}{_t("m_a909c97a")}{" "}{rate(p.clicks, p.impressions)}</T>)}
        </>
      ) : <T kind="muted">{_t("m_32cf72f2")}</T>}
      <T kind="small">{_t("m_d305eb3b")}</T>
    </Panel>
  );
}
