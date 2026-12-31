import * as Crypto from "expo-crypto";
import React, { useState } from "react";
import { request, type Row as Data } from "@/lib/api";
import { can, useApp, useResource } from "@/lib/state";
import { moment } from "@/lib/tools";
import { Button, Field, opts, Panel, Resource, Select, Sheet, Steps, T } from "@/ui/kit";
import { Stats } from "./admin-plans";

const n = (v: unknown) => Number(v || 0).toLocaleString("tr-TR");
const kinds: Record<string, string> = { AdminGrant: "Yönetici ekledi", AdminDeduction: "Yönetici düştü", AdminAdjustment: "Yönetici düzeltti", ScanConsumption: "Tarama", ScanRefund: "Tarama iadesi", HotPointConversion: "Hot Point dönüşümü", RewardedAdReward: "Reklam ödülü", PromotionReward: "Kampanya", PhotoReward: "Fotoğraf katkısı", Expiration: "Süresi doldu" };
const accounts: Record<string, string> = { scan: "Bonus tarama", point: "Hot Point", standard: "Standart hak" };
const actions: Record<string, [string, string?, number?]> = {
  "scan+": ["Bonus tarama hakkı ekle", "scan", 1], "scan-": ["Bonus tarama hakkını geri al", "scan", -1], "point+": ["Hot Point ekle", "point", 1], "point-": ["Hot Point düş", "point", -1],
  limit: ["Kişisel tarama limiti ver"], unlimit: ["Kişisel limiti kaldır"],
};

/** One member's scan rights and points. Everything here changes only this member. */
export function Credits({ user, close }: { user: Data; close: () => void }) {
  const { session, revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource<Data>(`/access/users/${user.public_id}/credits?page=${page}`, revision);
  return (
    <Sheet title="Haklar ve puanlar" close={close}>
      <T kind="h3">{user.display_name || user.verified_email || "İsimsiz hesap"}</T>
      <Resource state={state}>
        {(d) => (
          <>
            <Stats items={[
              ["Genel limit", n(d.rights.base)], ["Kişisel limit", d.rights.override === null ? "Yok" : n(d.rights.override)], ["Kullanılan standart", n(d.rights.used)], ["Kalan standart", n(d.rights.standardLeft)],
              ["Bonus tarama", n(d.rights.bonus)], ["Toplam kullanılabilir", d.rights.total === null ? "Sınırsız (Pro)" : n(d.rights.total)], ["Hot Point", n(d.hotPoints)], ["Limit yenilenmesi", "Yok, bir kez verilir"],
            ]} />
            {can(session, "CreditsManage") && !user.protected_owner && user.account_status !== "Deleted" ? <Change key={d.version} user={user} data={d} /> : null}
            <T kind="h3">Hareketler</T>
            {d.entries.length ? d.entries.map((e: Data, i: number) => (
              <Panel key={e.id + e.type + i} style={{ gap: 2 }}>
                <T kind="strong">{accounts[e.account]}: {(e.amount > 0 ? "+" : "") + n(e.amount)} · {kinds[e.type] || e.type}</T>
                {e.balance_after === null ? null : <T>Bakiye {n(e.balance_before)} → {n(e.balance_after)}</T>}
                {e.reason ? <T>{e.reason}</T> : null}
                <T kind="small">{moment(e.created_at)}{e.performed_by ? ` · ${e.performed_by}` : ""}</T>
              </Panel>
            )) : <T kind="muted">Henüz hareket yok.</T>}
            <Steps page={page} setPage={setPage} more={!!d.hasMore} />
          </>
        )}
      </Resource>
    </Sheet>
  );
}
function Change({ user, data: d }: { user: Data; data: Data }) {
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
  const summary = remove ? `Genel limit (${n(d.rights.base)}) yeniden geçerli olur.`
    : limit ? `Standart limit ${n(d.rights.limit)} yerine ${n(value)} olur.`
    : `${accounts[account!]} bakiyesi ${n(balance)} yerine ${n(balance + sign * value)} olur.`;
  const save = async () => {
    const base = `/access/users/${user.public_id}`;
    const saved = await act(() => account
      ? request(`${base}/credits`, { account, type: sign > 0 ? "AdminGrant" : "AdminDeduction", amount: sign * value, reason, key })
      : request(`${base}/scan-limit`, { limit: remove ? null : value, reason, version: d.version }, "PUT"), "İşlem kaydedildi.");
    setAsking(false);
    if (saved) (setAmount(""), setReason(""), setKey(Crypto.randomUUID()));
  };
  return (
    <Panel>
      <Select label="İşlem" options={opts(Object.entries(actions).filter(([k]) => k !== "unlimit" || d.rights.override !== null).map(([k, [text]]) => [k, text]))} value={action} onChange={reset(setAction)} />
      {remove ? null : <Field label={limit ? "Yeni limit" : "Miktar"} keyboardType="number-pad" value={amount} onChangeText={reset(setAmount)} hint={sign < 0 ? `En çok ${n(balance)}` : undefined} />}
      <Field label="Açıklama" multiline maxLength={1000} value={reason} onChangeText={reset(setReason)} />
      {asking ? <T kind="strong" accessibilityLiveRegion="assertive">{label}: {summary} Onaylıyor musun?</T> : null}
      <Button kind="primary" title={asking ? "Onayla" : "Devam"} loading={busy} disabled={!valid || !reason.trim()} onPress={() => (asking ? void save() : setAsking(true))} />
      {asking ? <Button title="Vazgeç" onPress={() => setAsking(false)} /> : null}
    </Panel>
  );
}
