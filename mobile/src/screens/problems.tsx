import Constants from "expo-constants";
import React, { useState } from "react";
import { Platform } from "react-native";
import { query, request, type Row as Data } from "@/lib/api";
import { can, type Session, useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, Field, opts, Pager, Panel, Resource, Screen, Select, Sheet, T } from "@/ui/kit";

const clients: Record<string, string> = { web: "Web", ios: "iOS", android: "Android" };
const STATES = opts([["Open", "Bekleyen"], ["Resolved", "Sonuçlanan"]]);
/** The backend decides too: these reports need the Admin role and the review permission. */
export const seesProblems = (session: Session | null) => !!session?.admin && can(session, "ModerationReview");

/** Help page: the text goes to the admin panel, never to a third party. */
export function ReportProblem() {
  const { act, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const send = async () => {
    const body = { message, client: Platform.OS === "ios" ? "ios" : "android", appVersion: Constants.expoConfig?.version ?? "" };
    if (await act(() => request("/problem-reports", body), "Bildirimin yönetime iletildi.")) {
      setMessage("");
      setOpen(false);
    }
  };
  return (
    <>
      <Button title="Teknik Sorun Bildir" onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title="Teknik Sorun Bildir" close={() => setOpen(false)}>
          <Field label="Ne yaparken, ne oldu?" multiline maxLength={2000} value={message} onChangeText={setMessage} />
          <T kind="small">Bildirimini yöneticiler okur; uygulama sürümü ve telefon türü (iOS veya Android) eklenir. Parola, telefon veya adres yazma. Sonuçlandığında Bildirimler ekranında görürsün.</T>
          <Button kind="primary" title="Gönder" loading={busy} disabled={message.trim().length < 10} onPress={() => void send()} />
        </Sheet>
      ) : null}
    </>
  );
}

export function ProblemsScreen() {
  const { session, revision, act, busy } = useApp();
  const allowed = seesProblems(session);
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Data | null>(null);
  const [resolution, setResolution] = useState("");
  const state = useResource<Data>(allowed ? "/admin/problem-reports?" + query({ status, page }) : null, revision);
  if (!allowed) return <Screen title="Teknik sorun bildirimleri"><T>Bu alan için yönetici yetkisi gerekir.</T></Screen>;
  return (
    <Screen title="Teknik sorun bildirimleri">
      <Select label="Durum" options={STATES} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
      <Resource state={state}>
        {(d) => (
          <>
            {!d.items.length ? <T kind="muted">{status === "Open" ? "Bekleyen bildirim yok." : "Sonuçlanan bildirim yok."}</T> : null}
            {d.items.map((r: Data) => (
              <Panel key={r.id}>
                <T kind="small">{r.reporter_name || "Adı kayıtlı değil"} · {[clients[r.client], r.app_version].filter(Boolean).join(" ")} · {moment(r.created_at)}</T>
                <T>{r.message}</T>
                {r.status === "Resolved"
                  ? <T kind="muted">{r.reviewer_name || "Yönetici"} · {moment(r.reviewed_at)}{r.resolution ? ` · Yanıt: ${r.resolution}` : ""}</T>
                  : <Button title="Sonuçlandır" onPress={() => (setChosen(r), setResolution(""))} />}
              </Panel>
            ))}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title="Bildirimi Sonuçlandır" close={() => setChosen(null)}>
          <T>{chosen.message}</T>
          <Field label="Kullanıcıya yanıt (isteğe bağlı)" multiline maxLength={1000} value={resolution} onChangeText={setResolution} />
          <Button kind="primary" title="Sonuçlandır" loading={busy} onPress={async () => (await act(() => request("/admin/problem-reports/" + chosen.id, { resolution }, "PUT"), "Bildirim sonuçlandırıldı.")) && setChosen(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
