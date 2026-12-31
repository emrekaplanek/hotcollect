import { Inter_400Regular, Inter_500Medium, Inter_700Bold, useFonts } from "@expo-google-fonts/inter";
import { PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from "@expo-google-fonts/plus-jakarta-sans";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { type Href, Stack, useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { AppProvider, useApp } from "@/lib/state";
import { isPublicRoute } from "@/lib/links";
import { pending, takePending } from "@/lib/pending";
import { LoadingScreen, SessionError, UsernameSetup } from "@/screens/gates";
import { RestrictedAccount } from "@/screens/standing";
import { CollectSheet, CompareSheet, ListPickerSheet } from "@/ui/forms";
import { Button, Row, T, ToastView } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";

export const unstable_settings = { initialRouteName: "(tabs)" };
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [ready, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_700Bold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  if (!ready && !failed) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Root />
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  const { colors: c, dark, session, sessionError, signedIn, mine, mineState, toast, comparisonIds, clearComparison } = useApp();
  const [comparing, setComparing] = useState(false);
  const insets = useSafeAreaInsets();
  useEffect(() => void SystemUI.setBackgroundColorAsync(c.bg), [c.bg]);
  useEffect(() => {
    if (session || sessionError) void SplashScreen.hideAsync();
  }, [session, sessionError]);
  useEffect(() => {
    if (!comparisonIds.length) setComparing(false);
  }, [comparisonIds.length]);

  let gate: React.ReactNode = null;
  if (!session) gate = sessionError ? <SessionError /> : <LoadingScreen />;
  else if (session.authenticated && !signedIn) gate = <RestrictedAccount />;
  else if (signedIn && !mine) gate = mineState.error ? <SessionError text={mineState.error} /> : <LoadingScreen />;
  else if (signedIn && mine?.generated === true) gate = <UsernameSetup />;

  const base = dark ? DarkTheme : DefaultTheme;
  const theme = { ...base, colors: { ...base.colors, primary: c.accentText, background: c.bg, card: c.surface, text: c.text, border: c.line, notification: c.accent } };
  return (
    <ThemeProvider value={theme}>
      <StatusBar style={dark ? "light" : "dark"} />
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        {gate ?? <Screens signedIn={signedIn} />}
        {!gate && signedIn && comparisonIds.length > 0 ? (
          <View style={{ position: "absolute", left: 12, right: 12, bottom: insets.bottom + 62, alignItems: "center" }} pointerEvents="box-none">
            <Row wrap style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.accent, borderRadius: radius.l, padding: 10, maxWidth: 560 }}>
              <T kind="small" accessibilityLiveRegion="polite" color={c.text} style={{ flex: 1, minWidth: 90, fontFamily: fonts.medium }}>{comparisonIds.length}/4 çeşit seçildi</T>
              <Button compact title="Temizle" label="Karşılaştırma seçimini temizle" onPress={clearComparison} />
              <Button compact kind="primary" title="Karşılaştır" disabled={comparisonIds.length < 2} onPress={() => setComparing(true)} />
            </Row>
          </View>
        ) : null}
        {!gate && signedIn ? (
          <>
            <CollectSheet />
            <ListPickerSheet />
            {comparing ? <CompareSheet close={() => setComparing(false)} /> : null}
          </>
        ) : null}
        <ToastView text={toast} bottom={signedIn && !gate ? (comparisonIds.length ? 136 : 56) : 0} />
      </View>
    </ThemeProvider>
  );
}

function Screens({ signedIn }: { signedIn: boolean }) {
  const { colors: c } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const previous = useRef<boolean | null>(null);
  const address = useRef("/");
  const search = Object.entries(params).filter(([, v]) => typeof v === "string").map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`).join("&");
  if (signedIn) address.current = pathname + (search ? `?${search}` : "");
  useEffect(() => {
    const before = previous.current;
    previous.current = signedIn;
    pending.signedIn = signedIn;
    if (signedIn) {
      // Signing in can mount this component again, so its earlier state cannot decide here.
      const route = takePending(pathname);
      if (route) {
        // The home screen stays underneath, so the target has a way back.
        router.replace("/");
        router.push(route as Href);
      }
    } else if (before === true && pending.route === "expired") {
      // The session ended by itself: come back to the same screen after signing in.
      pending.route = isPublicRoute(address.current) || address.current === "/" ? null : address.current;
    }
  }, [signedIn]);
  return (
    <Stack screenOptions={{
      headerBackButtonDisplayMode: "minimal", headerTintColor: c.text, headerStyle: { backgroundColor: c.surface }, headerShadowVisible: false,
      headerTitleStyle: { fontFamily: fonts.heading, fontSize: 17 }, contentStyle: { backgroundColor: c.bg },
    }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "HotCollect" }} />
        <Stack.Screen name="menu" options={{ title: "Diğer" }} />
        <Stack.Screen name="vehicle/[id]" options={{ title: "Araç detayı" }} />
        <Stack.Screen name="series" options={{ title: "Seri" }} />
        <Stack.Screen name="lists/index" options={{ title: "Listelerim" }} />
        <Stack.Screen name="lists/[id]" options={{ title: "Liste" }} />
        <Stack.Screen name="stats" options={{ title: "İstatistikler" }} />
        <Stack.Screen name="scans" options={{ title: "Taramalarım" }} />
        <Stack.Screen name="requests" options={{ title: "Doğrulama Taleplerim" }} />
        <Stack.Screen name="notifications" options={{ title: "Bildirimler" }} />
        <Stack.Screen name="settings" options={{ title: "Ayarlarım" }} />
        <Stack.Screen name="pro" options={{ title: "Pro" }} />
        <Stack.Screen name="garage-settings" options={{ title: "Garaj ayarları" }} />
        <Stack.Screen name="admin/index" options={{ title: "Admin Paneli" }} />
        <Stack.Screen name="admin/review" options={{ title: "Katalog incelemeleri" }} />
        <Stack.Screen name="admin/users" options={{ title: "Kullanıcılar" }} />
        <Stack.Screen name="admin/plans" options={{ title: "Üyelik ve ödeme" }} />
        <Stack.Screen name="admin/ads" options={{ title: "Reklamlar" }} />
        <Stack.Screen name="admin/analytics" options={{ title: "Analytics ve Firebase" }} />
        <Stack.Screen name="admin/site" options={{ title: "Marka ve hukuki bilgiler" }} />
        <Stack.Screen name="admin/seo" options={{ title: "Google ve açık sayfalar" }} />
        <Stack.Screen name="admin/scan-rules" options={{ title: "Tarama hakkı ve Hot Point" }} />
        <Stack.Screen name="admin/diagnostics" options={{ title: "Reklam ve ölçüm teşhisi" }} />
        <Stack.Screen name="admin/admins" options={{ title: "Yöneticiler" }} />
        <Stack.Screen name="admin/problems" options={{ title: "Teknik sorun bildirimleri" }} />
        <Stack.Screen name="admin/missing/index" options={{ title: "Eksik araç bildirimleri" }} />
        <Stack.Screen name="admin/missing/[id]" options={{ title: "Eksik araç bildirimi" }} />
        <Stack.Screen name="admin/scans" options={{ title: "Üye taramaları" }} />
        <Stack.Screen name="admin/moderation" options={{ title: "Topluluk moderasyonu" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" options={{ headerShown: false, title: "HotCollect", animation: "fade" }} />
      </Stack.Protected>
      <Stack.Screen name="explore" options={{ title: "Topluluk" }} />
      <Stack.Screen name="u/[username]" options={{ title: "Profil" }} />
      <Stack.Screen name="garaj/[id]" options={{ title: "Garaj" }} />
      <Stack.Screen name="topic/[id]" options={{ title: "Konu" }} />
      <Stack.Screen name="help" options={{ title: "Yardım ve Gizlilik" }} />
      <Stack.Screen name="+not-found" options={{ title: "Bulunamadı" }} />
    </Stack>
  );
}
