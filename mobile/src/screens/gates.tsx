import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React, { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { request } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useApp, useColors } from "@/lib/state";
import { Button, confirm, ErrorBox, Field, Panel, Screen, T } from "@/ui/kit";
import { Logo } from "./topbar";

function Frame({ children }: { children: React.ReactNode }) {
  useHCTranslation(["common","gates"]);

  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen><View style={{ alignItems: "center", paddingVertical: 28 }}><Logo height={64} /></View>{children}</Screen>
    </SafeAreaView>
  );
}
export function LoadingScreen() {
  useHCTranslation(["common","gates"]);

  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 24, backgroundColor: c.bg }}>
      <Logo height={64} />
      <ActivityIndicator color={c.accent} accessibilityLabel={_t("m_f966496b")} />
    </View>
  );
}
export function SessionError({ text }: { text?: string }) {
  useHCTranslation(["common","gates"]);

  const { sessionError, loadSession, refresh } = useApp();
  return <Frame><ErrorBox text={text ?? sessionError} retry={() => (refresh(), void loadSession())} /></Frame>;
}
export const cleanUsername = (v: string) => v.trim().replace(/^@/, "");
/** Shown before anything else until the account has chosen its @username. */
export function UsernameSetup() {
  useHCTranslation(["common","gates"]);

  const { signOut, refresh, busy } = useApp();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const name = cleanUsername(value);
  return (
    <Frame>
      <Panel>
        <T kind="h2">{_t("m_c5882ee3")}</T>
        <T>{_t("m_b7864724")}</T>
        <Field label={_t("m_d474d015")} value={value} onChangeText={setValue} maxLength={40} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" placeholder={_t("m_a712d782")}
          hint={_t("m_34389bb5", {p0: API_URL, p1: name || "kullanici-adi"})} />
        {error ? <ErrorBox text={error} /> : null}
        <Button kind="primary" title={_t("m_b7c20a9b")} loading={saving} disabled={name.length < 3} onPress={async () => {
          if (saving) return;
          setSaving(true);
          setError("");
          try {
            await request("/community/mine/username", { username: name }, "PUT");
            refresh();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setSaving(false);
          }
        }} />
        <Button kind="link" title={_t("m_3f63247b")} disabled={busy} onPress={() => confirm(_t("m_3f63247b"), _t("m_6490bc5a"), _t("m_3f63247b"), () => void signOut())} />
      </Panel>
    </Frame>
  );
}
