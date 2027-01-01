import { getCulture } from '../locale.js';
import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useRef, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Empty, Modal, Pager } from "../components";
import { imageUrl } from "../lib";
import AdminBack from "./AdminBack";
import AiFeatures from "./AiFeatures";
import "../catalogChanges.css";

const day = (value) =>
  new Date(value).toLocaleDateString(getCulture(), { dateStyle: "medium" });
const when = (value) =>
  new Date(value).toLocaleString(getCulture(), {
    dateStyle: "medium",
    timeStyle: "short",
  });
const kind = (s) => (s.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz");
const member = (s) =>
  [s.member_name || _t("m_e2fd264f"), s.username && "@" + s.username]
    .filter(Boolean)
    .join(" · ");
const expiry = (s) =>
  s.expires_at
    ? `${day(s.expires_at)} tarihinde silinir`
    : _t("m_16a4dced");

// The member's own scans, or with `admin` everyone's. Members cannot delete: administrators review scans for misuse.
export default function Scans({ admin = false }) {
  useHCTranslation(["common","scans"]);

  const { session, revision } = useApp();
  const allowed =
    !admin ||
    (session.admin &&
      (session.owner || session.permissions?.includes("ScansRead")));
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [chosen, setChosen] = useState(null);
  const top = useRef(null);
  const state = useResource(
    !allowed
      ? "/session"
      : admin
        ? `/admin/scans?page=${page}&q=${encodeURIComponent(term)}`
        : `/recognitions?page=${page}`,
    revision,
  );
  if (!allowed) return <p role="alert">{_t("m_46b85ff9")}</p>;
  return (
    <>
      {admin && <AdminBack />}
      <div className="page-heading">
        <div>
          <h1 ref={top}>{admin ? _t("m_935d8705") : _t("m_d7c3851e")}</h1>
          <p>
            {admin
              ? _t("m_47f944b5")
              : _t("m_cc31d434")}
          </p>
          <p className="muted">{_t("m_934d1619")}</p>
        </div>
      </div>
      {admin && (
        <form
          className="actions"
          onSubmit={(e) => {
            e.preventDefault();
            setTerm(q.trim());
            setPage(1);
          }}
        >
          <input
            aria-label={_t("m_fcc434af")}
            placeholder={_t("m_265d82f5")}
            maxLength={100}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button>{_t("m_9efb58a1")}</button>
        </form>
      )}
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <>
              <div className="stack">
                {d.items.map((s) => (
                  <button
                    className="request-card"
                    key={s.id}
                    onClick={() => setChosen(s)}
                  >
                    <div>
                      <strong>{s.model_name || _t("m_ee7d4d75")}</strong>
                      {admin && <p>{member(s)}</p>}
                      <small>
                        {when(s.created_at)} · {kind(s)} · {s.photo_count}{" "}{_t("m_0f191e91")}</small>
                      <small>{expiry(s)}</small>
                    </div>
                  </button>
                ))}
              </div>
              <Pager
                page={d.page}
                total={Number(d.total)}
                size={d.pageSize}
                setPage={setPage}
                anchor={top}
              />
            </>
          ) : (
            <Empty
              title={
                term ? _t("m_cb9efc7b") : _t("m_050adac7")
              }
              text={
                admin
                  ? _t("m_23a5a832")
                  : _t("m_75a4fa24")
              }
              action={
                !admin && (
                  <a className="button primary" href="#scan">{_t("m_9f0fbc9c")}</a>
                )
              }
            />
          )
        }
      </Resource>
      {chosen && (
        <ScanDetail scan={chosen} admin={admin} close={() => setChosen(null)} />
      )}
    </>
  );
}

function ScanDetail({ scan, admin, close }) {
  useHCTranslation(["common","scans"]);

  const { open } = useApp();
  // No revision here: a background refresh must not record a second view.
  const state = useResource(
    (admin ? "/admin/scans/" : "/recognitions/") + scan.id,
  );
  return (
    <Modal title={_t("m_7d96ac6d")} close={close} wide>
      {admin && <p>{member(scan)}</p>}
      <small>
        {when(scan.created_at)} · {kind(scan)} · {expiry(scan)}
      </small>
      <Resource state={state}>
        {(s) => (
          <>
            <div className="comparison">
              {s.photos?.map((p, i) => (
                <img
                  key={i}
                  src={imageUrl(p)}
                  alt={_t("m_ddc32e28", {p0: i + 1})}
                />
              ))}
            </div>
            <h3>{_t("m_f2b48889")}{" "}{s.result?.ai?.isMock && _t("m_bff03685")}
            </h3>
            <AiFeatures features={s.result?.ai?.features} />
            <h3>{_t("m_40a5fd74")}</h3>
            {!s.result?.matches?.length && <p>{_t("m_ee1cdea0")}</p>}
            <div className="stack">
              {s.result?.matches?.map((m) => (
                <button
                  key={m.variantId}
                  onClick={() => {
                    close();
                    open({ variant_id: m.variantId });
                  }}
                >
                  {m.catalog?.title} · {m.catalog?.release_year ?? _t("m_f621e557")}
                </button>
              ))}
            </div>
          </>
        )}
      </Resource>
    </Modal>
  );
}
