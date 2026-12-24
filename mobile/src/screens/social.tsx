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

export const profileRoute = (username: string, list?: string) => (`/u/${encodeURIComponent(username)}` + (list ? `?list=${list}` : "")) as Href;
const contentImage = (id: string) => `/community/content/${id}/image`;
const postTypes: Record<string, string> = { Update: "Koleksiyon hikâyesi", Vehicle: "Yeni araç", Showcase: "Vitrin", Question: "Soru", Guide: "Rehber" };
const kinds: Record<string, string> = { Topic: "Konu", Comment: "Yorum", Reply: "Yanıt" };
export const contentStatuses: Record<string, string> = { PendingReview: "İnceleme bekliyor", Reported: "Şikâyet edildi", Published: "Yayımlandı", Rejected: "Reddedildi", Removed: "Kaldırıldı" };
export const contentTitle = (c: Data) => c.title || kinds[c.kind] || "Paylaşım";

export function Author({ item, extra }: { item: Data; extra?: React.ReactNode }) {
  const router = useRouter();
  const name = item.author_name || "Koleksiyoncu";
  return (
    <Row>
      <Tap disabled={!item.author_username} label={item.author_username ? `${name} profili` : name} onPress={() => router.push(profileRoute(item.author_username))} style={{ flexDirection: "row", alignItems: "center", gap: 10, flex: 1, minHeight: 44 }}>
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
  const { session, act, busy } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const signInTo = useSignInTo();
  return (
    <Panel>
      <Author item={post} extra={<Badge text={postTypes[post.post_type] || "Konu"} />} />
      <T kind="h3">{post.title}</T>
      <T selectable={full}>{post.body}</T>
      {post.has_image ? <RemoteImage path={contentImage(post.id)} label={`${post.title} paylaşım fotoğrafı`} /> : null}
      {post.variant_id || post.space_id || (post.list_id && post.author_username) ? (
        <Row wrap>
          {post.variant_id ? <Button compact icon={Car} title={post.vehicle_title || "Aracı incele"} onPress={() => (session?.authenticated ? router.push(`/vehicle/${post.variant_id}`) : void signInTo(`/vehicle/${post.variant_id}`))} /> : null}
          {post.space_id ? <Button compact title="Garajı incele" onPress={() => router.push(`/garaj/${post.space_id}`)} /> : null}
          {post.list_id && post.author_username ? <Button compact title="Listeyi incele" onPress={() => router.push(profileRoute(post.author_username, post.list_id))} /> : null}
        </Row>
      ) : null}
      <Row>
        <Button compact icon={Heart} title={`${post.likes || 0} beğeni`} label={`${post.liked ? "Beğeniyi geri al" : "Beğen"}, ${post.likes || 0} beğeni`} selected={!!post.liked} disabled={busy} style={{ flex: 1 }} onPress={() => session?.authenticated
          ? void act(() => request(`/community/content/${post.id}/like`, { active: !post.liked }, "PUT"), post.liked ? "Beğeni geri alındı." : "Beğenildi.")
          : void signInTo(pathname)} />
        {full ? null : <Button compact icon={MessageCircle} title="Sohbete katıl" onPress={() => router.push(`/topic/${post.id}`)} style={{ flex: 1 }} />}
      </Row>
    </Panel>
  );
}
export function GarageCard({ garage: g, currency }: { garage: Data; currency: string }) {
  const c = useColors();
  const router = useRouter();
  return (
    <Tap label={`${g.display_name}, @${g.username}, ${g.votes || 0} beğeni. Profili aç`} onPress={() => router.push(profileRoute(g.username))}>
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
        <T kind="muted">{details(`${g.votes || 0} beğeni`, g.variants != null && `${g.variants} varyant`)}</T>
        {g.spending != null ? <T kind="small">Kayıtlı alış: {g.spending} {currency} · kullanıcı beyanı</T> : null}
      </Panel>
    </Tap>
  );
}
export function SpaceCard({ space: s, children }: { space: Data; children?: React.ReactNode }) {
  const { session } = useApp();
  const c = useColors();
  const router = useRouter();
  return (
    <Panel>
      <Tap label={`${s.name}, ${s.vehicles} araç, ${s.public ? "herkese açık" : "özel"}. Garajı aç`} onPress={() => router.push(`/garaj/${s.id}`)} style={{ gap: 10 }}>
        <Row gap={6} style={{ height: 96, backgroundColor: c.photo, borderRadius: radius.m, justifyContent: "center", padding: 6 }}>
          {s.preview?.length ? s.preview.map((v: Data) => <View key={v.variant_id} style={{ flex: 1, height: 84 }}><VehicleImage publicView={!session?.authenticated} item={{ ...v, catalog: { title: v.title } }} /></View>) : <Car size={52} strokeWidth={1} color={c.photoInk} />}
        </Row>
        <T kind="h3">{s.name}</T>
        {s.description ? <T kind="muted">{s.description}</T> : null}
        <T kind="small">{s.vehicles} araç · {s.public ? "Herkese açık" : "Özel"}</T>
      </Tap>
      {children}
    </Panel>
  );
}
export function SharedListCard({ list: l, username }: { list: Data; username: string }) {
  const c = useColors();
  const router = useRouter();
  return (
    <Tap label={`${l.name}, ${l.vehicles} araç. Listeyi aç`} onPress={() => router.push(profileRoute(username, l.id))}>
      <Panel>
        <Row><Layers size={22} color={c.accentText} /><T kind="h3" style={{ flex: 1 }}>{l.name}</T></Row>
        {l.description ? <T kind="muted">{l.description}</T> : null}
        <T kind="small">{l.vehicles} araç</T>
      </Panel>
    </Tap>
  );
}
export function PublicCars({ items, remove }: { items: Data[]; remove?: (variantId: string) => void }) {
  const { session, busy } = useApp();
  const c = useColors();
  const router = useRouter();
  const signInTo = useSignInTo();
  return (
    <Grid items={items} id={(v) => v.variant_id} render={(v) => (
      <Panel style={{ flex: 1, padding: 10, gap: 8 }}>
        <Tap label={`${v.title || "Araç"} detayları`} onPress={() => (session?.authenticated ? router.push(`/vehicle/${v.variant_id}`) : void signInTo(`/vehicle/${v.variant_id}`))} style={{ gap: 6, flex: 1 }}>
          <View style={{ aspectRatio: 4 / 3, backgroundColor: c.photo, borderRadius: radius.s, overflow: "hidden" }}><VehicleImage publicView={!session?.authenticated} item={{ ...v, catalog: { title: v.title } }} /></View>
          <T kind="h3">{v.title}</T>
          <T kind="small">{details(v.year, v.series, v.color, v.wheels)}</T>
        </Tap>
        {remove ? <Button compact title="Garajdan çıkar" label={`${v.title} garajdan çıkar`} disabled={busy} onPress={() => remove(v.variant_id)} /> : null}
      </Panel>
    )} />
  );
}

function ReportSheet({ content, close }: { content: Data; close: () => void }) {
  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Sheet title="Paylaşımı şikâyet et" close={close}>
      <Field label="Gerekçe" multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title="Gönder" loading={busy} disabled={!reason.trim()} onPress={async () => (await act(() => request(`/community/content/${content.id}/reports`, { reason }), "Şikâyetin incelemeye alındı.")) && close()} />
    </Sheet>
  );
}
/** Topics by category, or the replies of one topic. */
export function Forum({ parent }: { parent?: string }) {
  const { session, revision, act, busy } = useApp();
  const router = useRouter();
  const signInTo = useSignInTo();
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [report, setReport] = useState<Data | null>(null);
  const categories = useResource<Data[]>(parent ? null : "/community/categories");
  const state = useResource<Data>("/community/content?" + query({ page, parent, category: category || undefined }), revision);
  return (
    <>
      {parent ? null : <Select label="Kategori" options={[{ value: "", label: "Tüm kategoriler" }, ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name + (c.archived ? " (Arşiv)" : "") }))]} value={category} onChange={(v) => (setCategory(v), setPage(1))} />}
      <Resource state={state}>
        {(d) => (
          <>
            {!d.items.length ? <T kind="muted">{parent ? "Henüz yanıt yok." : "Bu bölümde henüz konu yok."}</T> : null}
            {d.items.map((c: Data) => (
              <Panel key={c.id}>
                <Author item={c} />
                {c.title ? <T kind="h3">{c.title}</T> : null}
                <T selectable>{c.body}</T>
                {c.has_image ? <RemoteImage path={contentImage(c.id)} label="Paylaşım fotoğrafı" /> : null}
                <Row wrap>
                  {c.kind !== "Reply" && c.id !== parent && !c.locked ? <Button compact icon={MessageCircle} title="Yanıtlar" onPress={() => router.push(`/topic/${c.id}`)} /> : null}
                  {c.locked ? <Badge text="Kilitli" /> : null}
                  {session?.authenticated ? <Button compact title="Şikâyet et" onPress={() => setReport(c)} /> : null}
                </Row>
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      {!parent ? null : session?.authenticated ? (
        <Panel>
          <T kind="h3">Yanıt yaz</T>
          <Field label="Metin" multiline maxLength={3000} value={body} onChangeText={setBody} hint={`${body.length}/3000 · Düz metin. Kişisel bilgi ve bağlantı paylaşma.`} />
          <Button kind="primary" title="Gönder" loading={busy} disabled={!body.trim()} onPress={async () => (await act(() => request("/community/content", { kind: "Reply", body, title: "", parent }), "Yanıtın yayımlandı.")) && setBody("")} />
        </Panel>
      ) : <Button title="Yanıt yazmak için giriş yap" onPress={() => void signInTo(`/topic/${parent}`)} />}
      {report ? <ReportSheet content={report} close={() => setReport(null)} /> : null}
    </>
  );
}

export function MyContent() {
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
            {!items.length ? <T kind="muted">Henüz paylaşımın yok.</T> : null}
            {items.map((c) => (
              <Panel key={c.id}>
                <T kind="h3">{contentTitle(c)}</T>
                <T>{c.body}</T>
                {c.has_image ? <RemoteImage path={contentImage(c.id)} label="Paylaşım fotoğrafım" /> : null}
                <T kind="small">{details(contentStatuses[c.status], c.status !== "Published" && c.reason)}</T>
                <Row wrap>
                  <Button compact title="Düzenle" disabled={busy || c.status === "Removed"} onPress={() => setEdit(c)} />
                  <Button compact kind="danger" title="Sil" disabled={busy || c.status === "Removed"} onPress={() => confirm("Paylaşımı sil", "Bu paylaşım silinsin mi? Bu işlem geri alınamaz.", "Sil", () => void act(() => request(`/community/content/${c.id}?version=${c.version}`, undefined, "DELETE"), "Paylaşım silindi."))} />
                  {c.kind === "Topic" && c.status === "Published" ? <TopicLink id={c.id} /> : null}
                  {removed(c) && c.reason ? <Button compact title="Karara itiraz et" onPress={() => (setAppeal(c), setMessage(""))} /> : null}
                </Row>
                {c.appeals?.map((a: Data) => <T key={a.id} kind="small">{details(a.status === "Pending" ? "İtirazın inceleniyor" : "İtirazın sonuçlandı", a.resolution)}</T>)}
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {edit ? (
        <Sheet title="Paylaşımı düzenle" close={() => setEdit(null)}>
          {edit.kind === "Topic" ? <Field label="Başlık" maxLength={120} value={edit.title} onChangeText={(title) => setEdit({ ...edit, title })} /> : null}
          <Field label="Metin" multiline maxLength={3000} value={edit.body} onChangeText={(body) => setEdit({ ...edit, body })} />
          {edit.has_image ? <Check2 label="Fotoğrafı kaldır ve paylaşım iznini geri çek" value={!!edit.removePhoto} onChange={(removePhoto) => setEdit({ ...edit, removePhoto })} /> : null}
          {removed(edit) ? <T kind="muted">Moderatörün kaldırdığı içerik yeniden onaylanana kadar gizli kalır.</T> : null}
          <Button kind="primary" title="Kaydet" loading={busy} disabled={!edit.body.trim() || (edit.kind === "Topic" && !edit.title?.trim())} onPress={async () => (await act(() => request(`/community/content/${edit.id}`, {
            kind: edit.kind, body: edit.body, title: edit.title, garage: edit.kind === "Comment" ? edit.garage : null, category: edit.kind === "Topic" ? edit.category_id : null, parent: edit.parent_id,
            version: edit.version, postType: edit.post_type, variant: edit.variant_id, space: edit.space_id, list: edit.list_id, removePhoto: !!edit.removePhoto,
          }, "PUT"), removed(edit) ? "Düzenleme incelemeye gönderildi." : "Düzenleme kaydedildi.")) && setEdit(null)} />
        </Sheet>
      ) : null}
      {appeal ? (
        <Sheet title="Moderasyon kararına itiraz" close={() => setAppeal(null)}>
          <T>{appeal.reason}</T>
          <Field label="Açıklama" multiline maxLength={2000} value={message} onChangeText={setMessage} />
          <Button kind="primary" title="Gönder" loading={busy} disabled={!message.trim()} onPress={async () => (await act(() => request(`/community/content/${appeal.id}/appeals`, { message }), "İtiraz incelemeye alındı.")) && setAppeal(null)} />
        </Sheet>
      ) : null}
    </>
  );
}
function TopicLink({ id }: { id: string }) {
  const router = useRouter();
  return <Button compact title="Yanıtları gör" onPress={() => router.push(`/topic/${id}`)} />;
}
