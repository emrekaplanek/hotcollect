import { getCulture } from '../lib/locale-core';
import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { Check, ChevronDown, ChevronLeft, ChevronRight, type LucideIcon, Search, X } from "lucide-react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, type StyleProp, Switch, Text, TextInput,
  type TextInputProps, type TextProps, useWindowDimensions, View, type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { type ResourceState, useApp, useColors } from "@/lib/state";
import { PAGE_SIZES, pageNumbers } from "@/lib/tools";
import { fonts, radius, TOUCH } from "./theme";

/* Text ------------------------------------------------------------------ */
type Kind = "body" | "small" | "muted" | "strong" | "eyebrow" | "h1" | "h2" | "h3";
const kinds: Record<Kind, object> = {
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 },
  muted: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  strong: { fontFamily: fonts.bold, fontSize: 16, lineHeight: 22 },
  eyebrow: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, letterSpacing: 0.6 },
  h1: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.4 },
  h2: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26 },
  h3: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 21 },
};
export function T({ kind = "body", color, style, ...rest }: TextProps & { kind?: Kind; color?: string }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const tone = color ?? (kind === "muted" || kind === "small" ? c.muted : kind === "eyebrow" ? c.accentText : c.text);
  return <Text accessibilityRole={kind.startsWith("h") ? "header" : undefined} {...rest} style={[kinds[kind], { color: tone }, style]} />;
}

/* Buttons --------------------------------------------------------------- */
type ButtonProps = {
  title: string; onPress: () => void; icon?: LucideIcon; kind?: "primary" | "plain" | "danger" | "link"; disabled?: boolean; loading?: boolean; label?: string; compact?: boolean; selected?: boolean; style?: StyleProp<ViewStyle>;
};
export function Button({ title, onPress, icon: Icon, kind = "plain", disabled, loading, label, compact, selected, style }: ButtonProps) {
  useHCTranslation(["common"]);

  const c = useColors();
  const ink = kind === "primary" ? c.onAccent : kind === "danger" ? c.error : kind === "link" || selected ? c.accentText : c.text;
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={_ui(label ?? title)} accessibilityState={{ disabled: !!off, busy: !!loading, selected }}
      disabled={off} onPress={onPress}
      style={({ pressed }) => [
        { minHeight: TOUCH, paddingHorizontal: kind === "link" ? 4 : compact ? 12 : 16, paddingVertical: 9, borderRadius: radius.s, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
        kind === "primary" ? { backgroundColor: c.accent } : kind !== "link" ? { backgroundColor: selected ? c.accentSoft : c.surface, borderWidth: 1, borderColor: selected ? c.accent : c.line } : null,
        { opacity: off ? 0.5 : pressed ? 0.75 : 1 }, style,
      ]}
    >
      {loading ? <ActivityIndicator size="small" color={ink} /> : Icon ? <Icon size={18} color={ink} /> : null}
      <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: ink, flexShrink: 1, textAlign: "center" }}>{_ui(title)}</Text>
    </Pressable>
  );
}
export function IconButton({ icon: Icon, label, onPress, disabled, selected, color, size = 21, plain, style }: {
  icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean; selected?: boolean; color?: string; size?: number; plain?: boolean; style?: StyleProp<ViewStyle>;
}) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={_ui(label)} accessibilityState={{ disabled: !!disabled, selected }} disabled={disabled} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [
        { width: TOUCH, height: TOUCH, borderRadius: radius.s, alignItems: "center", justifyContent: "center", opacity: disabled ? 0.4 : pressed ? 0.65 : 1 },
        plain ? null : { borderWidth: 1, borderColor: selected ? c.accent : c.line, backgroundColor: selected ? c.accentSoft : c.surface }, style,
      ]}
    >
      <Icon size={size} color={color ?? (selected ? c.accentText : c.text)} />
    </Pressable>
  );
}
export function Tap({ children, onPress, label, style, disabled, hint }: { children: React.ReactNode; onPress: () => void; label?: string; hint?: string; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  useHCTranslation(["common"]);

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={_ui(label)} accessibilityHint={_ui(hint)} disabled={disabled} onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.75 : 1 }, style]}>
      {children}
    </Pressable>
  );
}
export const confirm = (title: string, message: string, action: string, run: () => void, destructive = true) =>
  Alert.alert(title, message, [{ text: _t("m_5ad62e9f"), style: "cancel" }, { text: action, style: destructive ? "destructive" : "default", onPress: run }]);

/* Layout ---------------------------------------------------------------- */
export const Row = ({ children, style, gap = 8, wrap }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; gap?: number; wrap?: boolean }) => (
  <View style={[{ flexDirection: "row", alignItems: "center", gap, flexWrap: wrap ? "wrap" : "nowrap" }, style]}>{children}</View>
);
export function Panel({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return <View style={[{ backgroundColor: c.surface, borderRadius: radius.l, borderWidth: 1, borderColor: c.line, padding: 16, gap: 12 }, style]}>{children}</View>;
}
export function Section({ title, action, onAction, children }: { title: string; action?: string; onAction?: () => void; children: React.ReactNode }) {
  useHCTranslation(["common"]);

  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: "space-between" }}>
        <T kind="h2" style={{ flex: 1 }}>{title}</T>
        {action && onAction ? <Button kind="link" title={action} onPress={onAction} /> : null}
      </Row>
      {children}
    </View>
  );
}
/** Pull to refresh; the spinner follows the pull, not background loads. */
export function useRefresher() {
  const { refresh, loadSession } = useApp();
  const c = useColors();
  const [pulling, setPulling] = useState(false);
  return (
    <RefreshControl
      refreshing={pulling} tintColor={c.accent} colors={[c.accent]}
      onRefresh={() => {
        setPulling(true);
        refresh();
        void loadSession().finally(() => setPulling(false));
      }}
    />
  );
}
export const MAX_WIDTH = 960;
export function Screen({ children, title, subtitle, scrollRef }: { children: React.ReactNode; title?: string; subtitle?: string; scrollRef?: React.Ref<ScrollView> }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const insets = useSafeAreaInsets();
  const refresher = useRefresher();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined} keyboardVerticalOffset={insets.top + 44}>
      <ScrollView
        ref={scrollRef} refreshControl={refresher} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        contentContainerStyle={{ padding: 16, paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: 32 + insets.bottom, gap: 20, width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center" }}
      >
        {title ? <Heading title={title} subtitle={subtitle} /> : null}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export const Heading = ({ title, subtitle, right }: { title: string; subtitle?: string; right?: React.ReactNode }) => (
  <Row style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
    <View style={{ flex: 1, gap: 4 }}>
      <T kind="h1">{title}</T>
      {subtitle ? <T kind="muted">{subtitle}</T> : null}
    </View>
    {right}
  </Row>
);

/* States ---------------------------------------------------------------- */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={_t("m_f966496b")} style={{ gap: 12 }}>
      {Array.from({ length: rows }, (_, i) => <View key={i} style={{ height: 96, borderRadius: radius.l, backgroundColor: c.hover }} />)}
    </View>
  );
}
export function ErrorBox({ text, retry }: { text: string; retry?: () => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: c.errorSoft, borderRadius: radius.m, padding: 14, gap: 8 }}>
      <T color={c.error}>{_ui(text)}</T>
      {retry ? <Button title={_t("m_30cd1f85")} onPress={retry} /> : null}
    </View>
  );
}
export function Empty({ title, text, icon: Icon, action, onAction }: { title: string; text?: string; icon?: LucideIcon; action?: string; onAction?: () => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 28, paddingHorizontal: 16 }}>
      {Icon ? <Icon size={40} color={c.muted} strokeWidth={1.4} /> : null}
      <T kind="h3" style={{ textAlign: "center" }}>{title}</T>
      {text ? <T kind="muted" style={{ textAlign: "center" }}>{_ui(text)}</T> : null}
      {action && onAction ? <Button kind="primary" title={action} onPress={onAction} /> : null}
    </View>
  );
}
export function Resource<D>({ state, children, rows }: { state: ResourceState<D>; children: (data: D) => React.ReactNode; rows?: number }) {
  useHCTranslation(["common"]);

  const { refresh } = useApp();
  if (state.data === null) {
    if (state.error) return <ErrorBox text={state.error} retry={refresh} />;
    return <Skeleton rows={rows} />;
  }
  return (
    <>
      {state.error ? <ErrorBox text={_t("m_cc736bd5", {p0: state.error})} retry={refresh} /> : null}
      {children(state.data)}
    </>
  );
}
/** Loads again when the person comes back to this screen. */
export function useFocusRevision() {
  const [visit, setVisit] = useState(0);
  useFocusEffect(useCallback(() => setVisit((v) => v + 1), []));
  return visit;
}

/* Forms ----------------------------------------------------------------- */
export function Field({ label, hint, multiline, style, ...rest }: TextInputProps & { label: string; hint?: string }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T kind="small" color={c.text} style={{ fontFamily: fonts.medium }}>{_ui(label)}</T>
      <TextInput
        accessibilityLabel={_ui(label)} accessibilityHint={_ui(hint)} multiline={multiline} placeholderTextColor={c.muted} {...rest}
        onFocus={(e) => (setFocused(true), rest.onFocus?.(e))} onBlur={(e) => (setFocused(false), rest.onBlur?.(e))}
        style={[{
          minHeight: multiline ? 96 : 48, borderWidth: 1, borderColor: focused ? c.accent : c.line, borderRadius: radius.s, paddingHorizontal: 14, paddingVertical: 11,
          color: c.text, backgroundColor: c.surface, fontFamily: fonts.regular, fontSize: 16, textAlignVertical: multiline ? "top" : "center", opacity: rest.editable === false ? 0.6 : 1,
        }, style]}
      />
      {hint ? <T kind="small">{_ui(hint)}</T> : null}
    </View>
  );
}
export function SearchBox({ value, onChange, placeholder, label, onSubmit }: { value: string; onChange: (v: string) => void; placeholder: string; label: string; onSubmit?: (text: string) => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  // Android wraps a long hint and cuts its second line.
  const large = useWindowDimensions().fontScale > 1.3;
  return (
    <Row style={{ backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: radius.s, paddingLeft: 12, minHeight: 48 }}>
      <Search size={19} color={c.muted} />
      <TextInput
        accessibilityLabel={_ui(label)} value={value} onChangeText={onChange} placeholder={large ? _t("m_ccdebc85") : placeholder} placeholderTextColor={c.muted} returnKeyType="search" onSubmitEditing={(e) => onSubmit?.(e.nativeEvent.text)} autoCorrect={false} autoCapitalize="none"
        style={{ flex: 1, color: c.text, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 11 }}
      />
      {value ? <IconButton plain icon={X} size={18} label={_t("m_eab7f0cb")} onPress={() => onChange("")} /> : null}
    </Row>
  );
}
export function Check2({ label, value, onChange, disabled, small, numberOfLines }: { label: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; small?: boolean; numberOfLines?: number }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox" accessibilityState={{ checked: value, disabled: !!disabled }} accessibilityLabel={_ui(label)} disabled={disabled} onPress={() => onChange(!value)}
      style={{ flexDirection: "row", gap: 12, alignItems: "center", minHeight: TOUCH, opacity: disabled ? 0.5 : 1 }}
    >
      <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: value ? c.accent : c.muted, backgroundColor: value ? c.accent : "transparent", alignItems: "center", justifyContent: "center" }}>
        {value ? <Check size={16} strokeWidth={3} color={c.onAccent} /> : null}
      </View>
      <T kind={small ? "small" : undefined} numberOfLines={numberOfLines} style={{ flex: 1 }}>{_ui(label)}</T>
    </Pressable>
  );
}
export function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <Row style={{ minHeight: 48, justifyContent: "space-between" }} gap={12}>
      <View style={{ flex: 1 }}>
        <T>{_ui(label)}</T>
        {hint ? <T kind="small">{_ui(hint)}</T> : null}
      </View>
      <Switch accessibilityLabel={_ui(label)} value={value} onValueChange={onChange} disabled={disabled} trackColor={{ true: c.accent, false: c.line }} thumbColor="#ffffff" />
    </Row>
  );
}
export type Option = { value: string; label: string; localize?: boolean };
export const opts = (pairs: [string, string][]): Option[] => pairs.map(([value, label]) => ({ value, label, localize:true }));
/** One or several choices in a sheet; long lists get a search box. */
export function Select({ label, options, value, onChange, multi, placeholder = _t("m_c887d6f4"), disabled, hideLabel }: {
  label: string; options: Option[]; value: string | string[]; onChange: (v: any) => void; multi?: boolean; placeholder?: string; disabled?: boolean; hideLabel?: boolean;
}) {
  useHCTranslation(["common"]);

  const c = useColors();
  const [open, setOpen] = useState(false);
  const [find, setFind] = useState("");
  const selected = Array.isArray(value) ? value : value === "" ? [] : [value];
  const displayOptions=useMemo(()=>options.map(o=>({...o,label:o.localize?_ui(o.label):o.label})),[options,getCulture()]);
  const shown = useMemo(() => {
    const needle = find.trim().toLocaleLowerCase(getCulture());
    return needle ? displayOptions.filter((o) => o.label.toLocaleLowerCase(getCulture()).includes(needle)) : displayOptions;
  }, [displayOptions, find, getCulture()]);
  const text = !Array.isArray(value)
    ? (displayOptions.find((o) => o.value === value)?.label ?? placeholder)
    : selected.length === 0 ? placeholder : selected.length === 1 ? (displayOptions.find((o) => o.value === selected[0])?.label ?? selected[0]) : _t("m_d6c24fb8", {p0: selected.length});
  const pick = (v: string) => {
    if (multi) onChange(selected.includes(v) ? selected.filter((x) => x !== v) : [...selected, v]);
    else {
      onChange(v);
      setOpen(false);
    }
  };
  return (
    <View style={{ gap: 6 }}>
      {hideLabel ? null : <T kind="small" color={c.text} style={{ fontFamily: fonts.medium }}>{_ui(label)}</T>}
      <Pressable
        accessibilityRole="button" accessibilityLabel={_t("m_b8724528", {p0: label, p1: text})} accessibilityHint={_t("m_8fcff7ce")} disabled={disabled} onPress={() => (setFind(""), setOpen(true))}
        style={{ minHeight: 48, borderWidth: 1, borderColor: selected.length && multi ? c.accent : c.line, borderRadius: radius.s, paddingHorizontal: 14, paddingVertical: 10, flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: c.surface, opacity: disabled ? 0.5 : 1 }}
      >
        <T style={{ flexGrow: 1, flexShrink: 1 }} numberOfLines={hideLabel ? 1 : 2}>{text}</T>
        <ChevronDown size={18} color={c.muted} />
      </Pressable>
      <Sheet title={_ui(label)} visible={open} close={() => setOpen(false)} scroll={false}>
        {options.length > 8 ? <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}><SearchBox label={_t("m_430366a3", {p0: label})} placeholder={_t("m_0328035f", {p0: label})} value={find} onChange={setFind} /></View> : null}
        <FlatList
          data={shown} keyExtractor={(o) => o.value} keyboardShouldPersistTaps="handled" initialNumToRender={20}
          ListEmptyComponent={<T kind="muted" style={{ padding: 16 }}>{_t("m_f031050e")}</T>}
          renderItem={({ item }) => {
            const on = selected.includes(item.value) || (!Array.isArray(value) && value === item.value);
            return (
              <Pressable
                accessibilityRole={multi ? "checkbox" : "radio"} accessibilityState={{ checked: on }} accessibilityLabel={item.label} onPress={() => pick(item.value)}
                style={{ minHeight: 50, paddingHorizontal: 18, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 12, borderBottomWidth: 1, borderBottomColor: c.line }}
              >
                <T style={{ flex: 1, fontFamily: on ? fonts.bold : fonts.regular }}>{item.label}</T>
                {on ? <Check size={20} color={c.accentText} /> : null}
              </Pressable>
            );
          }}
        />
        {multi ? (
          <Row style={{ padding: 16 }}>
            {selected.length ? <Button title={_t("m_31631448", {p0: selected.length})} onPress={() => onChange([])} style={{ flex: 1 }} /> : null}
            <Button kind="primary" title={_t("m_f976bce7")} onPress={() => setOpen(false)} style={{ flex: 1 }} />
          </Row>
        ) : null}
      </Sheet>
    </View>
  );
}
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function DateField({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const { dark } = useApp();
  const [open, setOpen] = useState(false);
  const date = value ? new Date(value + "T12:00:00") : new Date();
  const show = () => {
    if (Platform.OS === "android") DateTimePickerAndroid.open({ value: date, mode: "date", onChange: (e, d) => e.type === "set" && d && onChange(iso(d)) });
    else setOpen(!open);
  };
  return (
    <View style={{ gap: 6 }}>
      <T kind="small" color={c.text} style={{ fontFamily: fonts.medium }}>{_ui(label)}</T>
      <Row>
        <Button title={value ? new Date(value + "T12:00:00").toLocaleDateString(getCulture()) : _t("m_c4c2541c")} label={_t("m_b8724528", {p0: label, p1: value ?? _t("m_8f4fc576")})} onPress={show} style={{ flex: 1 }} />
        {value ? <IconButton icon={X} label={_t("m_d7874247", {p0: label})} onPress={() => onChange(null)} /> : null}
      </Row>
      {open ? <DateTimePicker value={date} mode="date" display="inline" locale={getCulture()} accentColor={c.accent} themeVariant={dark ? "dark" : "light"} onChange={(_, d) => d && onChange(iso(d))} /> : null}
    </View>
  );
}
export function Segments({ items, value, onChange, label }: { items: [string, string][]; value: string; onChange: (v: string) => void; label: string }) {
  useHCTranslation(["common"]);

  const c = useColors();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={_ui(label)} contentContainerStyle={{ gap: 8 }} style={{ flexGrow: 0 }}>
      {items.map(([id, text]) => {
        const on = id === value;
        return (
          <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={_ui(text)} onPress={() => onChange(id)}
            style={{ minHeight: TOUCH, justifyContent: "center", paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.accentSoft : c.surface }}>
            <Text style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 15, color: on ? c.accentText : c.text }}>{_ui(text)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
export function Chips({ items, clear }: { items: { id: string; label: string; remove: () => void }[]; clear?: () => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  if (!items.length) return null;
  return (
    <Row wrap>
      {items.map((i) => (
        <Pressable key={i.id} accessibilityRole="button" accessibilityLabel={_t("m_270a5631", {p0: i.label})} onPress={i.remove} hitSlop={4}
          style={{ minHeight: 38, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: c.accentSoft }}>
          <T kind="small" color={c.accentText} style={{ fontFamily: fonts.medium, flexShrink: 1 }}>{_ui(i.label)}</T>
          <X size={15} color={c.accentText} />
        </Pressable>
      ))}
      {clear ? <Button kind="link" title={_t("m_590de38c")} onPress={clear} /> : null}
    </Row>
  );
}
export function Badge({ text, tone = "plain" }: { text: string; tone?: "plain" | "gold" | "owned" | "accent" }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const [bg, ink] = { plain: [c.hover, c.text], gold: [c.goldSoft, c.goldInk], owned: [c.owned, "#ffffff"], accent: [c.accentSoft, c.accentText] }[tone];
  return <View style={{ backgroundColor: bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" }}><T kind="small" color={ink} style={{ fontFamily: fonts.medium }}>{_ui(text)}</T></View>;
}

/* Paging ---------------------------------------------------------------- */
export function Pager({ page, total, size = 24, setPage, setSize }: { page: number; total: number; size?: number; setPage: (p: number) => void; setSize?: (n: number) => void }) {
  useHCTranslation(["common"]);

  const pages = Math.max(1, Math.ceil(Number(total || 0) / size));
  // Removing the last item of the last page steps back to a page that exists.
  React.useEffect(() => {
    if (total && page > pages) setPage(pages);
  }, [total, page, pages]);
  if (!total || (pages <= 1 && (!setSize || total <= PAGE_SIZES[0]))) return null;
  return (
    <View style={{ gap: 12, alignItems: "center", paddingVertical: 8 }}>
      {pages > 1 ? (
        <Row wrap gap={6} style={{ justifyContent: "center" }}>
          <IconButton icon={ChevronLeft} label={_t("m_a87c44a3")} disabled={page <= 1} onPress={() => setPage(page - 1)} />
          {pageNumbers(page, pages).map((p) => typeof p === "string"
            ? <T key={p} kind="muted" importantForAccessibility="no">…</T>
            : <Button key={p} compact title={String(p)} label={_t("m_af10ec03", {p0: p})} selected={p === page} onPress={() => p !== page && setPage(p)} style={{ minWidth: TOUCH }} />)}
          <IconButton icon={ChevronRight} label={_t("m_72d4a884")} disabled={page >= pages} onPress={() => setPage(page + 1)} />
        </Row>
      ) : null}
      {setSize ? <View style={{ width: 200 }}><Select label={_t("m_3862a7db")} options={PAGE_SIZES.map((n) => ({ value: String(n), label: _t("count.vehicles", {count: n}) }))} value={String(size)} onChange={(v) => (setSize(Number(v)), setPage(1))} /></View> : null}
    </View>
  );
}
export function Steps({ page, setPage, more }: { page: number; setPage: (p: number) => void; more: boolean }) {
  useHCTranslation(["common"]);

  if (page === 1 && !more) return null;
  return (
    <Row style={{ justifyContent: "center" }} gap={12}>
      <Button compact title={_t("m_2037d289")} disabled={page === 1} onPress={() => setPage(page - 1)} />
      <T kind="muted">{_t("m_af10ec03", {p0: page})}</T>
      <Button compact title={_t("m_c2bc7132")} disabled={!more} onPress={() => setPage(page + 1)} />
    </Row>
  );
}
/** Two columns on phones, more on tablets, one when the text is very large. */
export function useColumns(min = 168) {
  const { width, fontScale } = useWindowDimensions();
  return Math.max(1, Math.min(6, Math.floor((Math.min(width, MAX_WIDTH) - 20) / (min * Math.max(1, fontScale * 0.85)))));
}
export function Grid<I>({ items, render, id, min }: { items: I[]; render: (item: I) => React.ReactNode; id: (item: I) => string; min?: number }) {
  useHCTranslation(["common"]);

  const columns = useColumns(min);
  const rows = Array.from({ length: Math.ceil(items.length / columns) }, (_, r) => items.slice(r * columns, (r + 1) * columns));
  return (
    <View style={{ gap: 12 }}>
      {rows.map((row) => (
        <View key={id(row[0])} style={{ flexDirection: "row", gap: 12 }}>
          {row.map((i) => <View key={id(i)} style={{ flex: 1 }}>{render(i)}</View>)}
          {Array.from({ length: columns - row.length }, (_, n) => <View key={n} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}

/* Sheets ---------------------------------------------------------------- */
export function Sheet({ title, visible = true, close, children, scroll = true }: { title: string; visible?: boolean; close: () => void; children: React.ReactNode; scroll?: boolean }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const { toast } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg, paddingTop: Platform.OS === "android" ? insets.top : 0 }} accessibilityViewIsModal>
        <Row style={{ justifyContent: "space-between", paddingLeft: 18, paddingRight: 10, paddingVertical: 12 }}>
          <T kind="h2" style={{ flex: 1 }}>{title}</T>
          <IconButton plain icon={X} label={_t("m_66e09026")} onPress={close} />
        </Row>
        {scroll ? (
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingTop: 4, paddingBottom: 28 + insets.bottom, gap: 16, width: "100%", maxWidth: 720, alignSelf: "center" }}>{children}</ScrollView>
        ) : <View style={{ flex: 1, paddingBottom: insets.bottom }}>{children}</View>}
        <ToastView text={toast} />
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function ToastView({ text, bottom = 0 }: { text: string; bottom?: number }) {
  useHCTranslation(["common"]);

  const { notify } = useApp();
  const insets = useSafeAreaInsets();
  if (!text) return null;
  return (
    <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: insets.bottom + 16 + bottom, alignItems: "center" }}>
      <View style={{ flexDirection: "row", alignItems: "center", backgroundColor: "#282c33", borderRadius: radius.m, paddingLeft: 16, maxWidth: 560, borderWidth: 1, borderColor: "#4a4e57" }}>
        <T kind="muted" color="#f3f2ee" accessibilityLiveRegion="polite" style={{ flexShrink: 1, paddingVertical: 12 }}>{_ui(text)}</T>
        <IconButton plain icon={X} size={18} color="#f3f2ee" label={_t("m_90ff9319")} onPress={() => notify("")} />
      </View>
    </View>
  );
}
