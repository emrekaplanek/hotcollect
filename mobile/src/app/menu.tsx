import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { Bell, ChartNoAxesCombined, ChevronRight, CircleHelp, ClipboardCheck, Crown, Heart, LogOut, type LucideIcon, ScanLine, Settings, Shield, User, Warehouse } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { PRO_AND_ADS_HIDDEN } from "@/lib/config";
import { useApp, useColors } from "@/lib/state";
import { confirm, Panel, Row, Screen, T, Tap } from "@/ui/kit";
import { Avatar } from "@/ui/vehicle";

export default function Menu() {
  useHCTranslation(["common"]);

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
      {PRO_AND_ADS_HIDDEN ? null : <Panel style={pro ? undefined : { borderColor: c.accent, borderWidth: 2 }}><Item icon={Crown} title={pro ? _t("m_9fa27f50") : _t("m_44097489")} to="/pro" /></Panel>}
      <Panel style={{ gap: 2 }}>
        {mine?.username ? <Item icon={User} title={_t("m_8b01539f")} to={`/u/${encodeURIComponent(mine.username)}`} /> : null}
        <Item icon={Settings} title={_t("m_0b8427a5")} to="/settings" />
        <Item icon={Warehouse} title={_t("m_81252655")} to="/garage-settings" />
      </Panel>
      <Panel style={{ gap: 2 }}>
        <Item icon={Heart} title={_t("m_9d8bad15")} to="/lists" />
        <Item icon={ChartNoAxesCombined} title={_t("m_d48d5222")} to="/stats" />
        <Item icon={ScanLine} title={_t("m_d7c3851e")} to="/scans" />
        <Item icon={ClipboardCheck} title={_t("m_96df701a")} to="/requests" />
        <Item icon={Bell} title={_t("m_341083b0")} to="/notifications" />
        <Item icon={CircleHelp} title={_t("m_570d662f")} to="/help" />
        {session?.admin || session?.moderator ? <Item icon={Shield} title={_t("m_5cd28fc9")} to="/admin" /> : null}
      </Panel>
      <Panel><Item icon={LogOut} title={_t("m_3f63247b")} onPress={() => confirm(_t("m_3f63247b"), _t("m_6490bc5a"), _t("m_3f63247b"), () => void signOut())} /></Panel>
    </Screen>
  );
}
