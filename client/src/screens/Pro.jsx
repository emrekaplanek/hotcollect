import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useState } from "react";
import { Check, Crown, Sparkles } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
import { useSite } from "../site";
import { trackOnce } from "../analytics";
import "../community.css";
import "../membership.css";

const lira = (v) =>
  new Intl.NumberFormat(getCulture(), {
    style: "currency",
    currency: "TRY",
    minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2,
  }).format(v);
const day = (v) => new Date(v).toLocaleDateString(getCulture());
const sources = {
  iyzico: "Web aboneliği",
  apple: "App Store aboneliği",
  google: "Google Play aboneliği",
  admin: "Yönetici tarafından açıldı",
};

// How many lifetime AI scans a Standard member has left; nothing for Pro.
export function AiRights({ link = true }) {
  useHCTranslation(["common","pro"]);

  const { membership: m } = useApp();
  if (typeof m?.aiLeft !== "number") return null;
  return (
    <p className="ai-rights">
      <span>{_t("m_8c0ad354")}{" "}
        <strong>
          {m.aiLeft}/{m.aiLimit}
        </strong>
        {" "}{m.hotPoints > 0 && _t("m_57e4d7e9", {p0: m.hotPoints})}
      </span>
      {" "}{link && <a href="#pro">{_t("m_44097489")}</a>}
    </p>
  );
}

// Turns Hot Points into bonus scans. Nothing is shown until an administrator has set the rate.
export function ConvertPoints() {
  useHCTranslation(["common","pro"]);

  const { membership: m, act, busy } = useApp();
  const [scans, setScans] = useState(1);
  const [key, setKey] = useState(() => crypto.randomUUID());
  const rate = m?.pointsPerScan;
  const most = rate ? Math.min(100, Math.floor(m.hotPoints / rate)) : 0;
  if (!rate) return null;
  if (most < 1)
    return (
      <p className="muted">{_t("m_7de2bbc4", {p0: rate, p1: m.hotPoints, p2: " "})}</p>
    );
  return (
    <form
      className="community-form"
      onSubmit={async (e) => {
        e.preventDefault();
        // The key makes a repeated tap or a lost answer count once.
        if (
          await act(
            () => request("/hot-points/convert", { scans, key }),
            _t("m_375f2823", {p0: scans}),
          )
        ) {
          setKey(crypto.randomUUID());
          setScans(1);
        }
      }}
    >
      <label>{_t("m_0f847767")}{rate}{" "}{_t("m_bf39a744")}<input
          type="number"
          min={1}
          max={most}
          required
          value={scans}
          onChange={(e) => {
            setScans(Number(e.target.value));
            setKey(crypto.randomUUID());
          }}
        />
      </label>
      <button disabled={busy}>{_t("m_bed6f7af", {p0: scans * rate})}</button>
    </form>
  );
}

// Shown wherever a Standard member needs what only Pro offers.
export function ProOffer({ title, text }) {
  useHCTranslation(["common","pro"]);

  return (
    <section className="panel pro-offer" aria-label={_t("m_81aa7346")} role="status">
      <h3>{title}</h3>
      <p>{text}</p>
      <a className="button primary" href="#pro">
        <Crown size={18} aria-hidden="true" />{_t("m_44097489")}</a>
    </section>
  );
}
export const NotRead = () => (
  <ProOffer
    title={_t("m_833ba52e")}
    text={_t("m_9b33647c")}
  />
);

const standard = (limit) => [
  [_t("m_7cde97c0")],
  [_t("m_1efb70e6"), _t("m_8af5de2c")],
  [_t("m_006289cb")],
  [
    limit === null
      ? _t("m_898f8642")
      : _t("m_57b0df2e", {p0: limit}),
    _t("m_04b24dcc")],
];
const pro = [
  ["Sınırsız yapay zekâ taraması", "Yazısı okunamayan araçlar da aranır."],
  [
    "Telefonun ana ekranından hızlı tarama",
    "iPhone ve Android widget'ı: kartonetli ve kartonetsiz.",
  ],
  ["Reklamsız kullanım"],
  ["Standart plandaki her şey", "Sınırsız araç dahil."],
];
const Features = ({ items }) => (
  <ul>
    {items.map(([title, note]) => (
      <li key={title}>
        <Check size={18} aria-hidden="true" />
        <span>
          {title}
          {note && <small>{note}</small>}
        </span>
      </li>
    ))}
  </ul>
);

export default function Pro() {
  useHCTranslation(["common","pro"]);

  const { session, membership, revision } = useApp();
  const signedIn = session.authenticated;
  const pricing = useResource("/pricing", revision);
  const [buying, setBuying] = useState(false);
  const { scanLimit } = useSite();
  const isPro = membership?.plan === "Pro";
  const returned = new URLSearchParams(location.hash.split("?")[1]).get(
    "odeme",
  );
  const upgraded = returned === "tamam" && isPro;
  useEffect(() => {
    if (upgraded) trackOnce("premium_subscription_started");
  }, [upgraded]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{_t("m_2fefe73a")}</h1>
          <p>{_t("m_b31566dd")}</p>
        </div>
      </div>
      {returned === "tamam" && isPro && (
        <p className="panel" role="status">
          <strong>{_t("m_006eb9be")}</strong>
        </p>
      )}
      {returned === "bekliyor" && !isPro && (
        <p className="warning" role="status">{_t("m_759fb1ea")}</p>
      )}
      {isPro && <MyPro membership={membership} />}
      <Resource state={pricing}>
        {(p) => (
          <div className="plans">
            <section className="panel plan" aria-labelledby="plan-standard">
              <header>
                <h2 id="plan-standard">{_t("m_f0169238")}</h2>
                {signedIn && membership && !isPro && (
                  <span className="plan-badge">{_t("m_efcf55b1")}</span>
                )}
              </header>
              <div className="plan-price">
                <strong>{_t("m_b89146f7")}</strong>
              </div>
              <Features items={standard(membership?.scans?.limit ?? scanLimit)} />
              {!isPro && <AiRights link={false} />}
              {!isPro && <ConvertPoints />}
            </section>
            <section className="panel plan pro" aria-labelledby="plan-pro">
              <header>
                <h2 id="plan-pro">Pro</h2>
                {isPro ? (
                  <span className="plan-badge pro">{_t("m_efcf55b1")}</span>
                ) : (
                  p.percent > 0 && (
                    <span className="plan-badge pro">{_t("m_a404202c", {p0: p.percent})}</span>
                  )
                )}
              </header>
              <div className="plan-price">
                <strong>{lira(p.amount)}</strong>{" "}{_t("m_a2d483fc")}{p.percent > 0 && (
                  <p>
                    {p.showOldPrice ? (
                      <>
                        <span className="sr-only">{_t("m_19db3e14")}</span>
                        <del>{lira(p.listAmount)}</del>
                      </>
                    ) : (
                      <span>{_t("m_cb59eecd")}{" "}{lira(p.listAmount)}.
                      </span>
                    )}
                  </p>
                )}
              </div>
              <Features items={pro} />
              {!isPro &&
                (!signedIn ? (
                  <a className="button primary" href="/auth/google">{_t("m_c5fa91a0")}</a>
                ) : membership?.stores?.web ? (
                  <button className="primary" onClick={() => setBuying(true)}>
                    <Crown size={18} aria-hidden="true" />{_t("m_44097489")}</button>
                ) : (
                  <>
                    <button className="primary" disabled>
                      <Crown size={18} aria-hidden="true" />{_t("m_44097489")}</button>
                    <p role="status">{_t("m_e7d9c160")}</p>
                  </>
                ))}
            </section>
          </div>
        )}
      </Resource>
      {session.aiTrial && (
        <p className="muted">
          <Sparkles size={16} aria-hidden="true" />{_t("m_87245508")}</p>
      )}
      <p className="muted plan-terms">{_t("m_14aed4e3")}{" "}
        {pricing.data?.termsUrl && (
          <a href={pricing.data.termsUrl} target="_blank" rel="noreferrer">{_t("m_6dae199c")}</a>
        )}{" "}
        {pricing.data?.privacyUrl && (
          <a href={pricing.data.privacyUrl} target="_blank" rel="noreferrer">{_t("m_5d75f917")}</a>
        )}
      </p>
      {buying && (
        <Checkout pricing={pricing.data} close={() => setBuying(false)} />
      )}
    </>
  );
}

function MyPro({ membership: m }) {
  useHCTranslation(["common","pro"]);

  const { act, busy } = useApp();
  const s = m.subscription;
  const renew = (autoRenew) =>
    act(
      () => request("/membership/renewal", { autoRenew }, "PUT"),
      autoRenew ? _t("m_6c4064f3") : _t("m_cdbf4142"),
    );
  return (
    <section className="panel" aria-labelledby="my-pro">
      <h2 id="my-pro">{_t("m_4baa7a4f")}</h2>
      <p>
        {s ? sources[s.source] : _t("m_16759c36")}
        {s?.paid_until && ` · ${day(s.paid_until)} tarihine kadar`}
        {" "}{s?.test && _t("m_3531d311")}
      </p>
      {s?.source === "iyzico" &&
        (s.auto_renew ? (
          <>
            <p>{_t("m_efd11bdb")}</p>
            <button disabled={busy} onClick={() => renew(false)}>{_t("m_1dcef3c8")}</button>
          </>
        ) : (
          <>
            <p>{_t("m_28dcfbbb")}</p>
            <button
              className="primary"
              disabled={busy}
              onClick={() => renew(true)}
            >{_t("m_dd9686cd")}</button>
          </>
        ))}
      {(s?.source === "apple" || s?.source === "google") && (
        <p>{_t("m_d90bda5e")}{" "}
          {s.source === "apple" ? _t("m_56b8f375") : _t("m_9d56abbc")}{" "}{_t("m_e819a367")}</p>
      )}
    </section>
  );
}

function Checkout({ pricing, close }) {
  useHCTranslation(["common","pro"]);

  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  return (
    <Modal title={_t("m_44097489")} close={close}>
      <form
        className="community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = Object.fromEntries(new FormData(e.currentTarget));
          setSending(true);
          setError("");
          try {
            const { url } = await request("/membership/checkout", {
              ...f,
              acceptTerms: f.acceptTerms === "on",
            });
            location.assign(url);
          } catch (err) {
            setError(err.message);
            setSending(false);
          }
        }}
      >
        <p>{_t("m_6665d113")}{" "}{lira(pricing.amount)}{_t("m_2992040a")}</p>
        {[
          ["name", _t("m_46d54a78"), "given-name", 60],
          ["surname", "Soyad", "family-name", 60],
          ["phone", _t("m_ac630f83"), "tel", 20, "tel"],
          ["identityNumber", _t("m_a871a103"), "off", 11, "numeric"],
          ["address", _t("m_ec56c77a"), "street-address", 300],
          ["city", _t("m_8a5a4437"), "address-level1", 60],
          ["zipCode", _t("m_02a444f8"), "postal-code", 5, "numeric"],
        ].map(([name, label, auto, max, mode]) => (
          <label key={name}>
            {_ui(label)}
            <input
              name={name}
              autoComplete={auto}
              maxLength={max}
              inputMode={mode}
              required={name !== "zipCode"}
            />
          </label>
        ))}
        <label className="community-check">
          <input type="checkbox" name="acceptTerms" required />
          <span>
            <a href={pricing.termsUrl} target="_blank" rel="noreferrer">{_t("m_d13a20b1")}</a>{" "}{_t("m_3dbccfb6")}</span>
        </label>
        <p className="muted">{_t("m_6eeb8508")}</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={sending}>
          {sending ? _t("m_4fd5b266") : _t("m_12968553")}
        </button>
      </form>
    </Modal>
  );
}
