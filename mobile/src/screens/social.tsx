import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import { type Href, usePathname, useRouter } from "expo-router";
import { Car, Heart, Layers, MessageCircle } from "lucide-react-native";
import React, { useState } from "react";
import { View } from "react-native";
import { query, request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource, useSignInTo } from "@/lib/state";
import { details, moment } from "@/lib/tools";
import { Badge, Button, Check2, confirm, Field, Grid, Panel, Resource, Row, Select, Sheet, Steps, T, Tap } from "@/ui/kit";
import { fonts, radius } from "@/ui/theme";
import { Avatar, RemoteImage, VehicleImage } from "@/ui/vehicle";
import { RulesAcceptance, useRules } from "./rules";

export const profileRoute = (username: string, list?: string) => (`/u/${encodeURIComponent(username)}` + (list ? `?list=${list}` : "")) as Href;
const contentImage = (id: string) => `/community/content/${id}/image`;
const postTypes: Record<string, string> = { Update: "Koleksiyon hikâyesi", Vehicle: "Yeni araç", Showcase: "Vitrin", Question: "Soru", Guide: "Rehber" };
const kinds: Record<string, string> = { Topic: "Konu", Comment: "Yorum", Reply: "Yanıt" };
export const contentStatuses: Record<string, string> = { PendingReview: "İnceleme bekliyor", Reported: "Şikâyet edildi", Published: "Yayımlandı", Rejected: "Reddedildi", Removed: "Kaldırıldı" };
export const contentTitle = (c: Data) => c.title || _ui(kinds[c.kind]) || _t("m_c78299c5");

export function Author({ item, extra }: { item: Data; extra?: React.ReactNode }) {
  useHCTranslation(["common","social"]);

  const router = useRouter();
  const name = item.author_name || "Koleksiyoncu";
  return (
    <Row>
      <Tap disabled={!item.author_username} label={item.author_username ? _t("m_309250dc", {p0: name}) : name} onPress={() => router.push(profileRoute(item.author_username))} style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minHeight: 44 }}>
        <Avatar name={name} picture={item.author_picture} size={40} />
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: fonts.bold }}>{name}</T>
          <T kind="small">{details(item.author_username && `@${item.author_username}`, moment(item.created_at))}</T>
        </View>
      </Tap>
      {extra}
    </Row>
  );
}
export function TopicCard({ post, full }: { post: Data; full?: boolean }) {
  useHCTranslation(["common","social"]);

  const { session, act, busy } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const signInTo = useSignInTo();
  return (
    <Panel>
      <Author item={post} extra={<Badge text={postTypes[post.post_type] || _t("m_0c057682")} />} />
      <T kind="h3">{post.title}</T>
      <T selectable={full}>{post.body}</T>
      {post.has_image ? <RemoteImage path={contentImage(post.id)} label={_t("m_0f9f2eec", {p0: post.title})} /> : null}
      {post.variant_id || post.space_id || (post.list_id && post.author_username) ? (
        <Row wrap>
          {post.variant_id ? <Button compact icon={Car} title={post.vehicle_title || _t("m_e944f2e3")} onPress={() => (session?.authenticated ? router.push(`/vehicle/${post.variant_id}`) : void signInTo(`/vehicle/${post.variant_id}`))} /> : null}
          {post.space_id ? <Button compact title={_t("m_b6b103ff")} onPress={() => router.push(`/garaj/${post.space_id}`)} /> : null}
          {post.list_id && post.author_username ? <Button compact title={_t("m_208c8546")} onPress={() => router.push(profileRoute(post.author_username, post.list_id))} /> : null}
        </Row>
      ) : null}
      <Row>
        <Button compact icon={Heart} title={_t("m_d32fafb7", {p0: post.likes || 0})} label={_t("m_2c55db9a", {p0: _ui(post.liked ? "Beğeniyi geri al" : "Beğen"), p1: post.likes || 0})} selected={!!post.liked} disabled={busy} style={{ flex: 1 }} onPress={() => session?.authenticated
          ? void act(() => request(`/community/content/${post.id}/like`, { active: !post.liked }, "PUT"), post.liked ? _t("m_efa27baf") : _t("m_7798613a"))
          : void signInTo(pathname)} />
        {full ? null : <Button compact icon={MessageCircle} title={_t("m_63dc6d1e")} onPress={() => router.push(`/topic/${post.id}`)} style={{ flex: 1 }} />}
      </Row>
    </Panel>
  );
}
export function GarageCard({ garage: g, currency }: { garage: Data; currency: string }) {
  useHCTranslation(["common","social"]);

  const c = useColors();
  const router = useRouter();
  return (
    <Tap label={_t("m_1842ca9b", {p0: g.display_name, p1: g.username, p2: g.votes || 0})} onPress={() => router.push(profileRoute(g.username))}>
      <Panel>
        <Row gap={12}>
          <Avatar name={g.display_name} picture={g.picture} size={52} />
          <View style={{ flex: 1 }}>
            <T kind="h3">{g.display_name}</T>
            <T kind="small">@{g.username}</T>
          </View>
        </Row>
        {g.bio ? <T numberOfLines={3}>{g.bio}</T> : null}
        {g.featured?.length ? (
          <Row wrap>
            {g.featured.map((v: Data) => (
              <View key={v.variant_id} style={{ width: 92, gap: 3 }}>
                <View style={{ height: 69, borderRadius: radius.s, backgroundColor: c.photo, overflow: "hidden" }}><VehicleImage publicView item={{ ...v, catalog: { title: v.title } }} /></View>
                <T kind="small" numberOfLines={2}>{v.title}</T>
              </View>
            ))}
          </Row>
        ) : null}
        <T kind="muted">{details(_t("m_d32fafb7", {p0: g.votes || 0}), g.variants != null && `${g.variants} varyant`)}</T>
        {g.spending != null ? <T kind="small">{_t("m_778362cf", {p0: g.spending, p1: currency})}</T> : null}
      </Panel>
    </Tap>
  );
}
export function SpaceCard({ space: s, children }: { space: Data; children?: React.ReactNode }) {
  useHCTranslation(["common","social"]);

  const { session } = useApp();
  const c = useColors();
  const router = useRouter();
  return (
    <Panel>
      <Tap label={_t("m_ece8abfb", {p0: s.name, p1: s.vehicles, p2: _ui(s.public ? "herkese açık" : "özel")})} onPress={() => router.push(`/garaj/${s.id}`)} style={{ gap: 10 }}>
        <Row gap={6} style={{ height: 96, backgroundColor: c.photo, borderRadius: radius.m, justifyContent: "center", padding: 6 }}>
          {s.preview?.length ? s.preview.map((v: Data) => <View key={v.variant_id} style={{ flex: 1, height: 84 }}><VehicleImage publicView={!session?.authenticated} item={{ ...v, catalog: { title: v.title } }} /></View>) : <Car size={52} strokeWidth={1} color={c.photoInk} />}
        </Row>
        <T kind="h3">{s.name}</T>
        {s.description ? <T kind="muted">{s.description}</T> : null}
        <T kind="small">{s.vehicles}{" "}{_t("m_544fbf93")}{" "}{s.public ? _t("m_72f08188") : _t("m_406ad718")}</T>
      </Tap>
      {children}
    </Panel>
  );
}
export function SharedListCard({ list: l, username }: { list: Data; username: string }) {
  useHCTranslation(["common","social"]);

  const c = useColors();
  const router = useRouter();
  return (
    <Tap label={_t("m_605da018", {p0: l.name, p1: l.vehicles})} onPress={() => router.push(profileRoute(username, l.id))}>
      <Panel>
        <Row><Layers size={22} color={c.accentText} /><T kind="h3" style={{ flex: 1 }}>{l.name}</T></Row>
        {l.description ? <T kind="muted">{l.description}</T> : null}
        <T kind="small">{_t("m_c259fd0c", {p0: l.vehicles})}</T>
      </Panel>
    </Tap>
  );
}
export function PublicCars({ items, remove }: { items: Data[]; remove?: (variantId: string) => void }) {
  useHCTranslation(["common","social"]);

  const { session, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const signInTo = useSignInTo();
  return (
    <Grid items={items} id={(v) => v.variant_id} render={(v) => (
      <Panel style={{ flex: 1, padding: 10, gap: 8 }}>
        <Tap label={_t("m_e13827ac", {p0: v.title || _ui("Araç")})} onPress={() => (session?.authenticated ? router.push(`/vehicle/${v.variant_id}`) : void signInTo(`/vehicle/${v.variant_id}`))} style={{ gap: 6, flex: 1 }}>
          <View style={{ aspectRatio: 4 / 3, backgroundColor: c.photo, borderRadius: radius.s, overflow: "hidden" }}><VehicleImage publicView={!session?.authenticated} item={{ ...v, catalog: { title: v.title } }} /></View>
          <T kind="h3">{v.title}</T>
          <T kind="small">{details(v.year, v.series, v.color, v.wheels)}</T>
        </Tap>
        {remove ? <Button compact title={_t("m_35893b03")} label={_t("m_c6f79309", {p0: v.title})} disabled={busy} onPress={() => remove(v.variant_id)} /> : null}
      </Panel>
    )} />
  );
}

function ReportSheet({ content, close }: { content: Data; close: () => void }) {
  useHCTranslation(["common","social"]);

  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Sheet title={_t("m_1c8ba78a")} close={close}>
      <Field label={_t("m_0bfd00e9")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title={_t("m_5228efad")} loading={busy} disabled={!reason.trim()} onPress={async () => (await act(() => request(`/community/content/${content.id}/reports`, { reason }), _t("m_a47c029f"))) && close()} />
    </Sheet>
  );
}
/** Topics by category, or the replies of one topic. */
export function Forum({ parent }: { parent?: string }) {
  useHCTranslation(["common","social"]);

  const { session, revision, act, busy } = useApp();
  const router = useRouter();
  const signInTo = useSignInTo();
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [report, setReport] = useState<Data | null>(null);
  const rules = useRules();
  const categories = useResource<Data[]>(parent ? null : "/community/categories");
  const state = useResource<Data>("/community/content?" + query({ page, parent, category: category || undefined }), revision);
  return (
    <>
      {parent ? null : <Select label={_t("m_81ea5329")} options={[{ value: "", label: _t("m_fb6d3f23") }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name + (c.archived ? ` (${_t("app.archived")})` : "") }))]} value={category} onChange={(v) => (setCategory(v), setPage(1))} />}
      <Resource state={state}>
        {(d) => (
          <>
            {!d.items.length ? <T kind="muted">{parent ? _t("m_7b7fab2c") : _t("m_33764185")}</T> : null}
            {d.items.map((c: Data) => (
              <Panel key={c.id}>
                <Author item={c} />
                {c.title ? <T kind="h3">{c.title}</T> : null}
                <T selectable>{c.body}</T>
                {c.has_image ? <RemoteImage path={contentImage(c.id)} label={_t("m_54954d5e")} /> : null}
                <Row wrap>
                  {c.kind !== "Reply" && c.id !== parent && !c.locked ? <Button compact icon={MessageCircle} title={_t("m_520f9f7d")} onPress={() => router.push(`/topic/${c.id}`)} /> : null}
                  {c.locked ? <Badge text={_t("m_06e71ba9")} /> : null}
                  {session?.authenticated ? <Button compact title={_t("m_fefb225a")} onPress={() => setReport(c)} /> : null}
                </Row>
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      {!parent ? null : session?.authenticated ? (
        <Panel>
          <T kind="h3">{_t("m_ed97e96e")}</T>
          <Field label={_t("m_8b3d7a8a")} multiline maxLength={3000} value={body} onChangeText={setBody} hint={_t("m_581cf79f", {p0: body.length})} />
          <RulesAcceptance rules={rules} />
          <Button kind="primary" title={_t("m_5228efad")} loading={busy} disabled={!rules.accepted || !body.trim()} onPress={async () => (await act(() => request("/community/content", { kind: "Reply", body, title: "", parent, rulesAccepted: rules.accepted }), _t("m_8b05c46c"))) && setBody("")} />
        </Panel>
      ) : <Button title={_t("m_c9490244")} onPress={() => void signInTo(`/topic/${parent}`)} />}
      {report ? <ReportSheet content={report} close={() => setReport(null)} /> : null}
    </>
  );
}

export function MyContent() {
  useHCTranslation(["common","social"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<Data | null>(null);
  const [appeal, setAppeal] = useState<Data | null>(null);
  const [message, setMessage] = useState("");
  const state = useResource<Data[]>("/community/my-content?page=" + page, revision);
  const removed = (c: Data) => ["Rejected", "Removed"].includes(c.status);
  return (
    <>
      <Resource state={state}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">{_t("m_67c4f1b6")}</T> : null}
            {items.map((c) => (
              <Panel key={c.id}>
                <T kind="h3">{contentTitle(c)}</T>
                <T>{c.body}</T>
                {c.has_image ? <RemoteImage path={contentImage(c.id)} label={_t("m_5a088749")} /> : null}
                <T kind="small">{details(_ui(contentStatuses[c.status]), c.status !== "Published" && c.reason)}</T>
                <Row wrap>
                  <Button compact title={_t("m_4d81c255")} disabled={busy || c.status === "Removed"} onPress={() => setEdit(c)} />
                  <Button compact kind="danger" title={_t("m_40bc51c7")} disabled={busy || c.status === "Removed"} onPress={() => confirm(_t("m_9c5f96b8"), _t("m_d4004023"), _t("m_40bc51c7"), () => void act(() => request(`/community/content/${c.id}?version=${c.version}`, undefined, "DELETE"), _t("m_31e3e4fd")))} />
                  {c.kind === "Topic" && c.status === "Published" ? <TopicLink id={c.id} /> : null}
                  {removed(c) && c.reason ? <Button compact title={_t("m_c7b8be0b")} onPress={() => (setAppeal(c), setMessage(""))} /> : null}
                </Row>
                {c.appeals?.map((a: Data) => <T key={a.id} kind="small">{details(a.status === "Pending" ? _t("m_f3554e37") : _t("m_bdd0353e"), a.resolution)}</T>)}
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {edit ? (
        <Sheet title={_t("m_bfbb727e")} close={() => setEdit(null)}>
          {edit.kind === "Topic" ? <Field label={_t("m_cf304c33")} maxLength={120} value={edit.title} onChangeText={(title) => setEdit({ ...edit, title })} /> : null}
          <Field label={_t("m_8b3d7a8a")} multiline maxLength={3000} value={edit.body} onChangeText={(body) => setEdit({ ...edit, body })} />
          {edit.has_image ? <Check2 label={_t("m_3cbdbe49")} value={!!edit.removePhoto} onChange={(removePhoto) => setEdit({ ...edit, removePhoto })} /> : null}
          {removed(edit) ? <T kind="muted">{_t("m_7dc68193")}</T> : null}
          <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!edit.body.trim() || (edit.kind === "Topic" && !edit.title?.trim())} onPress={async () => (await act(() => request(`/community/content/${edit.id}`, {
            kind: edit.kind, body: edit.body, title: edit.title, garage: edit.kind === "Comment" ? edit.garage : null, category: edit.kind === "Topic" ? edit.category_id : null, parent: edit.parent_id,
            version: edit.version, postType: edit.post_type, variant: edit.variant_id, space: edit.space_id, list: edit.list_id, removePhoto: !!edit.removePhoto,
          }, "PUT"), removed(edit) ? _t("m_5fc5a1c1") : _t("m_b13c8dfb"))) && setEdit(null)} />
        </Sheet>
      ) : null}
      {appeal ? (
        <Sheet title={_t("m_ec4845d4")} close={() => setAppeal(null)}>
          <T>{appeal.reason}</T>
          <Field label={_t("m_3ed27d84")} multiline maxLength={2000} value={message} onChangeText={setMessage} />
          <Button kind="primary" title={_t("m_5228efad")} loading={busy} disabled={!message.trim()} onPress={async () => (await act(() => request(`/community/content/${appeal.id}/appeals`, { message }), _t("m_7b3a54b6"))) && setAppeal(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
function TopicLink({ id }: { id: string }) {
  useHCTranslation(["common","social"]);

  const router = useRouter();
  return <Button compact title={_t("m_f88f4c95")} onPress={() => router.push(`/topic/${id}`)} />;
}
