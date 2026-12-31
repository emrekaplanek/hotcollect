import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";

const n = (v) => Number(v || 0).toLocaleString(getCulture());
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
  useHCTranslation(["common","credits"]);

  const { session, revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource(
    `/access/users/${user.public_id}/credits?page=${page}`,
    revision,
  );
  const may = session.owner || session.permissions?.includes("CreditsManage");
  return (
    <Modal title={_t("m_c5c58128")} close={close} wide>
      <h3>{user.display_name || user.verified_email || _t("m_0d649e75")}</h3>
      <Resource state={state}>
        {(d) => (
          <div className="stack">
            <dl className="member-stats">
              {[
                [_t("m_1c13c07f"), n(d.rights.base)],
                [
                  _t("m_3f4e74ec"),
                  d.rights.override === null ? "Yok" : n(d.rights.override),
                ],
                [_t("m_0b3183cd"), n(d.rights.used)],
                [_t("m_76a5dbe1"), n(d.rights.standardLeft)],
                [_t("m_caf652a8"), n(d.rights.bonus)],
                [
                  _t("m_b36bae51"),
                  d.rights.total === null
                    ? _t("m_87e1b102")
                    : n(d.rights.total),
                ],
                [_t("m_45bb9cd2"), n(d.hotPoints)],
                [_t("m_c173a400"), _t("m_181d770e")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt>{_ui(label)}</dt>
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
              <h3>{_t("m_b61059b0")}</h3>
              {d.entries.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{_t("m_b85fd9c5")}</th>
                        <th>{_t("m_1c280cbe")}</th>
                        <th>{_t("m_2727fa6a")}</th>
                        <th>{_t("m_080b7bf7")}</th>
                        <th>{_t("m_1a41fd86")}</th>
                        <th>{_t("m_3ed27d84")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.entries.map((e, i) => (
                        <tr key={e.id + e.type + i}>
                          <th scope="row">
                            {new Date(e.created_at).toLocaleString(getCulture())}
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
                <p>{_t("m_c079c33d")}</p>
              )}
              {(page > 1 || d.hasMore) && (
                <div className="actions">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage(page - 1)}
                  >{_t("m_2037d289")}</button>
                  <button
                    disabled={!d.hasMore}
                    onClick={() => setPage(page + 1)}
                  >{_t("m_c2bc7132")}</button>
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
  useHCTranslation(["common","credits"]);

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
    ? _t("m_45c7e1af", {p0: n(data.rights.base)})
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
          _t("m_4bae4a0e"),
        );
        setAsking(false);
        if (ok) {
          setAmount("");
          setReason("");
          setKey(newKey());
        }
      }}
    >
      <label>{_t("m_2727fa6a")}<select value={action} onChange={reset(setAction)}>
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
          {limit ? _t("m_33d3cb9d") : "Miktar"}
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
      <label>{_t("m_3ed27d84")}<textarea
          required
          maxLength={1000}
          value={reason}
          onChange={reset(setReason)}
        />
      </label>
      {asking && (
        <p className="warning" role="alert">{_t("m_d6baf5fb", {p0: label, p1: summary})}</p>
      )}
      <div className="actions">
        <button className="primary" disabled={busy || !reason.trim()}>
          {asking ? _t("m_317646a5") : _t("m_a6d41ede")}
        </button>
        {asking && (
          <button type="button" onClick={() => setAsking(false)}>{_t("m_5ad62e9f")}</button>
        )}
      </div>
    </form>
  );
}
