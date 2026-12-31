import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { ChevronLeft, ChevronRight, Layers } from "lucide-react-native";
import React, { useState } from "react";
import { View } from "react-native";
import { query, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { details } from "@/lib/tools";
import { Empty, ErrorBox, IconButton, Panel, Row, Skeleton, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { VehicleImage } from "@/ui/vehicle";

export function Progress({ value, label }: { value: number; label: string }) {
  useHCTranslation(["common","series"]);

  const c = useColors();
  const percent = Math.max(0, Math.min(100, value));
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={_ui(label)} accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }} style={{ height: 4, borderRadius: 2, backgroundColor: c.hover, overflow: "hidden" }}>
      <View style={{ width: `${percent}%`, height: 4, backgroundColor: c.accent }} />
    </View>
  );
}
export const seriesRoute = (s: Data) => ("/series?" + query({ name: s.name, year: s.year, segment: s.segment })) as Href;
export function CollectionSeries({ title = _t("m_26ca305d"), showEmpty = false }: { title?: string; showEmpty?: boolean }) {
  useHCTranslation(["common","series"]);

  const { revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const [page, setPage] = useState(1);
  const state = useResource<Data>("/collection/series?page=" + page, revision);
  const items: Data[] = state.data?.items ?? [];
  if (!items.length && !state.error && page === 1) {
    if (!showEmpty) return null;
    if (state.loading) return <Skeleton />;
    return <Empty icon={Layers} title={_t("m_df095def")} text={_t("m_7e599edc")} action={_t("m_087021e1")} onAction={() => router.navigate("/catalog")} />;
  }
  return (
    <View style={{ gap: 12 }}>
      <Row>
        <T kind="h2" style={{ flex: 1 }}>{title}</T>
        {page > 1 || state.data?.hasMore ? (
          <>
            <IconButton icon={ChevronLeft} label={_t("m_374c4dfd")} disabled={page === 1 || state.loading} onPress={() => setPage(page - 1)} />
            <IconButton icon={ChevronRight} label={_t("m_d618bb0a")} disabled={!state.data?.hasMore || state.loading} onPress={() => setPage(page + 1)} />
          </>
        ) : null}
      </Row>
      {state.error ? <ErrorBox text={_t("m_6880dba4")} /> : null}
      {items.map((s) => {
        const complete = s.verified && s.owned === s.total;
        const scope = details(s.year, s.segment) || _t("m_6971184d");
        return (
          <Tap key={JSON.stringify([s.name, s.year, s.segment])} onPress={() => router.push(seriesRoute(s))} label={_t("m_3c162344", {p0: s.name, p1: scope, p2: s.owned, p3: s.total, p4: s.verified ? _t("m_db5d5714") : _t("m_ccdca554")})}>
            <Panel style={{ padding: 0, gap: 0, overflow: "hidden", borderRadius: radius.m }}>
              <Row gap={14} style={{ paddingRight: 16, minHeight: 96 }}>
                {s.preview_id ? <View style={{ width: 116, alignSelf: "stretch", backgroundColor: c.photo }}><View style={{ position: "absolute", top: 6, bottom: 6, left: 6, right: 6 }}><VehicleImage item={{ variant_id: s.preview_id, catalog: { title: s.name } }} /></View></View> : <View style={{ paddingLeft: 16 }}><Layers size={28} color={c.muted} /></View>}
                <View style={{ flex: 1, gap: 3, paddingVertical: 12 }}>
                  <T kind="h3">{s.name}</T>
                  <T kind="small">{scope}</T>
                  <T kind="small" color={complete ? c.success : undefined} style={complete ? { fontFamily: fonts.bold } : undefined}>{s.verified ? (complete ? _t("m_6eae7c28") : _t("m_f5e70f93")) : _t("m_540a62cf")}</T>
                </View>
                <View style={{ alignItems: "center" }}>
                  <T kind="h2">{s.owned}<T kind="muted">/{s.total}</T></T>
                </View>
              </Row>
              {s.verified ? <Progress value={Number(s.progress)} label={_t("m_2a76b302", {p0: s.name})} /> : null}
            </Panel>
          </Tap>
        );
      })}
    </View>
  );
}
