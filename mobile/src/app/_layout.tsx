import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { Inter_400Regular, Inter_500Medium, Inter_700Bold, useFonts } from "@expo-google-fonts/inter";
import { PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold } from "@expo-google-fonts/plus-jakarta-sans";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { type Href, Stack, useGlobalSearchParams, usePathname, useRouter } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import React, { Suspense, useEffect, useRef, useState } from "react";
import { View, ActivityIndicator } from "react-native";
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
  useHCTranslation(["common"]);

  const [ready, failed] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_700Bold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  if (!ready && !failed) return null;
  return (
    <SafeAreaProvider>
      <AppProvider>
        <Suspense fallback={<ActivityIndicator accessibilityLabel={_t("m_f966496b")}/>}><Root /></Suspense>
      </AppProvider>
    </SafeAreaProvider>
  );
}

function Root() {
  useHCTranslation(["common"]);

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
              <T kind="small" accessibilityLiveRegion="polite" color={c.text} style={{ flex: 1, minWidth: 90, fontFamily: fonts.medium }}>{comparisonIds.length}{_t("m_dcdd80b9")}</T>
              <Button compact title={_t("m_bcf9f69d")} label={_t("m_b0ed21e5")} onPress={clearComparison} />
              <Button compact kind="primary" title={_t("m_0ceefb66")} disabled={comparisonIds.length < 2} onPress={() => setComparing(true)} />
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
  useHCTranslation(["common"]);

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
        <Stack.Screen name="menu" options={{ title: _t("m_b28e5860") }} />
        <Stack.Screen name="vehicle/[id]" options={{ title: _t("m_d6744820") }} />
        <Stack.Screen name="series" options={{ title: _t("m_fdac3b34") }} />
        <Stack.Screen name="lists/index" options={{ title: _t("m_9d8bad15") }} />
        <Stack.Screen name="lists/[id]" options={{ title: _t("m_fbe2c98c") }} />
        <Stack.Screen name="stats" options={{ title: _t("m_d48d5222") }} />
        <Stack.Screen name="scans" options={{ title: _t("m_d7c3851e") }} />
        <Stack.Screen name="requests" options={{ title: _t("m_96df701a") }} />
        <Stack.Screen name="notifications" options={{ title: _ui("Bildirimler") }} />
        <Stack.Screen name="settings" options={{ title: _t("m_0b8427a5") }} />
        <Stack.Screen name="pro" options={{ title: "Pro" }} />
        <Stack.Screen name="garage-settings" options={{ title: _t("m_81252655") }} />
        <Stack.Screen name="admin/index" options={{ title: _t("m_5cd28fc9") }} />
        <Stack.Screen name="admin/review" options={{ title: _t("m_f0a4d638") }} />
        <Stack.Screen name="admin/users" options={{ title: _t("m_ba50dac0") }} />
        <Stack.Screen name="admin/plans" options={{ title: _t("m_52705067") }} />
        <Stack.Screen name="admin/ads" options={{ title: _ui("Reklamlar") }} />
        <Stack.Screen name="admin/analytics" options={{ title: _t("m_da816351") }} />
        <Stack.Screen name="admin/site" options={{ title: _t("m_bad1ced3") }} />
        <Stack.Screen name="admin/localization" options={{title:_t("localization.title")}} />
        <Stack.Screen name="admin/seo" options={{ title: _t("m_4a154386") }} />
        <Stack.Screen name="admin/scan-rules" options={{ title: _t("m_8580c6b7") }} />
        <Stack.Screen name="admin/diagnostics" options={{ title: _t("m_d65075ad") }} />
        <Stack.Screen name="admin/admins" options={{ title: _t("m_88969aa3") }} />
        <Stack.Screen name="admin/problems" options={{ title: _t("m_9bc6f45e") }} />
        <Stack.Screen name="admin/missing/index" options={{ title: _t("m_76fa4895") }} />
        <Stack.Screen name="admin/missing/[id]" options={{ title: _t("m_89a55a8e") }} />
        <Stack.Screen name="admin/scans" options={{ title: _t("m_935d8705") }} />
        <Stack.Screen name="admin/moderation" options={{ title: _t("m_364a1dfb") }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="welcome" options={{ headerShown: false, title: "HotCollect", animation: "fade" }} />
      </Stack.Protected>
      <Stack.Screen name="explore" options={{ title: _ui("Topluluk") }} />
      <Stack.Screen name="u/[username]" options={{ title: _t("m_8b01539f") }} />
      <Stack.Screen name="garaj/[id]" options={{ title: _ui("Garaj") }} />
      <Stack.Screen name="topic/[id]" options={{ title: _ui("Konu") }} />
      <Stack.Screen name="help" options={{ title: _t("m_570d662f") }} />
      <Stack.Screen name="+not-found" options={{ title: _t("m_4ed383e3") }} />
    </Stack>
  );
}
