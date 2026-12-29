import React, { useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { request } from "@/lib/api";
import { API_URL } from "@/lib/config";
import { useApp, useColors } from "@/lib/state";
import { Button, confirm, ErrorBox, Field, Panel, Screen, T } from "@/ui/kit";
import { Logo } from "./topbar";

function Frame({ children }: { children: React.ReactNode }) {
  const c = useColors();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen><View style={{ alignItems: "center", paddingVertical: 28 }}><Logo height={64} /></View>{children}</Screen>
    </SafeAreaView>
  );
}
export function LoadingScreen() {
  const c = useColors();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 24, backgroundColor: c.bg }}>
      <Logo height={64} />
      <ActivityIndicator color={c.accent} accessibilityLabel="Yükleniyor" />
    </View>
  );
}
export function SessionError({ text }: { text?: string }) {
  const { sessionError, loadSession, refresh } = useApp();
  return <Frame><ErrorBox text={text ?? sessionError} retry={() => (refresh(), void loadSession())} /></Frame>;
}
export const cleanUsername = (v: string) => v.trim().replace(/^@/, "");
/** Shown before anything else until the account has chosen its @username. */
export function UsernameSetup() {
  const { signOut, refresh, busy } = useApp();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const name = cleanUsername(value);
  return (
    <Frame>
      <Panel>
        <T kind="h2">Kullanıcı adını belirle</T>
        <T>HotCollect'te seni bu adla bulacaklar. Devam etmek için önce bir kullanıcı adı seç.</T>
        <Field label="Kullanıcı adı" value={value} onChangeText={setValue} maxLength={40} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" placeholder="@kullanici-adi"
          hint={`3–40 karakter; harf, rakam ve tire. Adresin: ${API_URL}/u/${name || "kullanici-adi"}`} />
        {error ? <ErrorBox text={error} /> : null}
        <Button kind="primary" title="Devam et" loading={saving} disabled={name.length < 3} onPress={async () => {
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
        <Button kind="link" title="Oturumu kapat" disabled={busy} onPress={() => confirm("Oturumu kapat", "Bu cihazdaki oturumun kapatılsın mı?", "Oturumu kapat", () => void signOut())} />
      </Panel>
    </Frame>
  );
}
