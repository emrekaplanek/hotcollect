import { t as _t } from "../../lib/locale-core";
import { useLocale as useHCTranslation } from "../../lib/i18n";
import { type Href, useRouter } from "expo-router";
import { Camera } from "lucide-react-native";
import React, { useState } from "react";
import { Image, View } from "react-native";
import type { Row as Data } from "@/lib/api";
import { encodeFilters, newSeed } from "@/lib/filters";
import { catalogRoute } from "@/lib/links";
import { useApp, useColors, useResource } from "@/lib/state";
import { number } from "@/lib/tools";
import { GettingStarted, HomeCommunity, HomeSpotlight } from "@/screens/home";
import { CollectionSeries } from "@/screens/series";
import { Button, Empty, Grid, Panel, Resource, Row, Screen, SearchBox, Section, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { VehicleCard } from "@/ui/vehicle";

export default function Home() {
  useHCTranslation(["common"]);

  const { revision, lists } = useApp();
  const c = useColors();
  const router = useRouter();
  const [seed] = useState(newSeed);
  const stats = useResource<Data>("/statistics", revision);
  const recent = useResource<Data>("/collection?page=1", revision);
  const discover = useResource<Data>(`/catalog?sort=random&pageSize=4&seed=${seed}`, revision);
  const totals = stats.data?.totals;
  const [q, setQ] = useState("");
  const search = (text: string) => {
    if (!text.trim()) return;
    router.navigate(catalogRoute(encodeFilters({ q: text.trim() })) as Href);
    setQ("");
  };
  const wishlist = lists.find((l) => l.kind === "wishlist");
  const wishes = useResource<Data>(wishlist ? `/lists/${wishlist.id}/items` : null, revision);
  return (
    <Screen>
      <View style={{ gap: 12 }}>
        <View style={{ gap: 2 }}>
          <T kind="h1">{_t("m_0fbc0487")}</T>
          {totals?.physical_count ? (
            <Tap label={_t("m_566124d5", {p0: number(totals.physical_count), p1: number(totals.variant_count)})} onPress={() => router.push("/stats")} style={{ minHeight: 44, justifyContent: "center" }}>
              <T kind="muted">{_t("m_da08cfed")}{" "}{number(totals.physical_count)}{" "}{_t("m_73c01d9a")}{" "}{number(totals.variant_count)}{" "}{_t("m_6a76475d")}{" "}<T kind="muted" color={c.accentText} style={{ fontFamily: fonts.medium, textDecorationLine: "underline" }}>{_t("m_e5569e9d")}</T></T>
            </Tap>
          ) : null}
        </View>
        <SearchBox label={_t("m_ac54c416")} placeholder={_t("m_94f53224")} value={q} onChange={setQ} onSubmit={search} />
      </View>
      <GettingStarted count={stats.data?.totals?.physical_count} />
      <HomeSpotlight />
      <Section title={_t("m_2bc1d7af")} action={_t("m_7ca3f06b")} onAction={() => router.navigate("/collection")}>
        <Resource state={recent}>
          {(d) => d.items.length
            ? <Grid items={d.items.slice(0, 4) as Data[]} id={(i) => i.id} render={(i) => <VehicleCard item={i} pickList />} />
            : <Empty title={_t("m_e2553452")} text={_t("m_fd40603c")} action={_t("m_2a1d2548")} onAction={() => router.navigate("/catalog")} />}
        </Resource>
      </Section>
      <Panel>
        <Row gap={14}>
          <View style={{ flex: 1, gap: 6 }}>
            <T kind="h2">{_t("m_ff082d87")}</T>
            <T kind="muted">{_t("m_e68af2da")}</T>
          </View>
          <Image accessibilityIgnoresInvertColors source={require("@assets/scan-loose.jpg")} style={{ width: 104, height: 104, borderRadius: radius.m, backgroundColor: "#000" }} resizeMode="cover" />
        </Row>
        <Button kind="primary" icon={Camera} title={_t("m_f471463a")} onPress={() => router.navigate("/scan")} />
      </Panel>
      <CollectionSeries title={_t("m_7226117f")} />
      <Section title={_t("m_ab741b4f")} action={_t("m_ca7ce8d3")} onAction={() => router.push((wishlist ? `/lists/${wishlist.id}` : "/lists") as Href)}>
        {wishes.data?.items?.length
          ? <Grid items={wishes.data.items.slice(0, 4) as Data[]} id={(i) => i.variant_id} render={(i) => <VehicleCard item={i} collect pickList />} />
          : <T kind="muted">{_t("m_54f3be1b")}</T>}
      </Section>
      <Section title={_t("m_5f418d25")} action={_t("m_16e83ef7")} onAction={() => router.navigate("/catalog")}>
        <T kind="muted">{_t("m_53d47678")}</T>
        <Resource state={discover}>{(d) => <Grid items={d.items as Data[]} id={(i) => i.variant_id} render={(i) => <VehicleCard item={i} collect pickList />} />}</Resource>
      </Section>
      <HomeCommunity />
    </Screen>
  );
}
