import { getCulture } from '../lib/locale-core';
import { ui as _ui, t as _t } from "../lib/locale-core";
import { useLocale as useHCTranslation } from "../lib/i18n";
import * as Crypto from "expo-crypto";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, Field, opts, Panel, Resource, Select, Sheet, Steps, T } from "@/ui/kit";
import { Stats } from "./admin-plans";

const n = (v: unknown) => Number(v || 0).toLocaleString(getCulture());
const kinds: Record<string, string> = { AdminGrant: "Yönetici ekledi", AdminDeduction: "Yönetici düştü", AdminAdjustment: "Yönetici düzeltti", ScanConsumption: "Tarama", ScanRefund: "Tarama iadesi", HotPointConversion: "Hot Point dönüşümü", RewardedAdReward: "Reklam ödülü", PromotionReward: "Kampanya", PhotoReward: "Fotoğraf katkısı", Expiration: "Süresi doldu" };
const accounts: Record<string, string> = { scan: "Bonus tarama", point: "Hot Point", standard: "Standart hak" };
const actions: Record<string, [string, string?, number?]> = {
  "scan+": ["Bonus tarama hakkı ekle", "scan", 1], "scan-": ["Bonus tarama hakkını geri al", "scan", -1], "point+": ["Hot Point ekle", "point", 1], "point-": ["Hot Point düş", "point", -1],
  limit: ["Kişisel tarama limiti ver"], unlimit: ["Kişisel limiti kaldır"],
};

/** One member's scan rights and points. Everything here changes only this member. */
export function Credits({ user, close }: { user: Data; close: () => void }) {
  useHCTranslation(["common","credits"]);

  const { session, revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>(`/access/users/${user.public_id}/credits?page=${page}`, revision);
  return (
    <Sheet title={_t("m_c5c58128")} close={close}>
      <T kind="h3">{user.display_name || user.verified_email || _t("m_0d649e75")}</T>
      <Resource state={state}>
        {(d) => (
          <>
            <Stats items={[
              [_t("m_1c13c07f"), n(d.rights.base)], [_t("m_3f4e74ec"), d.rights.override === null ? _t("app.none") : n(d.rights.override)], [_t("m_0b3183cd"), n(d.rights.used)], [_t("m_76a5dbe1"), n(d.rights.standardLeft)],
              [_t("m_caf652a8"), n(d.rights.bonus)], [_t("m_b36bae51"), d.rights.total === null ? _t("m_87e1b102") : n(d.rights.total)], [_t("m_45bb9cd2"), n(d.hotPoints)], [_t("m_c173a400"), _t("m_181d770e")],
            ]} />
            {can(session, "CreditsManage") && !user.protected_owner && user.account_status !== "Deleted" ? <Change key={d.version} user={user} data={d} /> : null}
            <T kind="h3">{_t("m_b61059b0")}</T>
            {d.entries.length ? d.entries.map((e: Data, i: number) => (
              <Panel key={e.id + e.type + i} style={{ gap: 2 }}>
                <T kind="strong">{_ui(accounts[e.account])}: {(e.amount > 0 ? "+" : "") + n(e.amount)} · {_ui(kinds[e.type]) || e.type}</T>
                {e.balance_after === null ? null : <T>{_t("m_1a41fd86")}{" "}{n(e.balance_before)} → {n(e.balance_after)}</T>}
                {e.reason ? <T>{e.reason}</T> : null}
                <T kind="small">{moment(e.created_at)}{e.performed_by ? ` · ${e.performed_by}` : ""}</T>
              </Panel>
            )) : <T kind="muted">{_t("m_c079c33d")}</T>}
            <Steps page={page} setPage={setPage} more={!!d.hasMore} />
          </>
        )}
      </Resource>
    </Sheet>
  );
}
function Change({ user, data: d }: { user: Data; data: Data }) {
  // "Onayla" comes from admincatalogchanges; loaded late, it would blank the whole screen for a moment.
  useHCTranslation(["common","credits","admincatalogchanges"]);

  const { act, busy } = useApp();
  const [action, setAction] = useState("scan+");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  // The same key goes with every retry of this one change, so a repeated request counts once.
  const [key, setKey] = useState(() => Crypto.randomUUID());
  const reset = <V,>(fn: (v: V) => void) => (v: V) => (fn(v), setAsking(false), setKey(Crypto.randomUUID()));
  const [label, account, sign = 1] = actions[action];
  const limit = action === "limit", remove = action === "unlimit";
  const balance = Number(account === "scan" ? d.rights.bonus : d.hotPoints);
  const value = /^\d+$/.test(amount.trim()) ? Number(amount) : NaN;
  const valid = remove || (limit ? value >= 0 && value <= 100_000 : value >= 1 && value <= (sign < 0 ? balance : 1_000_000));
  const summary = remove ? _t("m_45c7e1af", {p0: n(d.rights.base)})
    : limit ? _t("credits.limitChange", {p0: n(d.rights.limit), p1: n(value)})
    : _t("credits.change", {p0: _ui(accounts[account!]), p1: n(balance), p2: n(balance + sign * value)});
  const save = async () => {
    const base = `/access/users/${user.public_id}`;
    const saved = await act(() => account
      ? request(`${base}/credits`, { account, type: sign > 0 ? "AdminGrant" : "AdminDeduction", amount: sign * value, reason, key })
      : request(`${base}/scan-limit`, { limit: remove ? null : value, reason, version: d.version }, "PUT"), _t("m_4bae4a0e"));
    setAsking(false);
    if (saved) (setAmount(""), setReason(""), setKey(Crypto.randomUUID()));
  };
  return (
    <Panel>
      <Select label={_t("m_2727fa6a")} options={opts(Object.entries(actions).filter(([k]) => k !== "unlimit" || d.rights.override !== null).map(([k, [text]]) => [k, text]))} value={action} onChange={reset(setAction)} />
      {remove ? null : <Field label={limit ? _t("m_33d3cb9d") : _t("m_080b7bf7")} keyboardType="number-pad" value={amount} onChangeText={reset(setAmount)} hint={sign < 0 ? _t("m_1ae1cfd7", {p0: n(balance)}) : undefined} />}
      <Field label={_t("m_3ed27d84")} multiline maxLength={1000} value={reason} onChangeText={reset(setReason)} />
      {asking ? <T kind="strong" accessibilityLiveRegion="assertive">{_t("m_d6baf5fb", {p0: _ui(label), p1: summary})}</T> : null}
      <Button kind="primary" title={asking ? _t("m_317646a5") : _t("m_a6d41ede")} loading={busy} disabled={!valid || !reason.trim()} onPress={() => (asking ? void save() : setAsking(true))} />
      {asking ? <Button title={_t("m_5ad62e9f")} onPress={() => setAsking(false)} /> : null}
    </Panel>
  );
}
