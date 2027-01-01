import { formatPercent, t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { Info } from "lucide-react-native";
import React from "react";
import { Alert, useWindowDimensions, View } from "react-native";
import type { Row as Data } from "@/lib/api";
import { chartValue, collectionStat, encodeFilters, type Filters, packagingLabels } from "@/lib/filters";
import { KPI_INFO } from "@/lib/kpi";
import { catalogRoute, collectionRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { details, money, number } from "@/lib/tools";
import { Disclosure } from "@/screens/saved-filters";
import { Progress } from "@/screens/series";
import { Button, Grid, IconButton, Panel, Resource, Row, Screen, T, Tap } from "@/ui/kit";
import { fonts } from "@/ui/theme";

const KPIS: [string, string, Filters][] = [
  ["physical_count", "Fiziksel araç", {}], ["variant_count", "Çeşit sayısı", {}], ["model_count", "Farklı model etiketi", {}],
  ["treasure_hunt", "Treasure Hunt", { rarity: "Treasure Hunt" }], ["super_treasure_hunt", "Super Treasure Hunt", { rarity: "Super Treasure Hunt" }],
  ["completed_series", "Tamamlanan seri", { stat: "completedSeries" }], ["carded", "Kartonetli", { packaging: "Carded" }], ["loose", "Kartonetsiz", { packaging: "Loose" }],
];
const CHARTS: [string, string][] = [["brand", "Marka dağılımı"], ["year", "Çıkış yılı dağılımı"], ["series", "Seri dağılımı"], ["packaging", "Ambalaj dağılımı"], ["monthly", "Aylık edinimler"], ["yearly", "Yıllık edinimler"]];

export default function Stats() {
  useHCTranslation(["common"]);

  const { revision } = useApp();
  const c = useColors();
  const router = useRouter();
  // Closed on phones so the page stays short; open where there is room, as on the web.
  const roomy = useWindowDimensions().width >= 760;
  const state = useResource<Data>("/statistics", revision);
  const open = (filters: Filters) => router.navigate(collectionRoute(encodeFilters(filters)) as Href);
  return (
    <Screen title={_t("m_955418ce")} subtitle={_t("m_282f9ed1")}>
      <Resource state={state} rows={4}>
        {(d) => (
          <>
            <Grid items={KPIS} id={(k) => k[0]} min={156} render={([key, label, filters]) => (
              <Panel style={{ flex: 1, gap: 2 }}>
                <Tap label={_t("m_e0a85742", {p0: _ui(label), p1: d.totals[key] ?? _ui("bilinmiyor")})} onPress={() => open(filters)} style={{ flex: 1 }}>
                  <T kind="muted" style={{ paddingRight: 30 }}>{_ui(label)}</T>
                  <T kind="h1">{d.totals[key] === undefined ? "—" : number(d.totals[key])}</T>
                  <T kind="small" color={c.accentText}>{_t("m_738b7309")}</T>
                </Tap>
                <IconButton plain icon={Info} size={18} label={_t("m_707930dd", {p0: _ui(label)})} onPress={() => Alert.alert(_ui(label), _ui(KPI_INFO[key]))} style={{ position: "absolute", right: 0, top: 0 }} />
              </Panel>
            )} />
            <Panel>
              <T kind="h2">{_t("m_df866b5f")}</T>
              {d.spending.length ? d.spending.map((s: Data) => (
                <Tap key={s.currency} label={_t("m_22d8e2c5", {p0: money(s.amount, s.currency), p1: s.priced_count})} onPress={() => open(collectionStat("spending", s.currency))}>
                  <T kind="h2" color={c.accentText}>{money(s.amount, s.currency)}</T>
                  <T kind="muted">{_t("m_9c3af4ae", {p0: s.priced_count})}</T>
                </Tap>
              )) : <T>{_t("m_c7fdb3ab")}</T>}
              <Button kind="link" title={_t("m_820f7e2a", {p0: d.totals.unpriced})} onPress={() => open(collectionStat("unpriced"))} style={{ alignSelf: "flex-start" }} />
              <T kind="small">{_t("m_73d7b026")}</T>
            </Panel>
            {CHARTS.map(([key, title]) => (
              <Disclosure key={key} title={_ui(title)} open={roomy}>
                <Bars kind={key} data={d.charts[key]} open={(label) => open(collectionStat(key, label))} />
                {["monthly", "yearly"].includes(key) ? (
                  <>
                    <T kind="small">{_t("m_85af274b")}</T>
                    <Button kind="link" title={_t("m_c158a871", {p0: d.totals.acquisition_date_fallback ?? 0})} onPress={() => open(collectionStat("dateFallback"))} />
                  </>
                ) : null}
              </Disclosure>
            ))}
            <Disclosure title={_t("m_0f0660d0", {p0: d.series.length})}>
              {!d.series.length ? <T kind="muted">{_t("m_9432da5c")}</T> : null}
              {d.series.map((s: Data, i: number) => {
                const owned = () => open(collectionStat("seriesScope", s.name, { scopeYear: s.year, scopeSegment: s.segment }));
                return (
                  <View key={i} style={{ gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.line }}>
                    <T kind="h3">{s.name}</T>
                    <T kind="small">{details(s.year, s.segment) || _t("m_896e0857")}</T>
                    <T kind="strong">{_t("m_40e1034b", {p0: s.owned})}</T>
                    {s.completeness_verified && s.total ? (
                      <>
                        <Progress label={_t("m_2a76b302", {p0: s.name})} value={(100 * s.owned) / s.total} />
                        <T kind="muted">{formatPercent(Math.round((s.owned / s.total) * 100))} · {s.owned}/{s.total}</T>
                      </>
                    ) : <T kind="small">{_t("m_b02a1ae0")}</T>}
                    <Row>
                      <Button compact title={_t("m_b7a541ec")} onPress={owned} style={{ flex: 1 }} />
                      <Button compact title={_t("m_a59ad5b0")} style={{ flex: 1 }} onPress={() => router.navigate(catalogRoute(encodeFilters({ series: s.name, ...(s.year != null ? { year: String(s.year) } : {}), ...(s.segment ? { type: s.segment } : {}), owned: "no" })) as Href)} />
                    </Row>
                  </View>
                );
              })}
            </Disclosure>
          </>
        )}
      </Resource>
    </Screen>
  );
}
function Bars({ data, kind, open }: { data: Data[]; kind: string; open: (label: unknown) => void }) {
  useHCTranslation(["common"]);

  const c = useColors();
  const max = Math.max(1, ...data.map((x) => Number(x.count)));
  if (!data.length) return <T kind="muted">{_t("m_dba6eb03")}</T>;
  return (
    <>
      {data.map((x, i) => {
        const label = kind === "packaging" ? (packagingLabels[x.label] ?? chartValue(x.label)) : chartValue(x.label);
        return (
          <Tap key={i} label={_t("m_7bbb455b", {p0: label, p1: x.count})} onPress={() => open(x.label)} style={{ gap: 5, minHeight: 44, justifyContent: "center" }}>
            <Row style={{ justifyContent: "space-between" }}><T kind="muted" color={c.text} style={{ flex: 1 }}>{_ui(label)}</T><T kind="muted" color={c.text} style={{ fontFamily: fonts.bold }}>{x.count}</T></Row>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.hover }}><View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `${(100 * Number(x.count)) / max}%` }} /></View>
          </Tap>
        );
      })}
    </>
  );
}
