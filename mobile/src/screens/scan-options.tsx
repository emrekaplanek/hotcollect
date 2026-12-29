import { type LucideIcon, ScanSearch, SearchX, TriangleAlert } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, Pressable, useWindowDimensions, View } from "react-native";
import type { Row as Data } from "@/lib/api";
import { type Session, useApp, useColors } from "@/lib/state";
import { Check2, T } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";

export const IDENTIFIED = "Aracı yapay zekâ ile tespit ettik ancak koleksiyonda bulunmuyor";
/** AI can follow when a free scan or a Hot Point is left; Pro has no count (null). */
export const canUseAi = (m: Data | null) => m?.aiLeft !== 0 || Number(m?.hotPoints) > 0;
export const paysWithPoint = (m: Data | null) => m?.aiLeft === 0 && Number(m?.hotPoints) > 0;
/** Part of every consent text. On Google's free service the photos may also be used by Google, so it must say so. */
export const scanNotice = (session: Session | null) =>
  "Fotoğraflarım 30 gün saklanır ve kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir." +
  (session?.aiTrial ? " Deneme sürümünde Google'ın ücretsiz hizmeti kullanılır: Google fotoğrafları kendi ürünlerini geliştirmek için kullanabilir ve çalışanları inceleyebilir. 18 yaşından büyüğüm; fotoğrafta kişi, plaka veya özel bilgi yok." : "");

/** Stands right above "Analizi Başlat": AI only runs when this is ticked and the device found nothing. */
export function AiConsent({ text, value, onChange, disabled }: { text: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { session, membership } = useApp();
  return (
    <>
      {/* Small, so that the button below stays on the first screen of a phone. */}
      <Check2 small label={`${text} ${scanNotice(session)}`} value={value} disabled={disabled} onChange={onChange} />
      {value && paysWithPoint(membership) ? <T kind="strong">Ücretsiz yapay zekâ hakkın bitti. Yapay zekâ devreye girerse 1 Hot Point kullanılır; {membership?.hotPoints} puanın var. Sonuç alınamazsa puanın geri verilir.</T> : null}
    </>
  );
}
/** The most important button of the app: nothing else on the scan screen is this large. */
export function StartButton({ working, onPress }: { working: boolean; onPress: () => void }) {
  const c = useColors();
  const title = working ? "Analiz sürüyor…" : "Analizi Başlat";
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled: working, busy: working }} disabled={working} onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 72, paddingHorizontal: 16, paddingVertical: 12, borderRadius: radius.m, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12,
        opacity: working ? 0.6 : pressed ? 0.8 : 1, shadowColor: c.accent, shadowOpacity: 0.45, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8,
      })}>
      {working ? <ActivityIndicator color={c.onAccent} /> : <ScanSearch size={28} color={c.onAccent} />}
      <T kind="h2" color={c.onAccent} style={{ flexShrink: 1 }}>{title}</T>
    </Pressable>
  );
}
/** The ways to go on when the member does not like the outcome: equal tiles, never hidden in a menu. */
export function ScanOptions({ title, text, children }: { title: string; text?: string; children: React.ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: 10, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16, marginTop: 4 }}>
      <View><T kind="h3">{title}</T>{text ? <T kind="muted">{text}</T> : null}</View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>{children}</View>
    </View>
  );
}
export function ScanOption({ icon: Icon, title, hint, disabled, onPress }: { icon: LucideIcon; title: string; hint: string; disabled?: boolean; onPress: () => void }) {
  const c = useColors();
  const large = useWindowDimensions().fontScale > 1.3;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => ({ width: large ? "100%" : "48%", minHeight: 124, padding: 12, gap: 4, borderRadius: radius.m, borderWidth: 2, borderColor: c.accent, backgroundColor: pressed ? c.accentSoft : c.surface, opacity: disabled ? 0.5 : 1 })}>
      <Icon size={24} color={c.accentText} />
      <T kind="strong" style={{ fontFamily: fonts.bold }}>{title}</T>
      <T kind="small">{hint}</T>
    </Pressable>
  );
}
/** A scan that ended without a car. It must catch the eye at once, so it is the largest text on the screen. */
export function ScanOutcome({ title, text, note, problem, children }: { title: string; text?: string; note?: string; problem?: boolean; children?: React.ReactNode }) {
  const c = useColors();
  const Icon = problem ? TriangleAlert : SearchX;
  return (
    <View style={{ gap: 10, padding: 18, borderRadius: radius.m, borderWidth: 3, borderColor: c.accent, backgroundColor: c.accentSoft }}>
      <Icon size={40} color={c.accentText} />
      <T kind="h1" accessibilityRole="header" accessibilityLiveRegion="assertive">{title}</T>
      {text ? <T>{text}</T> : null}
      {note ? <T kind="small">{note}</T> : null}
      {children}
    </View>
  );
}
