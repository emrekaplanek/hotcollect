import { getCulture } from '../lib/locale-core';
import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { ArrowUpRight, ChevronLeft, ChevronRight, Heart, MessageCircle, Pause, Play, Users } from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { AppState, PanResponder, View } from "react-native";
import { query, type Row as Data } from "@/lib/api";
import { catalogRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { accountKey, usePreference } from "@/lib/storage";
import { details } from "@/lib/tools";
import { Badge, Button, Empty, IconButton, Panel, Resource, Row, Section, T, Tap } from "@/ui/kit";
import { fonts, useReducedMotion } from "@/ui/theme";
import { Avatar, BodyColor, RemoteImage, VehicleImage } from "@/ui/vehicle";

export function GettingStarted({ count, force = false }: { count?: number; force?: boolean }) {
  useHCTranslation(["common","home"]);

  const { session } = useApp();
  const router = useRouter();
  const [dismissed, setDismissed, ready] = usePreference(accountKey(session?.publicId, "welcome"), false);
  if (!force && (!ready || count !== 0 || dismissed)) return null;
  const Step = ({ n, title, text, links }: { n: number; title: string; text: string; links: [string, string][] }) => (
    <View style={{ gap: 6 }}>
      <T kind="h3">{n}. {_ui(title)}</T>
      <T>{_ui(text)}</T>
      {session?.authenticated ? <Row wrap>{links.map(([label, to]) => <Button key={to} compact title={_ui(label)} onPress={() => router.navigate(to as Href)} />)}</Row> : null}
    </View>
  );
  return (
    <Panel>
      <T kind="h2">{_t("m_b20e3f7f")}</T>
      <T><T kind="strong">{_t("m_53ef680f")}</T>{_t("m_c9dcb0ec")}{" "}<T kind="strong">{_t("m_c21490b6")}</T>{_t("m_13c64e17")}</T>
      <Step n={1} title={_t("m_633b4cec")} text={_t("m_d4dfed91")} links={[[_t("m_087021e1"), "/catalog"], [_t("m_4ca4910c"), "/scan"]]} />
      <Step n={2} title={_t("m_45333359")} text={_t("m_ca1bb575")} links={[[_t("m_6ec6d0bb"), "/collection"]]} />
      <Step n={3} title={_t("m_2c600548")} text={_t("m_d9a5a38f")} links={[[_t("m_9d8bad15"), "/lists"]]} />
      {force ? null : <Button title={_t("m_36a489a5")} onPress={() => setDismissed(true)} />}
      <T kind="small">{_t("m_5a4222d2")}</T>
    </Panel>
  );
}

const YEAR = 2027;
const selections = [
  { label: "Super Treasure Hunt", short: "STH", gold: true },
  { label: "Treasure Hunt", short: "TH", gold: false },
  { label: "Chase", short: "CHASE", gold: false },
];
export function HomeSpotlight() {
  useHCTranslation(["common","home"]);

  const { revision, wish, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const reduced = useReducedMotion();
  const path = (rarity: string) => "/catalog?" + query({ year: YEAR, rarity, pageSize: 8 });
  const states = [useResource<Data>(path(selections[0].label), revision), useResource<Data>(path(selections[1].label), revision), useResource<Data>(path(selections[2].label), revision)];
  const slides = useMemo(() => states.flatMap((s, i) => (s.data?.items ?? []).map((item: Data) => ({ item, selection: selections[i] }))), [states[0].data, states[1].data, states[2].data]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = useRef(0);
  count.current = slides.length;
  useEffect(() => {
    if (slides.length < 2 || reduced || paused) return;
    const timer = setInterval(() => AppState.currentState === "active" && setIndex((i) => (i + 1) % slides.length), 5000);
    return () => clearInterval(timer);
  }, [slides.length, reduced, paused]);
  const move = (n: number) => setIndex((i) => (i + n + count.current) % Math.max(1, count.current));
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_, g) => Math.abs(g.dx) > 60 && move(g.dx < 0 ? 1 : -1),
  })).current;
  const at = slides.length ? index % slides.length : 0;
  const current = slides[at];
  if (!current)
    return (
      <Panel>
        <T kind="h2">{_t("m_7523594e")}</T>
        <T kind="muted">{states.some((s) => s.loading) ? _t("m_11f4dc9b") : states.some((s) => s.error) ? _t("m_09932a42") : _t("m_9094a11d")}</T>
        <Button icon={ArrowUpRight} title={_t("m_d2fe2266", {p0: YEAR})} onPress={() => router.navigate(catalogRoute(`year=${YEAR}`) as Href)} />
      </Panel>
    );
  const { item, selection } = current;
  const v = item.catalog || {};
  const open = () => router.push(`/vehicle/${item.variant_id}`);
  return (
    <View {...pan.panHandlers} accessibilityLabel={_t("m_06f0e42b", {p0: YEAR})}>
      <Panel style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        <Row style={{ paddingHorizontal: 16, paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: c.line }}>
          <T kind="h3" style={{ flex: 1 }}>{_t("m_c96fc446", {p0: YEAR})}</T>
          <Button kind="link" title={_t("m_c887d6f4")} label={_t("m_88891773", {p0: YEAR})} onPress={() => router.navigate(catalogRoute(`year=${YEAR}`) as Href)} />
        </Row>
        <Tap label={_t("m_e13827ac", {p0: v.title || _ui("Araç")})} onPress={open} style={{ aspectRatio: 1.75, backgroundColor: c.photo, padding: 10 }}><VehicleImage key={item.variant_id} item={item} /></Tap>
        <View style={{ padding: 16, gap: 12 }}>
        <Row wrap gap={6}>
          <Badge tone={selection.gold ? "gold" : "accent"} text={_ui(selection.label)} />
          {item.owned ? <Badge tone="owned" text={_t("m_f503022b")} /> : null}
        </Row>
        <View style={{ gap: 4, minHeight: 116 }}>
          <T kind="h1">{v.title || _t("m_34fe914a")}</T>
          <BodyColor name={v.body_color} />
          <T kind="muted">{[v.series_name, v.wheel_types].filter(Boolean).join(", ")}</T>
          {v.sku ? <T kind="small">{details(v.sku, v.series_index)}</T> : null}
        </View>
        <Row wrap>
          <Button kind="primary" title={_t("m_e944f2e3")} onPress={open} style={{ flexGrow: 1 }} />
          <Button icon={Heart} title={_t("m_01c8e885")} disabled={busy} onPress={() => void wish(item)} style={{ flexGrow: 1 }} />
        </Row>
        <Row wrap style={{ justifyContent: "space-between" }}>
          <Row gap={6}>
            {selections.map((s, i) => {
              const first = slides.findIndex((x) => x.selection === s);
              return <Button key={s.short} compact title={_t("m_9b637590", {p0: s.short, p1: states[i].data?.total ?? 0})} label={_t("m_e5e9b239", {p0: s.label, p1: states[i].data?.total ?? 0})} selected={selection === s} disabled={first < 0} onPress={() => setIndex(first)} />;
            })}
          </Row>
          <Row gap={2}>
            {reduced ? null : <IconButton plain icon={paused ? Play : Pause} label={paused ? _t("m_a5b98104") : _t("m_58a1a8f5")} onPress={() => setPaused(!paused)} />}
            <IconButton plain icon={ChevronLeft} label={_t("m_fb266de5")} disabled={slides.length < 2} onPress={() => move(-1)} />
            <T kind="small">{at + 1}/{slides.length}</T>
            <IconButton plain icon={ChevronRight} label={_t("m_5064d5b8")} disabled={slides.length < 2} onPress={() => move(1)} />
          </Row>
        </Row>
        <T kind="small">{_t("m_d44f7537", {p0: YEAR})}</T>
        </View>
      </Panel>
    </View>
  );
}

export function HomeCommunity() {
  useHCTranslation(["common","home"]);

  const { revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const state = useResource<Data>("/community/content?latest=true&pageSize=3&page=1", revision);
  return (
    <Section title={_t("m_28e45de0")} action={_t("m_f591775b")} onAction={() => router.navigate("/community?tab=feed")}>
      <Resource state={state}>
        {(d) => d.items?.length ? d.items.map((p: Data) => (
          <Panel key={p.id}>
            <Tap disabled={!p.author_username} label={_t("m_309250dc", {p0: p.author_name || "Koleksiyoncu"})} onPress={() => router.push(`/u/${encodeURIComponent(p.author_username)}`)} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 }}>
              <Avatar name={p.author_name} picture={p.author_picture} size={36} />
              <T style={{ flex: 1, fontFamily: fonts.bold }}>{p.author_name || "Koleksiyoncu"}</T>
              <T kind="small">{new Date(p.created_at).toLocaleDateString(getCulture(), { day: "numeric", month: "short" })}</T>
            </Tap>
            {p.has_image ? <RemoteImage path={`/community/content/${p.id}/image`} label={_t("m_0f9f2eec", {p0: p.title})} /> : null}
            <Tap label={_t("m_c59f7e18", {p0: p.title})} onPress={() => router.push(`/topic/${p.id}`)} style={{ gap: 6 }}>
              <T kind="h3">{p.title}</T>
              <T numberOfLines={4}>{p.body}</T>
              <Row><MessageCircle size={16} color={c.accentText} /><T kind="muted" color={c.accentText}>{_t("m_63dc6d1e")}</T></Row>
            </Tap>
          </Panel>
        )) : <Empty icon={Users} title={_t("m_03335b33")} text={_t("m_62d5e62b")} action={_t("m_c15fabd0")} onAction={() => router.navigate("/community?tab=explore")} />}
      </Resource>
    </Section>
  );
}
