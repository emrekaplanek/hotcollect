import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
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
import { Button, IconButton, confirm, Empty, Panel, Resource, Row, Screen, Segments, Sheet, Steps, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { Avatar } from "@/ui/vehicle";
import { ReportPerson } from "./problems";

const images: Record<string, number> = {
  jdm: require("@assets/covers/jdm.jpg"), "american-muscle": require("@assets/covers/american-muscle.jpg"), supercar: require("@assets/covers/supercar.jpg"), ralli: require("@assets/covers/ralli.jpg"),
  "off-road": require("@assets/covers/off-road.jpg"), formula: require("@assets/covers/formula.jpg"), "le-mans": require("@assets/covers/le-mans.jpg"), "hot-rod": require("@assets/covers/hot-rod.jpg"), lowrider: require("@assets/covers/lowrider.jpg"),
};
export function ProfileScreen({ path }: { path: string }) {
  useHCTranslation(["common","profile"]);

  const { revision } = useApp();
  const state = useResource<Data>(path, revision);
  return (
    <Screen>
      <Stack.Screen options={{ title: state.data?.username ? `@${state.data.username}` : _t("m_8b01539f") }} />
      <Resource state={state}>
        {(p) => p.private ? (
          <Panel style={{ alignItems: "center" }}>
            <Avatar name={p.display_name} size={72} />
            <T kind="h1">{p.display_name}</T>
            <T kind="muted">@{p.username}</T>
            <T style={{ textAlign: "center" }}>{_t("m_3834e832")}</T>
          </Panel>
        ) : <Body key={p.public_id} p={p} />}
      </Resource>
    </Screen>
  );
}
function Body({ p }: { p: Data }) {
  useHCTranslation(["common","profile"]);

  const { list } = useLocalSearchParams<{ list?: string }>();
  const { session, act, busy, revision } = useApp();
  const c = useColors();
  const router = useRouter();
  const signInTo = useSignInTo();
  const owned = p.owned || p.public_id === session?.publicId;
  const [tab, setTab] = useState("posts");
  const [page, setPage] = useState(1);
  const [sheet, setSheet] = useState<"" | "cover" | "compose" | "report">("");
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
          {owned ? <IconButton icon={ImageIcon} label={_t("m_faefb46d")} onPress={() => setSheet("cover")} style={{ position: "absolute", right: 10, top: 10, backgroundColor: c.surface }} /> : null}
        </View>
        <View style={{ padding: 16, gap: 12 }}>
          <Row gap={14}>
            <Avatar name={p.display_name} picture={p.picture} size={64} />
            <View style={{ flex: 1 }}><T kind="h2">{p.display_name}</T><T kind="muted">@{p.username}</T></View>
          </Row>
          {p.bio ? <T>{p.bio}</T> : null}
          <Row gap={6}>
            {([["followers", p.followers, _t("m_160c3d36")], ["following", p.following_count, _t("m_f53e395d")], ["spaces", p.vehicles, _t("m_faa2dd74")]] as const).map(([t, n, label]) => (
              <Tap key={t} label={_t("m_9b637590", {p0: n ?? 0, p1: label})} onPress={() => change(t)} style={{ flex: 1, alignItems: "center", minHeight: 48 }}>
                <T style={{ fontFamily: fonts.bold }}>{n ?? 0}</T>
                <T kind="small" style={{ textAlign: "center" }}>{_ui(label)}</T>
              </Tap>
            ))}
          </Row>
          {owned ? (
            <Row wrap>
              <Button compact icon={Settings} title={_t("m_532c7174")} onPress={() => router.push("/settings")} />
              <Button compact title={_t("m_81252655")} onPress={() => router.push("/garage-settings")} />
              <Button compact icon={Share2} title={_t("m_e5aada5f")} onPress={() => void shareLink(`/u/${p.username}`)} />
            </Row>
          ) : (
            <Row wrap>
              <Button compact kind={p.following ? "plain" : "primary"} title={p.following ? _t("m_f2fb9f19") : _t("m_5882245b")} selected={!!p.following} disabled={busy} onPress={() => social("follow", !p.following, p.following ? _t("m_db67a8f5") : _t("m_b91ba395"))} />
              <Button compact title={_t("m_181d24fb", {p0: p.voted ? _t("m_f5fc3add") : _t("m_0cc6f882"), p1: p.votes || 0})} selected={!!p.voted} disabled={busy} onPress={() => social("vote", !p.voted, p.voted ? _t("m_efa27baf") : _t("m_7798613a"))} />
              <Button compact title={p.blocked ? _t("m_c5926bb8") : _t("m_9d906c99")} disabled={busy} onPress={() => p.blocked ? social("block", false, _t("m_49577c63"))
                : confirm(_t("m_77dca289"), _t("m_64f89c03"), "Engelle", () => social("block", true, "Engellendi."))} />
              <Button compact title={_t("profile.report")} onPress={() => session?.authenticated ? setSheet("report") : void signInTo(`/u/${encodeURIComponent(p.username)}`)} />
              <Button compact icon={Share2} title={_t("m_e5aada5f")} onPress={() => void shareLink(`/u/${p.username}`)} />
            </Row>
          )}
        </View>
      </View>
      <Segments label={_t("m_b4774d92")} value={tab} onChange={change} items={[["posts", _t("m_a9754dc4")], ["spaces", "Garajlar"], ...(p.show_collection ? [["collection", "Koleksiyon"] as [string, string]] : []), ...(p.show_lists !== false ? [["lists", _t("m_ca34f097")] as [string, string]] : [])]} />
      {owned ? <Button icon={Share2} title={_t("m_27c8403c")} onPress={() => setSheet("compose")} /> : null}
      {own ? <MyContent /> : (
        <Resource state={state}>
          {(d) => (
            <>
              {tab === "collection" ? <PublicCars items={d.items} /> : d.items.map((x: Data) =>
                tab === "posts" ? <TopicCard key={x.id} post={x} />
                : tab === "spaces" ? <SpaceCard key={x.id} space={x} />
                : tab === "lists" ? <SharedListCard key={x.id} list={x} username={p.username} />
                : (
                  <Tap key={x.public_id} label={_t("m_309250dc", {p0: x.display_name})} onPress={() => router.push(profileRoute(x.username))}>
                    <Panel><Row gap={12}><Avatar name={x.display_name} picture={x.picture} /><View style={{ flex: 1 }}><T kind="h3">{x.display_name}</T><T kind="small">@{x.username}</T></View></Row></Panel>
                  </Tap>
                ))}
              {!d.items.length ? <Empty title={tab === "spaces" ? _t("m_01aabfa3") : _t("m_f33045cf")} action={owned && tab === "spaces" ? _t("m_fb8d2cde") : undefined} onAction={() => router.push("/garage-settings")} /> : null}
              <Steps page={page} setPage={setPage} more={d.hasMore} />
            </>
          )}
        </Resource>
      )}
      {isId(list) ? <SharedList key={list} profile={id} list={list} close={() => router.setParams({ list: "" })} /> : null}
      {sheet === "report" ? <ReportPerson username={p.username} close={() => setSheet("")} /> : null}
      {sheet === "compose" ? <PostComposer close={() => setSheet("")} /> : null}
      {sheet === "cover" ? (
        <Sheet title={_t("m_498ebcd9")} close={() => setSheet("")}>
          {COVERS.map(([key, label]) => (
            <Tap key={key} disabled={busy} label={_t("m_cc568d2e", {p0: label, p1: key === p.cover ? _t("m_edde88c2") : ""})} style={{ gap: 6 }} onPress={async () => {
              if (key === p.cover || (await act(() => request("/community/mine/cover", { cover: key }, "PUT"), _t("m_97d49f9f")))) setSheet("");
            }}>
              <Image accessibilityIgnoresInvertColors source={images[key]} style={{ width: "100%", height: 120, borderRadius: radius.m, borderWidth: key === p.cover ? 3 : 0, borderColor: c.accent }} resizeMode="cover" />
              <Row>{key === p.cover ? <Check size={16} color={c.accentText} /> : null}<T kind="h3">{_ui(label)}</T></Row>
            </Tap>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}
function SharedList({ profile, list, close }: { profile: string; list: string; close: () => void }) {
  useHCTranslation(["common","profile"]);

  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>(`/community/garages/${profile}/vehicles?list=${list}&page=${page}`, revision);
  return (
    <Panel>
      <Row><T kind="h2" style={{ flex: 1 }}>{_t("m_3d98f806")}</T><Button compact title={_t("m_66e09026")} label={_t("m_7820e379")} onPress={close} /></Row>
      <Resource state={state}>
        {(d) => (
          <>
            <PublicCars items={d.items} />
            {!d.items.length ? <T kind="muted">{_t("m_515c83b9")}</T> : null}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
    </Panel>
  );
}
