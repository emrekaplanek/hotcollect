import { useRouter } from "expo-router";
import { Crown } from "lucide-react-native";
import * as Crypto from "expo-crypto";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { Button, Field, Panel, Row, T } from "@/ui/kit";

/** The general number of free AI scans; an administrator can change it, so no screen may write its own number. */
export function useScanLimit() {
  const { revision } = useApp();
  return useResource<Data>("/config", revision).data?.scanLimit as number | undefined;
}
/** Exchanges Hot Points for lasting extra scans. Shown only after an administrator has set the rate. */
export function ConvertPoints() {
  const { membership: m, pro, act, busy } = useApp();
  const [scans, setScans] = useState("1");
  const [key, setKey] = useState(() => Crypto.randomUUID());
  const rate: number = m?.pointsPerScan;
  if (!rate || pro) return null;
  const most = Math.min(100, Math.floor(m!.hotPoints / rate));
  if (most < 1) return <T kind="muted">{rate} Hot Point ile 1 tarama hakkı alabilirsin. Şu an {m!.hotPoints} puanın var.</T>;
  const count = /^\d+$/.test(scans.trim()) ? Number(scans) : 0;
  // The key makes a repeated tap or a lost answer count once.
  const convert = async () => {
    if (await act(() => request("/hot-points/convert", { scans: count, key }), `${count} tarama hakkı eklendi.`)) (setKey(Crypto.randomUUID()), setScans("1"));
  };
  return (
    <>
      <Field label={`Hot Point ile tarama hakkı al (${rate} puan = 1 hak)`} hint={`En çok ${most} hak alabilirsin.`} keyboardType="number-pad" value={scans} onChangeText={(v) => (setScans(v), setKey(Crypto.randomUUID()))} />
      <Button title={count ? `${count * rate} Hot Point kullan` : "Hot Point kullan"} disabled={busy || count < 1 || count > most} onPress={() => void convert()} />
    </>
  );
}
/** How many lifetime AI scans a Standard member has left; nothing for Pro. */
export function AiRights({ link = true }: { link?: boolean }) {
  const { membership: m } = useApp();
  const router = useRouter();
  if (typeof m?.aiLeft !== "number") return null;
  return (
    <Row wrap>
      <T kind="small">Kalan yapay zekâ tarama hakkın: {m.aiLeft}/{m.aiLimit}{m.scans?.bonus > 0 ? ` (${m.scans.bonus} bonus)` : ""}{m.hotPoints > 0 ? ` · ${m.hotPoints} Hot Point (tarama başına 1)` : ""}</T>
      {link ? <Button kind="link" title="Pro'ya yükselt" onPress={() => router.push("/pro")} /> : null}
    </Row>
  );
}
export function ProOffer({ title, text }: { title: string; text: string }) {
  const c = useColors();
  const router = useRouter();
  return (
    <Panel style={{ borderColor: c.accent, borderWidth: 2 }}>
      <T kind="h3" accessibilityLiveRegion="polite">{title}</T>
      <T kind="muted">{text}</T>
      <Button kind="primary" icon={Crown} title="Pro'ya yükselt" onPress={() => router.push("/pro")} />
    </Panel>
  );
}
export const NotRead = () => (
  <ProOffer title="Maalesef fotoğraf çözümlenemedi" text="Yapay zekâ destekli arama, yazısı okunamayan araçları gövdesinden, renginden ve jantından arar. Ücretsiz haklarını kullandın ve Hot Point'in yok. Onaylanan her fotoğraf katkın bir tarama daha kazandırır; Pro ile sınırsız tarayabilirsin." />
);
