import { useRouter } from "expo-router";
import { Menu, Moon, Sun } from "lucide-react-native";
import React from "react";
import { Image, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { number } from "@/lib/tools";
import { IconButton, Row, T, Tap } from "@/ui/kit";
import { fonts } from "@/ui/theme";
import { Avatar } from "@/ui/vehicle";

export function Logo({ height = 34 }: { height?: number }) {
  const { dark } = useApp();
  return <Image accessibilityLabel="HotCollect" source={dark ? require("@assets/logo-white.png") : require("@assets/logo-black.png")} style={{ height, width: (height * 480) / 217 }} resizeMode="contain" />;
}
export function PointsBadge({ total }: { total: unknown }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: c.goldSoft, borderRadius: 18, paddingHorizontal: 10, minHeight: 34 }}>
      <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 4, borderColor: c.gold, backgroundColor: c.goldInk }} />
      <T kind="muted" color={c.goldInk} style={{ fontFamily: fonts.bold }}>{number(total)}</T>
    </View>
  );
}
export function TopBar() {
  const { session, mine, dark, setTheme, revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const points = useResource<Data>("/hot-points", revision);
  const total = Number(points.data?.total) || 0;
  return (
    <Row gap={2} style={{ paddingTop: insets.top + 4, paddingBottom: 4, paddingLeft: 14 + insets.left, paddingRight: 8 + insets.right, backgroundColor: c.surface, borderBottomWidth: 1, borderBottomColor: c.line }}>
      <Tap label="HotCollect ana sayfa" onPress={() => router.navigate("/")} style={{ marginRight: "auto" }}><Logo /></Tap>
      {total > 0 ? <Tap label={`${number(total)} Hot Point kazandın`} onPress={() => router.push("/settings")}><PointsBadge total={total} /></Tap> : null}
      <IconButton plain icon={dark ? Sun : Moon} label="Temayı değiştir" onPress={() => setTheme(dark ? "light" : "dark")} />
      <IconButton plain icon={Menu} label="Diğer sayfalar" onPress={() => router.push("/menu")} />
      <Tap label="Hesap menüsü" onPress={() => router.push("/menu")} style={{ padding: 4 }}><Avatar name={mine?.display_name || session?.name} picture={session?.picture} size={36} /></Tap>
    </Row>
  );
}
