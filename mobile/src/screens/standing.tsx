import React, { useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, ErrorBox, Field, Panel, Resource, Screen, T } from "@/ui/kit";
import { DeleteAccount } from "./delete-account";

function AccountAppeal({ data }: { data: Data }) {
  const { act, busy, refresh } = useApp();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const allowed = data.appeal?.canSubmit === true;
  const reason = data.appeal?.reason;
  return (
    <>
      <Panel>
        <T kind="h2">Hesap itirazı</T>
        {reason ? <T>{reason}</T> : null}
        <Field label="İtiraz açıklaman" multiline maxLength={2000} value={message} editable={allowed && !busy} placeholder="Karara neden itiraz ettiğini yaz." onChangeText={(v) => (setMessage(v), setError(""))} />
        {error ? <ErrorBox text={error} /> : null}
        <Button kind="primary" title={data.appeal?.pending ? "İtiraz incelemede" : "İtiraz gönder"} loading={busy} disabled={!allowed || !message.trim()} onPress={async () => {
          const ok = await act(async () => {
            try {
              return await request("/access/appeals", { message: message.trim() });
            } catch (e) {
              setError((e as Error).message);
              if (e instanceof ApiError && [403, 409].includes(e.status)) refresh();
              throw e;
            }
          }, "İtirazın kaydedildi ve incelemeye gönderildi.");
          if (ok) setMessage("");
        }} />
      </Panel>
      {data.appeals?.map((a: Data) => (
        <Panel key={a.id}>
          <T kind="strong">{appealText(a)}</T>
          <T>{a.message}</T>
          {a.resolution ? <T kind="muted">Yanıt: {a.resolution}</T> : null}
        </Panel>
      ))}
    </>
  );
}
export const appealText = (a: Data) =>
  a.status === "Pending" ? "İnceleme bekliyor" : a.decision === "Approved" ? "Kabul edildi · Hesabın açıldı" : a.decision === "Rejected" ? "Reddedildi" : "Yanıtlandı · Hesap durumu değiştirilmedi";

function StatusRefresh() {
  const { loadSession, refresh, busy } = useApp();
  const [checking, setChecking] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Button title={checking ? "Kontrol ediliyor…" : "Hesap durumunu kontrol et"} loading={checking} disabled={busy} onPress={async () => {
        setChecking(true);
        await loadSession();
        refresh();
        setChecking(false);
      }} />
      <T kind="small">Yönetici kararını ve itiraz sonucunu yeniden kontrol eder. Yeni itiraz göndermez.</T>
    </View>
  );
}
const statusText: Record<string, string> = { Suspended: "Hesabın askıya alınmış", Banned: "Hesabın kullanıma kapatılmış", Inactive: "Hesabın pasife alınmış", Deleted: "Bu hesap silinmiş", Active: "Hesabın aktif" };
export function RestrictedAccount() {
  const { revision, session, signOut, busy } = useApp();
  const c = useColors();
  const state = useResource<Data>("/access/status", revision);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen title="Hesap durumu">
        {session?.publicId ? <T kind="muted" selectable>Hesap kimliği: {session.publicId}</T> : null}
        <Resource state={state}>
          {(d) => (
            <>
              <Panel>
                <T kind="h2">{statusText[d.account.account_status] || d.account.account_status}</T>
                {d.account.status_reason ? <T>{d.account.status_reason}</T> : null}
                {d.account.account_status === "Deleted" ? <T>Hesabının silinmesi kararına itiraz edebilirsin. Başvurun yönetici tarafından incelenecek.</T> : null}
                {d.account.restricted_until ? <T kind="muted">Bitiş: {moment(d.account.restricted_until)}</T> : null}
              </Panel>
              <AccountAppeal data={d} />
            </>
          )}
        </Resource>
        <StatusRefresh />
        <Button title="Çıkış yap" disabled={busy} onPress={() => void signOut()} />
        {state.data && state.data.account.account_status !== "Deleted" ? <DeleteAccount /> : null}
      </Screen>
    </SafeAreaView>
  );
}
export function AccountStanding() {
  const { revision } = useApp();
  const { data } = useResource<Data>("/access/status", revision);
  if (!data?.account?.community_restricted && !data?.warnings?.length) return null;
  return (
    <Panel>
      <T kind="h2">Hesap bilgilendirmeleri</T>
      {data.warnings?.map((w: Data, i: number) => <T key={i}>Uyarı: {w.reason}</T>)}
      {data.account.community_restricted ? (
        <>
          <T>Topluluk faaliyetlerin kısıtlı: {data.account.community_reason}</T>
          {data.account.community_until ? <T kind="muted">Bitiş: {moment(data.account.community_until)}</T> : null}
          <AccountAppeal data={data} />
          <StatusRefresh />
        </>
      ) : null}
    </Panel>
  );
}
