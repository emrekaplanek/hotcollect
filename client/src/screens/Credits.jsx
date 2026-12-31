import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";

const n = (v) => Number(v || 0).toLocaleString("tr-TR");
const kinds = {
  AdminGrant: "Yönetici ekledi",
  AdminDeduction: "Yönetici düştü",
  AdminAdjustment: "Yönetici düzeltti",
  ScanConsumption: "Tarama",
  ScanRefund: "Tarama iadesi",
  HotPointConversion: "Hot Point dönüşümü",
  RewardedAdReward: "Reklam ödülü",
  PromotionReward: "Kampanya",
  PhotoReward: "Fotoğraf katkısı",
  Expiration: "Süresi doldu",
};
const accounts = {
  scan: "Bonus tarama",
  point: "Hot Point",
  standard: "Standart hak",
};
const actions = {
  "scan+": ["Bonus tarama hakkı ekle", "scan", 1],
  "scan-": ["Bonus tarama hakkını geri al", "scan", -1],
  "point+": ["Hot Point ekle", "point", 1],
  "point-": ["Hot Point düş", "point", -1],
  limit: ["Kişisel tarama limiti ver"],
  unlimit: ["Kişisel limiti kaldır"],
};
export const newKey = () => crypto.randomUUID();

// One member's scan rights and points. Everything here changes only this member.
export default function Credits({ user, close }) {
  const { session, revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource(
    `/access/users/${user.public_id}/credits?page=${page}`,
    revision,
  );
  const may = session.owner || session.permissions?.includes("CreditsManage");
  return (
    <Modal title="Haklar ve puanlar" close={close} wide>
      <h3>{user.display_name || user.verified_email || "İsimsiz hesap"}</h3>
      <Resource state={state}>
        {(d) => (
          <div className="stack">
            <dl className="member-stats">
              {[
                ["Genel limit", n(d.rights.base)],
                [
                  "Kişisel limit",
                  d.rights.override === null ? "Yok" : n(d.rights.override),
                ],
                ["Kullanılan standart", n(d.rights.used)],
                ["Kalan standart", n(d.rights.standardLeft)],
                ["Bonus tarama", n(d.rights.bonus)],
                [
                  "Toplam kullanılabilir",
                  d.rights.total === null
                    ? "Sınırsız (Pro)"
                    : n(d.rights.total),
                ],
                ["Hot Point", n(d.hotPoints)],
                ["Limit yenilenmesi", "Yok, bir kez verilir"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {may &&
              !user.protected_owner &&
              user.account_status !== "Deleted" && (
                <Change key={d.version} user={user} data={d} />
              )}
            <section>
              <h3>Hareketler</h3>
              {d.entries.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Tarih</th>
                        <th>Hesap</th>
                        <th>İşlem</th>
                        <th>Miktar</th>
                        <th>Bakiye</th>
                        <th>Açıklama</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.entries.map((e, i) => (
                        <tr key={e.id + e.type + i}>
                          <th scope="row">
                            {new Date(e.created_at).toLocaleString("tr-TR")}
                          </th>
                          <td>{accounts[e.account]}</td>
                          <td>{kinds[e.type] || e.type}</td>
                          <td>{(e.amount > 0 ? "+" : "") + n(e.amount)}</td>
                          <td>
                            {e.balance_after === null
                              ? "–"
                              : `${n(e.balance_before)} → ${n(e.balance_after)}`}
                          </td>
                          <td className="wrap">
                            {e.reason}
                            {e.performed_by && ` · ${e.performed_by}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>Henüz hareket yok.</p>
              )}
              {(page > 1 || d.hasMore) && (
                <div className="actions">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >
                    Önceki
                  </button>
                  <button
                    disabled={!d.hasMore}
                    onClick={() => setPage(page + 1)}
                  >
                    Sonraki
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </Resource>
    </Modal>
  );
}

function Change({ user, data }) {
  const { act, busy } = useApp();
  const [action, setAction] = useState("scan+");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  // The same key goes with every retry of this one change, so a repeated request counts once.
  const [key, setKey] = useState(newKey);
  const [label, account, sign] = actions[action];
  const limit = action === "limit",
    remove = action === "unlimit";
  const balance = account === "scan" ? data.rights.bonus : data.hotPoints;
  const value = Number(amount);
  const after = account ? Number(balance) + sign * value : null;
  const reset = (fn) => (e) => {
    fn(e.target.value);
    setAsking(false);
    setKey(newKey());
  };
  const summary = remove
    ? `Genel limit (${n(data.rights.base)}) yeniden geçerli olur.`
    : limit
      ? `Standart limit ${n(data.rights.limit)} yerine ${n(value)} olur.`
      : `${accounts[account]} bakiyesi ${n(balance)} yerine ${n(after)} olur.`;
  return (
    <form
      className="community-form credit-change"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!asking) return setAsking(true);
        const base = `/access/users/${user.public_id}`;
        const ok = await act(
          () =>
            account
              ? request(base + "/credits", {
                  account,
                  type: sign > 0 ? "AdminGrant" : "AdminDeduction",
                  amount: sign * value,
                  reason,
                  key,
                })
              : request(
                  base + "/scan-limit",
                  {
                    limit: remove ? null : value,
                    reason,
                    version: data.version,
                  },
                  "PUT",
                ),
          "İşlem kaydedildi.",
        );
        setAsking(false);
        if (ok) {
          setAmount("");
          setReason("");
          setKey(newKey());
        }
      }}
    >
      <label>
        İşlem
        <select value={action} onChange={reset(setAction)}>
          {Object.entries(actions).map(([k, [text]]) => (
            <option
              key={k}
              value={k}
              disabled={k === "unlimit" && data.rights.override === null}
            >
              {text}
            </option>
          ))}
        </select>
      </label>
      {!remove && (
        <label>
          {limit ? "Yeni limit" : "Miktar"}
          <input
            type="number"
            required
            min={limit ? 0 : 1}
            max={
              limit ? 100000 : sign < 0 ? Math.max(0, Number(balance)) : 1000000
            }
            value={amount}
            onChange={reset(setAmount)}
          />
        </label>
      )}
      <label>
        Açıklama
        <textarea
          required
          maxLength={1000}
          value={reason}
          onChange={reset(setReason)}
        />
      </label>
      {asking && (
        <p className="warning" role="alert">
          {label}: {summary} Onaylıyor musun?
        </p>
      )}
      <div className="actions">
        <button className="primary" disabled={busy || !reason.trim()}>
          {asking ? "Onayla" : "Devam"}
        </button>
        {asking && (
          <button type="button" onClick={() => setAsking(false)}>
            Vazgeç
          </button>
        )}
      </div>
    </form>
  );
}
