import { useRouter } from "expo-router";
import { Crown } from "lucide-react-native";
import React from "react";
import { useApp, useColors } from "@/lib/state";
import { Button, Panel, Row, T } from "@/ui/kit";

/** How many lifetime AI scans a Standard member has left; nothing for Pro. */
export function AiRights({ link = true }: { link?: boolean }) {
  const { membership: m } = useApp();
  const router = useRouter();
  if (typeof m?.aiLeft !== "number") return null;
  return (
    <Row wrap>
      <T kind="small">Kalan yapay zekâ tarama hakkın: {m.aiLeft}/{m.aiLimit}{m.hotPoints > 0 ? ` · ${m.hotPoints} Hot Point (tarama başına 1)` : ""}</T>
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
  <ProOffer title="Maalesef fotoğraf çözümlenemedi" text="Yapay zekâ destekli arama, yazısı okunamayan araçları gövdesinden, renginden ve jantından arar. Ücretsiz 5 hakkını kullandın ve Hot Point'in yok. Onaylanan her fotoğraf katkın bir tarama daha kazandırır; Pro ile sınırsız tarayabilirsin." />
);
