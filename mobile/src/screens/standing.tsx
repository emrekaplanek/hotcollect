import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import React, { useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ApiError, request, type Row as Data } from "@/lib/api";
import { useApp, useColors, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, ErrorBox, Field, Panel, Resource, Screen, T } from "@/ui/kit";
import { DeleteAccount } from "./delete-account";

function AccountAppeal({ data }: { data: Data }) {
  useHCTranslation(["common","standing"]);

  const { act, busy, refresh } = useApp();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const allowed = data.appeal?.canSubmit === true;
  const reason = data.appeal?.reason;
  return (
    <>
      <Panel>
        <T kind="h2">{_t("m_68215bb6")}</T>
        {reason ? <T>{reason}</T> : null}
        <Field label={_t("m_c12f6978")} multiline maxLength={2000} value={message} editable={allowed && !busy} placeholder={_t("m_c0bf6fc5")} onChangeText={(v) => (setMessage(v), setError(""))} />
        {error ? <ErrorBox text={error} /> : null}
        <Button kind="primary" title={data.appeal?.pending ? _t("m_ae0f6d3a") : _t("m_a4d9294f")} loading={busy} disabled={!allowed || !message.trim()} onPress={async () => {
          const ok = await act(async () => {
            try {
              return await request("/access/appeals", { message: message.trim() });
            } catch (e) {
              setError((e as Error).message);
              if (e instanceof ApiError && [403, 409].includes(e.status)) refresh();
              throw e;
            }
          }, _t("m_37d0a5c7"));
          if (ok) setMessage("");
        }} />
      </Panel>
      {data.appeals?.map((a: Data) => (
        <Panel key={a.id}>
          <T kind="strong">{appealText(a)}</T>
          <T>{a.message}</T>
          {a.resolution ? <T kind="muted">{_t("m_c1dfa268", {p0: a.resolution})}</T> : null}
        </Panel>
      ))}
    </>
  );
}
export const appealText = (a: Data) =>
  a.status === "Pending" ? _t("m_c5c3670f") : a.decision === "Approved" ? _t("m_6567e124") : a.decision === "Rejected" ? "Reddedildi" : _t("m_43b64e81");

function StatusRefresh() {
  useHCTranslation(["common","standing"]);

  const { loadSession, refresh, busy } = useApp();
  const [checking, setChecking] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Button title={checking ? _t("m_9ccdad75") : _t("m_b593038b")} loading={checking} disabled={busy} onPress={async () => {
        setChecking(true);
        await loadSession();
        refresh();
        setChecking(false);
      }} />
      <T kind="small">{_t("m_3fa39716")}</T>
    </View>
  );
}
const statusText: Record<string, string> = { Suspended: "Hesabın askıya alınmış", Banned: "Hesabın kullanıma kapatılmış", Inactive: "Hesabın pasife alınmış", Deleted: "Bu hesap silinmiş", Active: "Hesabın aktif" };
export function RestrictedAccount() {
  useHCTranslation(["common","standing"]);

  const { revision, session, signOut, busy } = useApp();
  const c = useColors();
  const state = useResource<Data>("/access/status", revision);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <Screen title={_t("m_172dacee")}>
        {session?.publicId ? <T kind="muted" selectable>{_t("m_a6fdf87c", {p0: session.publicId})}</T> : null}
        <Resource state={state}>
          {(d) => (
            <>
              <Panel>
                <T kind="h2">{_ui(statusText[d.account.account_status]) || d.account.account_status}</T>
                {d.account.status_reason ? <T>{d.account.status_reason}</T> : null}
                {d.account.account_status === "Deleted" ? <T>{_t("m_a0662236")}</T> : null}
                {d.account.restricted_until ? <T kind="muted">{_t("m_fec3b962")}{" "}{moment(d.account.restricted_until)}</T> : null}
              </Panel>
              <AccountAppeal data={d} />
            </>
          )}
        </Resource>
        <StatusRefresh />
        <Button title={_t("m_432b2bf4")} disabled={busy} onPress={() => void signOut()} />
        {state.data && state.data.account.account_status !== "Deleted" ? <DeleteAccount /> : null}
      </Screen>
    </SafeAreaView>
  );
}
export function AccountStanding() {
  useHCTranslation(["common","standing"]);

  const { revision } = useApp();
  const { data } = useResource<Data>("/access/status", revision);
  if (!data?.account?.community_restricted && !data?.warnings?.length) return null;
  return (
    <Panel>
      <T kind="h2">{_t("m_49c45efb")}</T>
      {data.warnings?.map((w: Data, i: number) => <T key={i}>{_t("m_cc489aa5", {p0: w.reason})}</T>)}
      {data.account.community_restricted ? (
        <>
          <T>{_t("m_4a929a85", {p0: data.account.community_reason})}</T>
          {data.account.community_until ? <T kind="muted">{_t("m_fec3b962")}{" "}{moment(data.account.community_until)}</T> : null}
          <AccountAppeal data={data} />
          <StatusRefresh />
        </>
      ) : null}
    </Panel>
  );
}
