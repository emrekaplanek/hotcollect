import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useRouter } from "expo-router";
import { Crown, Search } from "lucide-react-native";
import * as Crypto from "expo-crypto";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { PRO_AND_ADS_HIDDEN } from "@/lib/config";
import { useApp, useColors, useResource } from "@/lib/state";
import { Button, Field, Panel, Row, T } from "@/ui/kit";

/** The general number of free AI scans; an administrator can change it, so no screen may write its own number. */
export function useScanLimit() {
  const { revision } = useApp();
  return useResource<Data>("/config", revision).data?.scanLimit as number | undefined;
}
/** Exchanges Hot Points for lasting extra scans. Shown only after an administrator has set the rate. */
export function ConvertPoints() {
  useHCTranslation(["common","prooffer"]);

  const { membership: m, pro, act, busy } = useApp();
  const [scans, setScans] = useState("1");
  const [key, setKey] = useState(() => Crypto.randomUUID());
  const rate: number = m?.pointsPerScan;
  if (!rate || pro) return null;
  const most = Math.min(100, Math.floor(m!.hotPoints / rate));
  if (most < 1) return <T kind="muted">{_t("m_4ba8189e", {p0: rate, p1: m!.hotPoints})}</T>;
  const count = /^\d+$/.test(scans.trim()) ? Number(scans) : 0;
  // The key makes a repeated tap or a lost answer count once.
  const convert = async () => {
    if (await act(() => request("/hot-points/convert", { scans: count, key }), _t("m_375f2823", {p0: count}))) (setKey(Crypto.randomUUID()), setScans("1"));
  };
  return (
    <>
      <Field label={_t("m_ccee623c", {p0: rate})} hint={_t("m_ab5dc4ed", {p0: most})} keyboardType="number-pad" value={scans} onChangeText={(v) => (setScans(v), setKey(Crypto.randomUUID()))} />
      <Button title={count ? _t("m_bed6f7af", {p0: count * rate}) : _t("m_3497c851")} disabled={busy || count < 1 || count > most} onPress={() => void convert()} />
    </>
  );
}
/** How many lifetime AI scans a Standard member has left; nothing for Pro. */
export function AiRights({ link = true }: { link?: boolean }) {
  useHCTranslation(["common","prooffer"]);

  const { membership: m } = useApp();
  const router = useRouter();
  if (typeof m?.aiLeft !== "number") return null;
  return (
    <Row wrap>
      <T kind="small">{_t("m_8c0ad354")}{" "}{m.aiLeft}/{m.aiLimit}{m.scans?.bonus > 0 ? ` (${m.scans.bonus} bonus)` : ""}{m.hotPoints > 0 ? _t("m_57e4d7e9", {p0: m.hotPoints}) : ""}</T>
      {link && !PRO_AND_ADS_HIDDEN ? <Button kind="link" title={_t("m_44097489")} onPress={() => router.push("/pro")} /> : null}
    </Row>
  );
}
export function ProOffer({ title, text }: { title: string; text: string }) {
  useHCTranslation(["common","prooffer"]);

  const c = useColors();
  const router = useRouter();
  return (
    <Panel style={{ borderColor: c.accent, borderWidth: 2 }}>
      <T kind="h3" accessibilityLiveRegion="polite">{title}</T>
      <T kind="muted">{text}</T>
      <Button kind="primary" icon={Crown} title={_t("m_44097489")} onPress={() => router.push("/pro")} />
    </Panel>
  );
}
/** No AI scans are left. Without Pro in the app, the catalog search is the way on. */
export const NotRead = () => (PRO_AND_ADS_HIDDEN ? <NotReadPlain /> : <ProOffer title={_t("m_833ba52e")} text={_t("m_9b33647c")} />);
function NotReadPlain() {
  useHCTranslation(["common","prooffer"]);

  const router = useRouter();
  return (
    <Panel>
      <T kind="h3" accessibilityLiveRegion="polite">{_t("m_833ba52e")}</T>
      <T kind="muted">{_t("scan.notReadPlain")}</T>
      <Button kind="primary" icon={Search} title={_t("scan.searchCatalog")} onPress={() => router.navigate("/catalog")} />
    </Panel>
  );
}
