import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import { useApp, useResource, Resource } from "../App";
import AdminBack from "./AdminBack";
import SettingsForm from "./SettingsForm";
import { AD_PLACES } from "../AdSlot";
import "../community.css";

const n = (v) => Number(v || 0).toLocaleString(getCulture());
const tl = (v) =>
  new Intl.NumberFormat(getCulture(), { style: "currency", currency: "TRY" }).format(
    v || 0,
  );
const platforms = { web: "Web", ios: "iPhone", android: "Android" };
export function MemberSummary() {
  useHCTranslation(["common","adminplans"]);

  const { revision } = useApp();
  const state = useResource("/access/summary", revision);
  return (
    <Resource state={state}>
      {(d) => (
        <dl className="panel member-stats" aria-label={_t("m_d40370bd")}>
          {[
            [_t("m_f1da7d58"), d.members],
            ["Pro", d.pro],
            [_t("m_f0169238"), d.standard],
            [_t("m_a196b84f"), d.used_up],
            [_t("m_7a930158"), d.ai_scans],
            [_t("m_58954b1a"), d.active_7],
            [_t("m_a4b7314a"), d.active_30],
            [_t("m_ab668687"), d.joined_30],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{_ui(label)}</dt>
              <dd>{n(value)}</dd>
            </div>
          ))}
        </dl>
      )}
    </Resource>
  );
}

export default function AdminPlans() {
  useHCTranslation(["common","adminplans"]);

  const { revision } = useApp();
  const pricing = useResource("/admin/pricing", revision);
  const payments = useResource("/admin/payments", revision);
  const sources = {
    iyzico: _t("m_a492082b"),
    apple: _t("m_56b8f375"),
    google: _t("m_9d56abbc"),
    admin: _t("m_cdd1c61b"),
  };
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1>{_t("m_52705067")}</h1>
      </div>
      <div className="stack">
        <section className="panel">
          <h2>{_t("m_95c4affd")}</h2>
          <Resource state={payments}>
            {({ subscriptions }) =>
              subscriptions.length ? (
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{_t("m_03a522f6")}</th>
                        <th>{_t("m_8b423ee8")}</th>
                        <th>{_t("m_307329f9")}</th>
                        <th>{_t("m_73e46126")}</th>
                        <th>{_t("m_0a3f2215")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {subscriptions.map((s) => (
                        <tr key={s.source}>
                          <th scope="row">{sources[s.source]}</th>
                          <td>{n(s.active)}</td>
                          <td>{n(s.renewing)}</td>
                          <td>{n(s.ending_30)}</td>
                          <td>{tl(s.yearly)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>{_t("m_5aad5e11")}</p>
              )
            }
          </Resource>
        </section>
        <section className="panel">
          <h2>{_t("m_e663f33e")}</h2>
          <Resource state={pricing}>
            {(d) => (
              <SettingsForm key={d.version} path="/admin/pricing" stored={d}>
                {({ field, toggle }) => (
                  <>
                    <div className="settings-fields">
                      {field("amount", _t("m_4a83357b"), {
                        type: "number",
                        min: 1,
                        step: "0.01",
                        required: true,
                      })}
                      {field("listAmount", _t("m_2283e256"), {
                        type: "number",
                        min: 1,
                        step: "0.01",
                        required: true,
                        note: _t("m_e8edaaf7"),
                      })}
                      {field("termsUrl", _t("m_2ebc6be4"), {
                        type: "url",
                        placeholder: "https://",
                      })}
                      {field("privacyUrl", _t("m_a95c8b3d"), {
                        type: "url",
                        placeholder: "https://",
                      })}
                    </div>
                    {toggle("showOldPrice", _t("m_3727263c"))}
                    <small>{_t("m_63fb9361")}</small>
                  </>
                )}
              </SettingsForm>
            )}
          </Resource>
        </section>
        <section className="panel">
          <h2>{_t("m_efc7517c")}</h2>
          <p>{_t("m_1e7ad502")}</p>
          <Resource state={payments}>
            {({ settings: d }) => (
              <SettingsForm key={d.version} path="/admin/payments" stored={d}>
                {({ field, toggle }) => {
                  const secret = (name, label) =>
                    field(name, label, {
                      type: "password",
                      autoComplete: "new-password",
                      placeholder: d.saved[name.split(".")[1]]
                        ? _t("m_b6f1e900")
                        : _t("m_1381c014"),
                    });
                  return (
                    <>
                      <fieldset>
                        <legend>{_t("m_d49b1c35")}</legend>
                        {toggle("iyzico.enabled", _t("m_a62f49c6"))}
                        {toggle(
                          "iyzico.sandbox",
                          _t("m_97e77315"),
                        )}
                        <div className="settings-fields">
                          {secret("iyzico.apiKey", _t("m_94bda94d"))}
                          {secret("iyzico.secretKey", _t("m_7e7c6d1b"))}
                          {field("iyzico.planCode", _t("m_67d77133"), {
                            note: _t("m_f5413933"),
                          })}
                        </div>
                        <small>{_t("m_beddc38f", {p0: location.origin})}</small>
                      </fieldset>
                      <fieldset>
                        <legend>{_t("m_59e4da1f")}</legend>
                        {toggle("apple.enabled", _t("m_e098c452"))}
                        <div className="settings-fields">
                          {field("apple.bundleId", _t("m_723f5366"))}
                          {field("apple.productId", _t("m_029c8892"))}
                        </div>
                        <small>{_t("m_2b032c84", {p0: " ", p1: location.origin})}</small>
                      </fieldset>
                      <fieldset>
                        <legend>{_t("m_b6eb411e")}</legend>
                        {toggle("google.enabled", _t("m_aa506a1d"))}
                        <div className="settings-fields">
                          {field("google.packageName", _t("m_f1bd4906"))}
                          {field("google.productId", _t("m_029c8892"))}
                          {secret(
                            "google.serviceAccount",
                            _t("m_631782d1"),
                          )}
                        </div>
                        <small>{_t("m_7d6e5257", {p0: location.origin})}</small>
                      </fieldset>
                    </>
                  );
                }}
              </SettingsForm>
            )}
          </Resource>
        </section>
      </div>
    </>
  );
}

export function AdStats({ days, places }) {
  useHCTranslation(["common","adminplans"]);

  const shown = days.reduce((sum, d) => sum + d.impressions, 0);
  const clicks = days.reduce((sum, d) => sum + d.clicks, 0);
  const top = Math.max(1, ...days.map((d) => d.impressions));
  const date = (v) =>
    new Date(v).toLocaleDateString(getCulture(), { day: "numeric", month: "short" });
  const rate = (c, i) =>
    i
      ? "%" +
        ((c / i) * 100).toLocaleString(getCulture(), { maximumFractionDigits: 2 })
      : "–";
  return (
    <section className="panel" aria-labelledby="ad-stats">
      <h2 id="ad-stats">{_t("m_dad97279")}</h2>
      <dl className="member-stats">
        <div>
          <dt>{_t("m_d2251636")}</dt>
          <dd>{n(shown)}</dd>
        </div>
        <div>
          <dt>{_t("m_3d231b12")}</dt>
          <dd>{n(clicks)}</dd>
        </div>
        <div>
          <dt>{_t("m_ce667f33")}</dt>
          <dd>{rate(clicks, shown)}</dd>
        </div>
      </dl>
      {shown === 0 ? (
        <p>{_t("m_32cf72f2")}</p>
      ) : (
        <>
          <h3>{_t("m_ba7c9eac")}</h3>
          <small>{_t("m_dec7980c")}{" "}{n(top)}</small>
          <div className="day-bars" aria-hidden="true">
            {days.map((d) => (
              <span
                key={d.day}
                style={{ height: (d.impressions / top) * 100 + "%" }}
                title={_t("m_071abc74", {p0: date(d.day), p1: n(d.impressions), p2: n(d.clicks)})}
              />
            ))}
          </div>
          <div className="actions" style={{ justifyContent: "space-between" }}>
            <small>{date(days[0].day)}</small>
            <small>{date(days.at(-1).day)}</small>
          </div>
          <details>
            <summary>{_t("m_9b727f1f")}</summary>
            <Table
              head={[_t("m_9d93d040"), _t("m_d2251636"), _t("m_3d231b12")]}
              rows={days
                .filter((d) => d.impressions || d.clicks)
                .map((d) => [date(d.day), n(d.impressions), n(d.clicks)])}
            />
          </details>
          <h3>{_t("m_8e009fa3")}</h3>
          <Table
            head={["Yer", _t("m_d2251636"), _t("m_3d231b12"), "Oran"]}
            rows={places.map((p) => [
              `${platforms[p.platform]} · ${AD_PLACES[p.placement]?.name || p.placement}`,
              n(p.impressions),
              n(p.clicks),
              rate(p.clicks, p.impressions),
            ])}
          />
        </>
      )}
      <small>{_t("m_4487caa5")}{" "}
        <a href="https://admob.google.com" target="_blank" rel="noreferrer">{_t("m_4beb5346")}</a>{" "}{_t("m_4849cec4")}{" "}
        <a
          href="https://www.google.com/adsense"
          target="_blank"
          rel="noreferrer"
        >{_t("m_f3b99aee")}</a>{" "}{_t("m_4c611ee6")}</small>
    </section>
  );
}
function Table({ head, rows }) {
  useHCTranslation(["common","adminplans"]);

  return (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([first, ...rest]) => (
            <tr key={first}>
              <th scope="row">{first}</th>
              {rest.map((cell, i) => (
                <td key={i}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
