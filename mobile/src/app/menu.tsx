import { type Href, useRouter } from "expo-router";
import { Bell, ChartNoAxesCombined, ChevronRight, CircleHelp, ClipboardCheck, Crown, Heart, LogOut, type LucideIcon, ScanLine, Settings, Shield, User, Warehouse } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { useApp, useColors } from "@/lib/state";
import { confirm, Panel, Row, Screen, T, Tap } from "@/ui/kit";
import { Avatar } from "@/ui/vehicle";

export default function Menu() {
  const { session, mine, pro, signOut, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const Item = ({ icon: Icon, title, to, onPress }: { icon: LucideIcon; title: string; to?: string; onPress?: () => void }) => (
    <Tap label={title} disabled={busy} onPress={onPress ?? (() => router.push(to as Href))} style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 50 }}>
      <Icon size={21} color={c.accentText} />
      <T style={{ flex: 1 }}>{title}</T>
      {to ? <ChevronRight size={18} color={c.muted} /> : null}
    </Tap>
  );
  return (
    <Screen>
      <Row gap={14}>
        <Avatar name={mine?.display_name || session?.name} picture={session?.picture} size={56} />
        <View style={{ flex: 1 }}>
          <T kind="h2">{mine?.display_name || session?.name}</T>
          {mine?.username ? <T kind="muted">@{mine.username}</T> : null}
        </View>
      </Row>
      <Panel style={pro ? undefined : { borderColor: c.accent, borderWidth: 2 }}><Item icon={Crown} title={pro ? "Pro üyeliğim" : "Pro'ya yükselt"} to="/pro" /></Panel>
      <Panel style={{ gap: 2 }}>
        {mine?.username ? <Item icon={User} title="Profil" to={`/u/${encodeURIComponent(mine.username)}`} /> : null}
        <Item icon={Settings} title="Ayarlarım" to="/settings" />
        <Item icon={Warehouse} title="Garaj ayarları" to="/garage-settings" />
      </Panel>
      <Panel style={{ gap: 2 }}>
        <Item icon={Heart} title="Listelerim" to="/lists" />
        <Item icon={ChartNoAxesCombined} title="İstatistikler" to="/stats" />
        <Item icon={ScanLine} title="Taramalarım" to="/scans" />
        <Item icon={ClipboardCheck} title="Doğrulama Taleplerim" to="/requests" />
        <Item icon={Bell} title="Bildirimler" to="/notifications" />
        <Item icon={CircleHelp} title="Yardım ve Gizlilik" to="/help" />
        {session?.admin || session?.moderator ? <Item icon={Shield} title="Admin Paneli" to="/admin" /> : null}
      </Panel>
      <Panel><Item icon={LogOut} title="Oturumu kapat" onPress={() => confirm("Oturumu kapat", "Bu cihazdaki oturumun kapatılsın mı?", "Oturumu kapat", () => void signOut())} /></Panel>
    </Screen>
  );
}
