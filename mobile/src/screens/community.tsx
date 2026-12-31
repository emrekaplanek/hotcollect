import { t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MessageCircle, Plus, Search, ShieldCheck, Users } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { query, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource, useSignInTo } from "@/lib/state";
import { Button, Empty, opts, Panel, Resource, Row, Screen, SearchBox, Segments, Select, Steps, T, Tap } from "@/ui/kit";
import { Avatar } from "@/ui/vehicle";
import { PostComposer } from "./composer";
import { Forum, GarageCard, profileRoute, SharedListCard, SpaceCard, TopicCard } from "./social";

const SORTS = opts([["popular", "En beğenilen"], ["week", "Bu hafta"], ["month", "Bu ay"], ["new", "Yeni garajlar"], ["fresh", "Yeni keşifler"], ["size", "Koleksiyon büyüklüğü"], ["rare", "Nadir araçlar"], ["spending", "Kayıtlı alış toplamı"]]);
const CURRENCIES = opts([["TRY", "TRY"], ["USD", "USD"], ["EUR", "EUR"], ["GBP", "GBP"]]);
const TABS: [string, string][] = [["feed", "Akış"], ["following", "Takip Ettiklerin"], ["explore", "Keşfet"], ["topics", "Konular"]];

export function CommunityScreen() {
  useHCTranslation(["common","community"]);

  const params = useLocalSearchParams<{ tab?: string }>();
  const { session, revision, mine } = useApp();
  const c = useColors();
  const router = useRouter();
  const signInTo = useSignInTo();
  const member = !!session?.authenticated;
  const tabs = TABS.filter(([id]) => member || id !== "following");
  const wanted = tabs.some(([id]) => id === params.tab) ? params.tab! : "feed";
  const [tab, setTab] = useState(wanted);
  const [page, setPage] = useState(1);
  const [compose, setCompose] = useState(false);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState("popular");
  const [kind, setKind] = useState("people");
  const [currency, setCurrency] = useState("TRY");
  const change = (next: string) => {
    if (next !== "explore") (setQ(""), setTerm(""));
    setTab(next);
    setPage(1);
    router.setParams({ tab: next });
  };
  useEffect(() => {
    setTab(wanted);
    setPage(1);
  }, [wanted]);
  useEffect(() => {
    if (q.trim() === term) return;
    const timer = setTimeout(() => (setTerm(q.trim()), setPage(1)), 300);
    return () => clearTimeout(timer);
  }, [q]);
  const feed = tab === "feed" || tab === "following";
  const posts = useResource<Data>(feed ? "/community/content?" + query({ latest: true, following: tab === "following" ? true : undefined, page }) : null, revision);
  const found = useResource<Data>(tab !== "explore" ? null : kind === "people" ? "/community/explore?" + query({ q: term, sort, currency, page }) : "/community/discover?" + query({ kind, q: term, page }), revision);
  const people = useResource<Data>(tab === "feed" ? "/community/explore?" + query({ q: "", sort: "popular", currency: "TRY", page: 1 }) : null, revision);
  const suggestions = (people.data?.items ?? []).filter((g: Data) => g.public_id !== session?.publicId).slice(0, 4);
  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <T kind="eyebrow">{_t("m_30c05b3e")}</T>
        <T kind="h1">{_t("m_17ee12ed")}</T>
        <T kind="muted">{_t("m_2cfe2105")}</T>
      </View>
      <SearchBox label={_t("m_d4ce7628")} placeholder={_t("m_37d9d331")} value={q} onChange={(v) => {
        setQ(v);
        if (v.trim() && tab !== "explore") {
          setTab("explore");
          setPage(1);
          router.setParams({ tab: "explore" });
        }
      }} />
      <Segments label={_t("m_6f7fe70c")} items={tabs} value={tab} onChange={change} />
      {member && (tab === "feed" || tab === "topics") ? (
        <Panel>
          <Row gap={12}>
            <Avatar name={mine?.display_name || session?.name} picture={session?.picture} />
            <T kind="muted" style={{ flex: 1 }}>{_t("m_04e203e4")}</T>
          </Row>
          <Button kind="primary" icon={Plus} title={_t("m_246e3477")} onPress={() => setCompose(true)} />
        </Panel>
      ) : null}
      {!member ? (
        <Panel>
          <T kind="h3">{_t("m_2a63e151")}</T>
          <T>{_t("m_1fca2d50")}</T>
          <Button kind="primary" title={_t("m_be5110a1")} onPress={() => void signInTo("/community")} />
        </Panel>
      ) : null}
      {feed ? (
        <Resource state={posts}>
          {(d) => (
            <>
              {d.items?.length ? d.items.map((p: Data) => <TopicCard key={p.id} post={p} />) : tab === "feed"
                ? <Empty icon={MessageCircle} title={_t("m_3748b287")} text={_t("m_68c2a52e")} action={member ? _t("m_9d7f619f") : undefined} onAction={() => setCompose(true)} />
                : <Empty icon={Users} title={_t("m_6b076615")} text={_t("m_bba18862")} action={_t("m_fcd86c4d")} onAction={() => change("explore")} />}
              <Steps page={page} setPage={setPage} more={d.hasMore} />
            </>
          )}
        </Resource>
      ) : null}
      {tab === "explore" ? (
        <>
          <T kind="h2">{term ? _t("m_2d01770d") : _t("m_edd947a4")}</T>
          <Segments label={_t("m_bf07ef75")} items={[["people", "Koleksiyoncular"], ["spaces", "Garajlar"], ["lists", _t("m_ca34f097")]]} value={kind} onChange={(v) => (setKind(v), setPage(1))} />
          {kind === "people" ? <Select label={_t("m_3daaae35")} options={SORTS} value={sort} onChange={(v) => (setSort(v), setPage(1))} /> : null}
          {kind === "people" && sort === "spending" ? <Select label={_t("m_d099302b")} options={CURRENCIES} value={currency} onChange={(v) => (setCurrency(v), setPage(1))} /> : null}
          <Resource state={found}>
            {(d) => (
              <>
                {(d.items ?? []).map((g: Data) => kind === "people" ? <GarageCard key={g.public_id} garage={g} currency={currency} /> : (
                  <View key={g.id} style={{ gap: 6 }}>
                    <T kind="small">@{g.username} · {g.display_name}</T>
                    {kind === "spaces" ? <SpaceCard space={{ ...g, public: true }} /> : <SharedListCard list={g} username={g.username} />}
                  </View>
                ))}
                {!d.items?.length ? <Empty icon={Search} title={_t("m_a8fdb82b")} text={_t("m_847f747b")} /> : null}
                <Steps page={page} setPage={setPage} more={d.hasMore} />
              </>
            )}
          </Resource>
        </>
      ) : null}
      {tab === "topics" ? <Forum /> : null}
      {tab === "feed" && suggestions.length ? (
        <Panel>
          <Row><T kind="h3" style={{ flex: 1 }}>{_t("m_42211420")}</T><Button kind="link" title={_t("m_c887d6f4")} label={_t("m_b1c4d20b")} onPress={() => change("explore")} /></Row>
          {suggestions.map((g: Data) => (
            <Tap key={g.public_id} label={_t("m_309250dc", {p0: g.display_name})} onPress={() => router.push(profileRoute(g.username))} style={{ flexDirection: "row", gap: 12, alignItems: "center", minHeight: 48 }}>
              <Avatar name={g.display_name} picture={g.picture} size={40} />
              <View style={{ flex: 1 }}><T kind="h3">{g.display_name}</T><T kind="small">@{g.username}</T></View>
            </Tap>
          ))}
        </Panel>
      ) : null}
      <Panel>
        <Row><ShieldCheck size={22} color={c.accentText} /><T kind="h3">{_t("m_deb28ab6")}</T></Row>
        <T kind="muted">{_t("m_297777f5")}</T>
        <Button kind="link" title={_t("m_904961ea")} onPress={() => router.push("/help")} />
      </Panel>
      {compose ? <PostComposer close={() => setCompose(false)} /> : null}
    </Screen>
  );
}
