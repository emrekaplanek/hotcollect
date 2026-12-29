import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { Check, ImageIcon, Settings, Share2 } from "lucide-react-native";
import React, { useState } from "react";
import { Image, View } from "react-native";
import { request, type Row as Data } from "@/lib/api";
import { isId } from "@/lib/links";
import { useApp, useColors, useResource, useSignInTo } from "@/lib/state";
import { COVERS } from "@/lib/tools";
import { PostComposer } from "@/screens/composer";
import { shareLink } from "@/screens/share";
import { MyContent, profileRoute, PublicCars, SharedListCard, SpaceCard, TopicCard } from "@/screens/social";
import { Button, confirm, Empty, Panel, Resource, Row, Screen, Segments, Sheet, Steps, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { Avatar } from "@/ui/vehicle";

const images: Record<string, number> = {
  jdm: require("@assets/covers/jdm.jpg"), "american-muscle": require("@assets/covers/american-muscle.jpg"), supercar: require("@assets/covers/supercar.jpg"), ralli: require("@assets/covers/ralli.jpg"),
  "off-road": require("@assets/covers/off-road.jpg"), formula: require("@assets/covers/formula.jpg"), "le-mans": require("@assets/covers/le-mans.jpg"), "hot-rod": require("@assets/covers/hot-rod.jpg"), lowrider: require("@assets/covers/lowrider.jpg"),
};
export function ProfileScreen({ path }: { path: string }) {
  const { revision } = useApp();
  const state = useResource<Data>(path, revision);
  return (
    <Screen>
      <Stack.Screen options={{ title: state.data?.username ? `@${state.data.username}` : "Profil" }} />
      <Resource state={state}>
        {(p) => p.private ? (
          <Panel style={{ alignItems: "center" }}>
            <Avatar name={p.display_name} size={72} />
            <T kind="h1">{p.display_name}</T>
            <T kind="muted">@{p.username}</T>
            <T style={{ textAlign: "center" }}>Bu koleksiyoncu profilini gizli tutuyor. Garajları ve listeleri görünmüyor.</T>
          </Panel>
        ) : <Body key={p.public_id} p={p} />}
      </Resource>
    </Screen>
  );
}
function Body({ p }: { p: Data }) {
  const { list } = useLocalSearchParams<{ list?: string }>();
  const { session, act, busy, revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const signInTo = useSignInTo();
  const owned = p.owned || p.public_id === session?.publicId;
  const [tab, setTab] = useState("posts");
  const [page, setPage] = useState(1);
  const [sheet, setSheet] = useState<"" | "cover" | "compose">("");
  const id = p.public_id;
  const endpoint: Record<string, string> = {
    posts: `/content?author=${id}&`, spaces: `/profiles/${id}/spaces?`, lists: `/profiles/${id}/lists?`, collection: `/profiles/${id}/collection?`,
    followers: `/profiles/${id}/connections?followers=true&`, following: `/profiles/${id}/connections?followers=false&`,
  };
  const own = owned && tab === "posts";
  const state = useResource<Data>(own ? null : `/community${endpoint[tab]}page=${page}`, revision);
  const change = (t: string) => (setTab(t), setPage(1));
  const social = (kind: "follow" | "vote" | "block", active: boolean, message: string) => session?.authenticated
    ? void act(() => request(`/community/garages/${id}/${kind}`, { active }, "PUT"), message)
    : void signInTo(`/u/${encodeURIComponent(p.username)}`);
  const cover = images[p.cover];
  return (
    <>
      <View style={{ borderRadius: radius.l, overflow: "hidden", backgroundColor: c.surface, borderWidth: 1, borderColor: c.line }}>
        <View style={{ aspectRatio: 2.4, backgroundColor: c.hover }}>
          {cover ? <Image accessibilityIgnoresInvertColors source={cover} style={{ width: "100%", height: "100%" }} resizeMode="cover" /> : null}
          {owned ? <Button compact icon={ImageIcon} title="Kapağı değiştir" onPress={() => setSheet("cover")} style={{ position: "absolute", right: 10, top: 10 }} /> : null}
        </View>
        <View style={{ padding: 16, gap: 12 }}>
          <Row gap={14}>
            <Avatar name={p.display_name} picture={p.picture} size={64} />
            <View style={{ flex: 1 }}><T kind="h2">{p.display_name}</T><T kind="muted">@{p.username}</T></View>
          </Row>
          {p.bio ? <T>{p.bio}</T> : null}
          <Row gap={6}>
            {([["followers", p.followers, "takipçi"], ["following", p.following_count, "takip edilen"], ["spaces", p.vehicles, "paylaşılan araç"]] as const).map(([t, n, label]) => (
              <Tap key={t} label={`${n ?? 0} ${label}`} onPress={() => change(t)} style={{ flex: 1, alignItems: "center", minHeight: 48 }}>
                <T style={{ fontFamily: fonts.bold }}>{n ?? 0}</T>
                <T kind="small" style={{ textAlign: "center" }}>{label}</T>
              </Tap>
            ))}
          </Row>
          {owned ? (
            <Row wrap>
              <Button compact icon={Settings} title="Profili düzenle" onPress={() => router.push("/settings")} />
              <Button compact title="Garaj ayarları" onPress={() => router.push("/garage-settings")} />
              <Button compact icon={Share2} title="Paylaş" onPress={() => void shareLink(`/u/${p.username}`)} />
            </Row>
          ) : (
            <Row wrap>
              <Button compact kind={p.following ? "plain" : "primary"} title={p.following ? "Takip ediliyor" : "Takip et"} selected={!!p.following} disabled={busy} onPress={() => social("follow", !p.following, p.following ? "Takip bırakıldı." : "Takip ediliyor.")} />
              <Button compact title={`${p.voted ? "Beğendin" : "Beğen"} · ${p.votes || 0}`} selected={!!p.voted} disabled={busy} onPress={() => social("vote", !p.voted, p.voted ? "Beğeni geri alındı." : "Beğenildi.")} />
              <Button compact title={p.blocked ? "Engeli kaldır" : "Engelle"} disabled={busy} onPress={() => p.blocked ? social("block", false, "Engel kaldırıldı.")
                : confirm("Koleksiyoncuyu engelle", "Bu koleksiyoncu engellensin mi? Birbirinizin profilini ve paylaşımlarını göremezsiniz.", "Engelle", () => social("block", true, "Engellendi."))} />
              <Button compact icon={Share2} title="Paylaş" onPress={() => void shareLink(`/u/${p.username}`)} />
            </Row>
          )}
        </View>
      </View>
      <Segments label="Profil bölümleri" value={tab} onChange={change} items={[["posts", "Paylaşımlar"], ["spaces", "Garajlar"], ...(p.show_collection ? [["collection", "Koleksiyon"] as [string, string]] : []), ...(p.show_lists !== false ? [["lists", "Listeler"] as [string, string]] : [])]} />
      {owned ? <Button icon={Share2} title="Koleksiyonundan bir hikâye paylaş…" onPress={() => setSheet("compose")} /> : null}
      {own ? <MyContent /> : (
        <Resource state={state}>
          {(d) => (
            <>
              {tab === "collection" ? <PublicCars items={d.items} /> : d.items.map((x: Data) =>
                tab === "posts" ? <TopicCard key={x.id} post={x} />
                : tab === "spaces" ? <SpaceCard key={x.id} space={x} />
                : tab === "lists" ? <SharedListCard key={x.id} list={x} username={p.username} />
                : (
                  <Tap key={x.public_id} label={`${x.display_name} profili`} onPress={() => router.push(profileRoute(x.username))}>
                    <Panel><Row gap={12}><Avatar name={x.display_name} picture={x.picture} /><View style={{ flex: 1 }}><T kind="h3">{x.display_name}</T><T kind="small">@{x.username}</T></View></Row></Panel>
                  </Tap>
                ))}
              {!d.items.length ? <Empty title={tab === "spaces" ? "Henüz paylaşılan bir garaj yok" : "Burada henüz içerik yok"} action={owned && tab === "spaces" ? "Garajına araç seç" : undefined} onAction={() => router.push("/garage-settings")} /> : null}
              <Steps page={page} setPage={setPage} more={d.hasMore} />
            </>
          )}
        </Resource>
      )}
      {isId(list) ? <SharedList key={list} profile={id} list={list} close={() => router.setParams({ list: "" })} /> : null}
      {sheet === "compose" ? <PostComposer close={() => setSheet("")} /> : null}
      {sheet === "cover" ? (
        <Sheet title="Kapak fotoğrafı seç" close={() => setSheet("")}>
          {COVERS.map(([key, label]) => (
            <Tap key={key} disabled={busy} label={`${label}${key === p.cover ? ", seçili" : ""}`} style={{ gap: 6 }} onPress={async () => {
              if (key === p.cover || (await act(() => request("/community/mine/cover", { cover: key }, "PUT"), "Kapak fotoğrafı güncellendi."))) setSheet("");
            }}>
              <Image accessibilityIgnoresInvertColors source={images[key]} style={{ width: "100%", height: 120, borderRadius: radius.m, borderWidth: key === p.cover ? 3 : 0, borderColor: c.accent }} resizeMode="cover" />
              <Row>{key === p.cover ? <Check size={16} color={c.accentText} /> : null}<T kind="h3">{label}</T></Row>
            </Tap>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}
function SharedList({ profile, list, close }: { profile: string; list: string; close: () => void }) {
  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>(`/community/garages/${profile}/vehicles?list=${list}&page=${page}`, revision);
  return (
    <Panel>
      <Row><T kind="h2" style={{ flex: 1 }}>Paylaşılan liste</T><Button compact title="Kapat" label="Paylaşılan listeyi kapat" onPress={close} /></Row>
      <Resource state={state}>
        {(d) => (
          <>
            <PublicCars items={d.items} />
            {!d.items.length ? <T kind="muted">Bu listede henüz araç yok.</T> : null}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
    </Panel>
  );
}
