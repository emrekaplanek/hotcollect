import { t as _t, ui as _ui } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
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
  useHCTranslation(["common","problems"]);

  const { act, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const send = async () => {
    const body = { message, client: Platform.OS === "ios" ? "ios" : "android", appVersion: Constants.expoConfig?.version ?? "" };
    if (await act(() => request("/problem-reports", body), _t("m_11dc4469"))) {
      setMessage("");
      setOpen(false);
    }
  };
  return (
    <>
      <Button title={_t("m_1d168586")} onPress={() => setOpen(true)} />
      {open ? (
        <Sheet title={_t("m_1d168586")} close={() => setOpen(false)}>
          <Field label={_t("m_e7710959")} multiline maxLength={2000} value={message} onChangeText={setMessage} />
          <T kind="small">{_t("m_a412d0b9")}</T>
          <Button kind="primary" title={_t("m_5228efad")} loading={busy} disabled={message.trim().length < 10} onPress={() => void send()} />
        </Sheet>
      ) : null}
    </>
  );
}

/** A person, not a post: it reaches the same admin list, so it needs no store of its own. */
export function ReportPerson({ username, close }: { username: string; close: () => void }) {
  useHCTranslation(["common","problems"]);

  const { act, busy } = useApp();
  const [reason, setReason] = useState("");
  return (
    <Sheet title={_t("profile.report")} close={close}>
      <T kind="small">{_t("profile.reportHelp")}</T>
      <Field label={_t("m_0bfd00e9")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
      <Button kind="primary" title={_t("m_5228efad")} loading={busy} disabled={!reason.trim()} onPress={async () => (await act(() => request("/problem-reports", {
        message: `Kullanıcı şikâyeti: @${username}\n${reason.trim()}`, client: Platform.OS === "ios" ? "ios" : "android", appVersion: Constants.expoConfig?.version ?? "",
      }), _t("profile.reported"))) && close()} />
    </Sheet>
  );
}

export function ProblemsScreen() {
  useHCTranslation(["common","problems"]);

  const { session, revision, act, busy } = useApp();
  const allowed = seesProblems(session);
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Data | null>(null);
  const [resolution, setResolution] = useState("");
  const state = useResource<Data>(allowed ? "/admin/problem-reports?" + query({ status, page }) : null, revision);
  if (!allowed) return <Screen title={_t("m_9bc6f45e")}><T>{_t("m_46b85ff9")}</T></Screen>;
  return (
    <Screen title={_t("m_9bc6f45e")}>
      <Select label={_t("m_27c7e486")} options={STATES} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
      <Resource state={state}>
        {(d) => (
          <>
            {!d.items.length ? <T kind="muted">{status === "Open" ? _t("m_27e60553") : _t("m_5d5fe208")}</T> : null}
            {d.items.map((r: Data) => (
              <Panel key={r.id}>
                <T kind="small">{r.reporter_name || _t("m_e2fd264f")} · {[clients[r.client], r.app_version].filter(Boolean).join(" ")} · {moment(r.created_at)}</T>
                <T>{r.message}</T>
                {r.status === "Resolved"
                  ? <T kind="muted">{r.reviewer_name || _t("m_36211850")} · {moment(r.reviewed_at)}{r.resolution ? _t("m_cc7ce1c5", {p0: r.resolution}) : ""}</T>
                  : <Button title={_t("m_a6d3b909")} onPress={() => (setChosen(r), setResolution(""))} />}
              </Panel>
            ))}
            <Pager page={d.page} total={Number(d.total)} size={d.pageSize} setPage={setPage} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title={_t("m_28d46e42")} close={() => setChosen(null)}>
          <T>{chosen.message}</T>
          <Field label={_t("m_1eec998b")} multiline maxLength={1000} value={resolution} onChangeText={setResolution} />
          <Button kind="primary" title={_t("m_a6d3b909")} loading={busy} onPress={async () => (await act(() => request("/admin/problem-reports/" + chosen.id, { resolution }, "PUT"), _t("m_390dde05"))) && setChosen(null)} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
