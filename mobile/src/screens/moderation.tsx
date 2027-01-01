import { ui as _ui, t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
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
  useHCTranslation(["common","moderation"]);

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
    <Screen title={_t("m_364a1dfb")}>
      <ContentAppeals />
      {can(session, "CommunityManage") ? <Categories /> : null}
      <Select label={_t("m_27c7e486")} options={QUEUES} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
      <Resource state={state}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">{_t("m_d5be7009")}</T> : null}
            {items.map((c) => (
              <Panel key={c.id}>
                <T kind="small">{_t("m_baa8d021", {p0: c.display_name, p1: c.version, p2: c.reports})}</T>
                <T kind="h3">{contentTitle(c)}</T>
                <T>{c.body}</T>
                {c.has_image ? <RemoteImage path={`/community/content/${c.id}/image`} label={_t("m_54954d5e")} /> : null}
                <Button title={_t("m_e78a3414")} onPress={() => (setChosen(c), setReason(""))} />
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title={_t("m_d8d744f2")} close={() => setChosen(null)}>
          <T>{chosen.body}</T>
          {chosen.has_image ? (
            <>
              <RemoteImage path={`/community/content/${chosen.id}/image`} label={_t("m_1bd3442c")} />
              <Check2 label={_t("m_bbf2d772")} value={!!chosen.photoReviewed} onChange={(photoReviewed) => setChosen({ ...chosen, photoReviewed })} />
            </>
          ) : null}
          <Disclosure title={_t("m_23c7ba4b")}><Details id={chosen.id} /></Disclosure>
          <Field label={_t("m_0bfd00e9")} multiline maxLength={1000} value={reason} onChangeText={setReason} />
          {["Rejected", "Removed"].includes(chosen.status) ? <Button title={_t("m_ca281bf8")} disabled={blocked} onPress={() => void decide({ decision: "PendingReview" }, _t("m_2662287a"))} /> : null}
          {(chosen.status === "PendingReview" ? ["Published", "Rejected"] : chosen.status === "Published" ? ["Removed"] : []).map((decision) => (
            <Button key={decision} kind={decision === "Published" ? "primary" : "danger"} title={decisions[decision]} disabled={blocked || (decision === "Published" && chosen.has_image && !chosen.photoReviewed)}
              onPress={() => void decide({ decision, photoReviewed: !!chosen.photoReviewed }, _t("m_c4ff4b02"))} />
          ))}
          <Button title={chosen.locked ? _t("m_42f60e13") : _t("m_12e72e8d")} disabled={blocked} onPress={() => void decide({ decision: "Manage", locked: !chosen.locked }, _t("m_506c1655"))} />
        </Sheet>
      ) : null}
    </Screen>
  );
}
function Details({ id }: { id: string }) {
  useHCTranslation(["common","moderation"]);

  const state = useResource<Data>("/community/moderation/" + id);
  return (
    <Resource state={state} rows={1}>
      {(d) => (
        <>
          {d.reports.map((r: Data) => <T key={r.id}>{_t("m_f6769c23", {p0: r.reason})}</T>)}
          {d.history.map((h: Data, i: number) => <T key={i} kind="muted">{_t("m_d39b9693")}{" "}{h.version} · {details(_ui(actions[h.action]) || h.action, h.reason)}</T>)}
        </>
      )}
    </Resource>
  );
}
function ContentAppeals() {
  useHCTranslation(["common","moderation"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState<Data | null>(null);
  const [resolution, setResolution] = useState("");
  const state = useResource<Data[]>("/community/content-appeals?page=" + page, revision);
  return (
    <Disclosure title={_t("m_1b08c2de", {p0: state.data?.length ? _t("m_a9549fa2", {p0: state.data.length}) : ""})}>
      <Resource state={state} rows={1}>
        {(items) => (
          <>
            {!items.length ? <T kind="muted">{_t("m_6d42b850")}</T> : null}
            {items.map((a) => (
              <Panel key={a.id}>
                <T kind="h3">{a.title || _t("m_c78299c5")}</T>
                <T>{a.body}</T>
                <T kind="muted">{_t("m_6311c2b0", {p0: a.reason})}</T>
                <T>{_t("m_9101cf4f", {p0: a.message})}</T>
                <Button title={_t("m_a6d3b909")} onPress={() => (setChosen(a), setResolution(""))} />
              </Panel>
            ))}
            <Steps page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen ? (
        <Sheet title={_t("m_43352ffe")} close={() => setChosen(null)}>
          <Field label={_t("m_11d065dc")} multiline maxLength={1000} value={resolution} onChangeText={setResolution} />
          <T kind="muted">{_t("m_9cb25882")}</T>
          <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!resolution.trim()} onPress={async () => (await act(() => request("/community/content-appeals/" + chosen.id, { resolution }, "PUT"), _t("m_a21771b0"))) && setChosen(null)} />
        </Sheet>
      ) : null}
    </Disclosure>
  );
}
function Categories() {
  useHCTranslation(["common","moderation"]);

  const { revision, act, busy } = useApp();
  const state = useResource<Data[]>("/community/categories", revision);
  const [edit, setEdit] = useState<Data | null>(null);
  return (
    <Disclosure title={_t("m_b3064828")}>
      <Button title={_t("m_ddca268e")} onPress={() => setEdit({ id: Crypto.randomUUID(), name: "", admin_only: false, archived: false, position: 10 })} />
      <Resource state={state} rows={1}>
        {(items) => items.map((c) => (
          <Row key={c.id}><T style={{ flex: 1 }}>{details(c.name, c.archived && _t("m_46107adc"), c.admin_only && _t("m_b4d8cbbf"))}</T><Button compact title={_t("m_4d81c255")} label={_t("m_01a06983", {p0: c.name})} onPress={() => setEdit(c)} /></Row>
        ))}
      </Resource>
      {edit ? (
        <Sheet title={_t("m_629be1bb")} close={() => setEdit(null)}>
          <Field label={_t("m_46d54a78")} maxLength={80} value={edit.name} onChangeText={(name) => setEdit({ ...edit, name })} />
          <Field label={_t("m_c77dde20")} keyboardType="number-pad" maxLength={5} value={String(edit.position)} onChangeText={(v) => setEdit({ ...edit, position: Number(v.replace(/\D/g, "")) })} />
          <Check2 label={_t("m_62a6909b")} value={edit.admin_only} onChange={(admin_only) => setEdit({ ...edit, admin_only })} />
          <Check2 label={_t("m_119ad12f")} value={edit.archived} onChange={(archived) => setEdit({ ...edit, archived })} />
          <Button kind="primary" title={_t("m_80a231d5")} loading={busy} disabled={!edit.name.trim()} onPress={async () =>
            (await act(() => request("/community/categories/" + edit.id, { name: edit.name, adminOnly: edit.admin_only, archived: edit.archived, position: edit.position }, "PUT"), _t("m_9334d805"))) && setEdit(null)} />
        </Sheet>
      ) : null}
    </Disclosure>
  );
}
