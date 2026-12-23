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
        <T kind="eyebrow">AYNI TUTKU, FARKLI GARAJLAR</T>
        <T kind="h1">Topluluk</T>
        <T kind="muted">Koleksiyonlarını keşfet, hikâyelere katıl.</T>
      </View>
      <SearchBox label="Toplulukta ara" placeholder="@kullanıcı, koleksiyoncu veya garaj ara" value={q} onChange={(v) => {
        setQ(v);
        if (v.trim() && tab !== "explore") {
          setTab("explore");
          setPage(1);
          router.setParams({ tab: "explore" });
        }
      }} />
      <Segments label="Topluluk bölümleri" items={tabs} value={tab} onChange={change} />
      {member && (tab === "feed" || tab === "topics") ? (
        <Panel>
          <Row gap={12}>
            <Avatar name={mine?.display_name || session?.name} picture={session?.picture} />
            <T kind="muted" style={{ flex: 1 }}>Koleksiyon dünyasında neler var?</T>
          </Row>
          <Button kind="primary" icon={Plus} title="Paylaşım oluştur" onPress={() => setCompose(true)} />
        </Panel>
      ) : null}
      {!member ? (
        <Panel>
          <T kind="h3">Sen de katıl</T>
          <T>Giriş yaparak kendi garajını oluştur ve koleksiyoncularla buluş.</T>
          <Button kind="primary" title="Topluluğa katıl" onPress={() => void signInTo("/community")} />
        </Panel>
      ) : null}
      {feed ? (
        <Resource state={posts}>
          {(d) => (
            <>
              {d.items?.length ? d.items.map((p: Data) => <TopicCard key={p.id} post={p} />) : tab === "feed"
                ? <Empty icon={MessageCircle} title="İlk sohbet burada başlasın." text="Yeni bulduğun bir aracı, tamamladığın bir seriyi veya koleksiyon hikâyeni konuşalım." action={member ? "İlk paylaşımı oluştur" : undefined} onAction={() => setCompose(true)} />
                : <Empty icon={Users} title="Akışını koleksiyoncularla doldur." text="Koleksiyoncuları takip et; paylaştıkları hikâyeleri burada gör." action="Koleksiyoncuları keşfet" onAction={() => change("explore")} />}
              <Steps page={page} setPage={setPage} more={d.hasMore} />
            </>
          )}
        </Resource>
      ) : null}
      {tab === "explore" ? (
        <>
          <T kind="h2">{term ? "Arama sonuçları" : "Koleksiyon dünyasını keşfet"}</T>
          <Segments label="Keşif türü" items={[["people", "Koleksiyoncular"], ["spaces", "Garajlar"], ["lists", "Listeler"]]} value={kind} onChange={(v) => (setKind(v), setPage(1))} />
          {kind === "people" ? <Select label="Sıralama" options={SORTS} value={sort} onChange={(v) => (setSort(v), setPage(1))} /> : null}
          {kind === "people" && sort === "spending" ? <Select label="Para birimi" options={CURRENCIES} value={currency} onChange={(v) => (setCurrency(v), setPage(1))} /> : null}
          <Resource state={found}>
            {(d) => (
              <>
                {(d.items ?? []).map((g: Data) => kind === "people" ? <GarageCard key={g.public_id} garage={g} currency={currency} /> : (
                  <View key={g.id} style={{ gap: 6 }}>
                    <T kind="small">@{g.username} · {g.display_name}</T>
                    {kind === "spaces" ? <SpaceCard space={{ ...g, public: true }} /> : <SharedListCard list={g} username={g.username} />}
                  </View>
                ))}
                {!d.items?.length ? <Empty icon={Search} title="Bu görünümde sonuç bulunamadı." text="Farklı bir kullanıcı adı veya garaj adı deneyebilirsin." /> : null}
                <Steps page={page} setPage={setPage} more={d.hasMore} />
              </>
            )}
          </Resource>
        </>
      ) : null}
      {tab === "topics" ? <Forum /> : null}
      {tab === "feed" && suggestions.length ? (
        <Panel>
          <Row><T kind="h3" style={{ flex: 1 }}>Koleksiyoncular</T><Button kind="link" title="Tümü" label="Tüm koleksiyoncuları gör" onPress={() => change("explore")} /></Row>
          {suggestions.map((g: Data) => (
            <Tap key={g.public_id} label={`${g.display_name} profili`} onPress={() => router.push(profileRoute(g.username))} style={{ flexDirection: "row", gap: 12, alignItems: "center", minHeight: 48 }}>
              <Avatar name={g.display_name} picture={g.picture} size={40} />
              <View style={{ flex: 1 }}><T kind="h3">{g.display_name}</T><T kind="small">@{g.username}</T></View>
            </Tap>
          ))}
        </Panel>
      ) : null}
      <Panel>
        <Row><ShieldCheck size={22} color={c.accentText} /><T kind="h3">Ortak tutkuya saygı.</T></Row>
        <T kind="muted">Hikâyeni paylaş, kişisel bilgileri koru. Metin paylaşımları hemen, fotoğraflılar incelendikten sonra yayımlanır; uygunsuz içerik otomatik engellenir, şikâyet edilenleri moderatörler inceler.</T>
        <Button kind="link" title="Topluluk ve gizlilik rehberi" onPress={() => router.push("/help")} />
      </Panel>
      {compose ? <PostComposer close={() => setCompose(false)} /> : null}
    </Screen>
  );
}
