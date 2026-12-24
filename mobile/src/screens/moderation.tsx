import * as Crypto from "expo-crypto";
import React, { useState } from "react";
import { query, request, type Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { details } from "@/lib/tools";
import { Button, Check2, Field, opts, Panel, Resource, Row, Screen, Select, Sheet, Steps, T } from "@/ui/kit";
import { RemoteImage } from "@/ui/vehicle";
import { Disclosure } from "./saved-filters";
import { contentStatuses, contentTitle } from "./social";

const actions: Record<string, string> = { edit: "Yazar düzenledi", Manage: "Konu durumu değiştirildi", ...contentStatuses };
const QUEUES = opts(["PendingReview", "Reported", "Published", "Rejected", "Removed"].map((s) => [s, contentStatuses[s]]));
const decisions: Record<string, string> = { Published: "Yayımla", Rejected: "Reddet", Removed: "Kaldır" };

export function ModerationScreen() {
  const { revision, act, busy, session } = useApp();
  const [status, setStatus] = useState("PendingReview");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Data | null>(null);
  const [reason, setReason] = useState("");
  const state = useResource<Data[]>("/community/moderation?" + query({ status, page }), revision);
  const decide = async (body: Data, message: string) => {
    if (await act(() => request("/community/moderation/" + chosen!.id, { reason, version: chosen!.version, ...body }, "PUT"), message)) setChosen(null);
  };
  const blocked = busy || !reason.trim();
  return (
    <Screen title="Topluluk moderasyonu">
      <ContentAppeals />
      {can(session, "CommunityManage") ? <Categories /> : null}
      <Select label="Durum" options={QUEUES} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
      <Resource state={state}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">Bu kuyrukta paylaşım yok.</T> : null}
            {items.map((c) => (
              <Panel key={c.id}>
                <T kind="small">{c.display_name} · Sürüm {c.version} · {c.reports} şikâyet</T>
                <T kind="h3">{contentTitle(c)}</T>
                <T>{c.body}</T>
                {c.has_image ? <RemoteImage path={`/community/content/${c.id}/image`} label="Paylaşım fotoğrafı" /> : null}
                <Button title="İncele" onPress={() => (setChosen(c), setReason(""))} />
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title="Moderasyon kararı" close={() => setChosen(null)}>
          <T>{chosen.body}</T>
          {chosen.has_image ? (
            <>
              <RemoteImage path={`/community/content/${chosen.id}/image`} label="İncelenen paylaşım fotoğrafı" />
              <Check2 label="Fotoğrafı inceledim; uygunsuz içerik, kişisel veya hassas bilgi içermiyor." value={!!chosen.photoReviewed} onChange={(photoReviewed) => setChosen({ ...chosen, photoReviewed })} />
            </>
          ) : null}
          <Disclosure title="Şikâyetler ve geçmiş"><Details id={chosen.id} /></Disclosure>
          <Field label="Gerekçe" multiline maxLength={1000} value={reason} onChangeText={setReason} />
          {["Rejected", "Removed"].includes(chosen.status) ? <Button title="Yeniden incelemeye al" disabled={blocked} onPress={() => void decide({ decision: "PendingReview" }, "Yeniden incelemeye alındı.")} /> : null}
          {(chosen.status === "PendingReview" ? ["Published", "Rejected"] : chosen.status === "Published" ? ["Removed"] : []).map((decision) => (
            <Button key={decision} kind={decision === "Published" ? "primary" : "danger"} title={decisions[decision]} disabled={blocked || (decision === "Published" && chosen.has_image && !chosen.photoReviewed)}
              onPress={() => void decide({ decision, photoReviewed: !!chosen.photoReviewed }, "Karar kaydedildi.")} />
          ))}
          <Button title={chosen.locked ? "Kilidi aç" : "Kilitle"} disabled={blocked} onPress={() => void decide({ decision: "Manage", locked: !chosen.locked }, "Konu durumu değişti.")} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
function Details({ id }: { id: string }) {
  const state = useResource<Data>("/community/moderation/" + id);
  return (
    <Resource state={state} rows={1}>
      {(d) => (
        <>
          {d.reports.map((r: Data) => <T key={r.id}>Şikâyet: {r.reason}</T>)}
          {d.history.map((h: Data, i: number) => <T key={i} kind="muted">Sürüm {h.version} · {details(actions[h.action] || h.action, h.reason)}</T>)}
        </>
      )}
    </Resource>
  );
}
function ContentAppeals() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Data | null>(null);
  const [resolution, setResolution] = useState("");
  const state = useResource<Data[]>("/community/content-appeals?page=" + page, revision);
  return (
    <Disclosure title={`İçerik itirazları${state.data?.length ? ` (${state.data.length})` : ""}`}>
      <Resource state={state} rows={1}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">Bekleyen itiraz yok.</T> : null}
            {items.map((a) => (
              <Panel key={a.id}>
                <T kind="h3">{a.title || "Paylaşım"}</T>
                <T>{a.body}</T>
                <T kind="muted">Karar: {a.reason}</T>
                <T>İtiraz: {a.message}</T>
                <Button title="Sonuçlandır" onPress={() => (setChosen(a), setResolution(""))} />
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title="İçerik itirazı sonucu" close={() => setChosen(null)}>
          <Field label="Sonuç açıklaması" multiline maxLength={1000} value={resolution} onChangeText={setResolution} />
          <T kind="muted">İçerik yeniden yayımlanacaksa moderasyon kuyruğundan güncel sürümü incele.</T>
          <Button kind="primary" title="Kaydet" loading={busy} disabled={!resolution.trim()} onPress={async () => (await act(() => request("/community/content-appeals/" + chosen.id, { resolution }, "PUT"), "İtiraz sonucu kaydedildi.")) && setChosen(null)} />
        </Sheet>
      ) : null}
    </Disclosure>
  );
}
function Categories() {
  const { revision, act, busy } = useApp();
  const state = useResource<Data[]>("/community/categories", revision);
  const [edit, setEdit] = useState<Data | null>(null);
  return (
    <Disclosure title="Kategori yönetimi">
      <Button title="Yeni kategori" onPress={() => setEdit({ id: Crypto.randomUUID(), name: "", admin_only: false, archived: false, position: 10 })} />
      <Resource state={state} rows={1}>
        {(items) => items.map((c) => (
          <Row key={c.id}><T style={{ flex: 1 }}>{details(c.name, c.archived && "Arşiv", c.admin_only && "Yalnız yönetici")}</T><Button compact title="Düzenle" label={`${c.name} düzenle`} onPress={() => setEdit(c)} /></Row>
        ))}
      </Resource>
      {edit ? (
        <Sheet title="Topluluk kategorisi" close={() => setEdit(null)}>
          <Field label="Ad" maxLength={80} value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
          <Field label="Sıra" keyboardType="number-pad" maxLength={5} value={String(edit.position)} onChangeText={(v) => setEdit({ ...edit, position: Number(v.replace(/\D/g, "")) })} />
          <Check2 label="Yalnız yönetici konu açabilir" value={edit.admin_only} onChange={(admin_only) => setEdit({ ...edit, admin_only })} />
          <Check2 label="Arşivle" value={edit.archived} onChange={(archived) => setEdit({ ...edit, archived })} />
          <Button kind="primary" title="Kaydet" loading={busy} disabled={!edit.name.trim()} onPress={async () =>
            (await act(() => request("/community/categories/" + edit.id, { name: edit.name, adminOnly: edit.admin_only, archived: edit.archived, position: edit.position }, "PUT"), "Kategori kaydedildi.")) && setEdit(null)} />
        </Sheet>
      ) : null}
    </Disclosure>
  );
}
