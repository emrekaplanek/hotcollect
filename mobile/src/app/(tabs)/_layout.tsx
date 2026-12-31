import { ui } from "@/lib/locale-core";
import { useLocale } from "@/lib/i18n";
import { Tabs } from "expo-router";
import { Camera, Car, House, Library, Users } from "lucide-react-native";
import React from "react";
import { View } from "react-native";
import { useColors } from "@/lib/state";
import { TopBar } from "@/screens/topbar";
import { fonts, radius } from "@/ui/theme";

const tabs = [
  ["index", "Ana Sayfa", House],
  ["catalog", "Katalog", Library],
  ["scan", "Araç Tara", Camera],
  ["collection", "Koleksiyon", Car],
  ["community", "Topluluk", Users],
] as const;
export default function TabLayout() {
  useLocale("common");
  const c = useColors();
  return (
    <Tabs screenOptions={{
      header: () => <TopBar />, tabBarActiveTintColor: c.accentText, tabBarInactiveTintColor: c.muted, tabBarHideOnKeyboard: true,
      // Five labels do not fit at large text sizes; screen readers still get the full names.
      tabBarAllowFontScaling: false,
      tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.line }, tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 11 },
      tabBarLabelPosition: "below-icon", sceneStyle: { backgroundColor: c.bg },
    }}>
      {tabs.map(([name, title, Icon]) => <Tabs.Screen key={name} name={name} options={{ title:ui(title), tabBarIcon: ({ color }) => name === "scan"
        ? <View style={{ width: 52, height: 44, marginTop: -16, borderRadius: radius.m, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}><Icon size={23} color={c.onAccent} /></View>
        : <Icon size={23} color={color} /> }} />)}
    </Tabs>
  );
}
