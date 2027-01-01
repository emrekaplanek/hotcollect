import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useRef, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal, Pager } from "../components";
import { request } from "../lib";
import AdminBack from "./AdminBack";
import "../catalogChanges.css";

const clients = { web: "Web", ios: "iOS", android: "Android" };
const when = (value) =>
  new Date(value).toLocaleString(getCulture(), {
    dateStyle: "medium",
    timeStyle: "short",
  });

// Help page: sends the text to the admin panel, never to a third party.
export function ReportProblem() {
  useHCTranslation(["common","problems"]);

  const { session, act, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const ready = message.trim().length >= 10;
  if (!session?.authenticated) return null;
  return (
    <>
      <button onClick={() => setOpen(true)}>{_t("m_1d168586")}</button>
      {open && (
        <Modal title={_t("m_1d168586")} close={() => setOpen(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                ready &&
                (await act(
                  () => request("/problem-reports", { message, client: "web" }),
                  _t("m_11dc4469"),
                ))
              ) {
                setMessage("");
                setOpen(false);
              }
            }}
          >
            <label>{_t("m_e7710959")}<textarea
                rows={6}
                minLength={10}
                maxLength={2000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <small>{_t("m_94e0f371")}</small>
            <div className="modal-actions">
              <button type="button" onClick={() => setOpen(false)}>{_t("m_5ad62e9f")}</button>
              <button className="primary" disabled={busy || !ready}>{_t("m_5228efad")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

/** A person, not a post: it reaches the same admin list, so it needs no store of its own. */
export function ReportPerson({ username }) {
  useHCTranslation(["common","problems"]);

  const { session, act, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  if (!session?.authenticated) return null;
  return (
    <>
      <button onClick={() => setOpen(true)}>{_t("profile.report")}</button>
      {open && (
        <Modal title={_t("profile.report")} close={() => setOpen(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const message = `Kullanıcı şikâyeti: @${username}\n${reason.trim()}`;
              if (
                await act(
                  () => request("/problem-reports", { message, client: "web" }),
                  _t("profile.reported"),
                )
              ) {
                setReason("");
                setOpen(false);
              }
            }}
          >
            <small>{_t("profile.reportHelp")}</small>
            <label>{_t("m_0bfd00e9")}<textarea
                rows={4}
                maxLength={1000}
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button type="button" onClick={() => setOpen(false)}>{_t("m_5ad62e9f")}</button>
              <button className="primary" disabled={busy || !reason.trim()}>{_t("m_5228efad")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export default function AdminProblems() {
  useHCTranslation(["common","problems"]);

  const { session, revision, act, busy } = useApp();
  const allowed =
    session.admin &&
    (session.owner || session.permissions?.includes("ModerationReview"));
  const [status, setStatus] = useState("Open");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState(null);
  const [resolution, setResolution] = useState("");
  const top = useRef(null);
  const state = useResource(
    allowed
      ? `/admin/problem-reports?status=${status}&page=${page}`
      : "/session",
    revision,
  );
  if (!allowed) return <p role="alert">{_t("m_46b85ff9")}</p>;
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1 ref={top}>{_t("m_9bc6f45e")}</h1>
      </div>
      <label className="status-filter">{_t("m_27c7e486")}<select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="Open">{_t("m_4d534b42")}</option>
          <option value="Resolved">{_t("m_28cd264d")}</option>
        </select>
      </label>
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <>
              <div className="change-grid">
                {d.items.map((r) => (
                  <article className="panel change-card" key={r.id}>
                    <small>
                      {r.reporter_name || _t("m_e2fd264f")} ·{" "}
                      {[clients[r.client], r.app_version]
                        .filter(Boolean)
                        .join(" ")}{" "}
                      · {when(r.created_at)}
                    </small>
                    <p className="problem-text">{r.message}</p>
                    {r.status === "Resolved" ? (
                      <small>
                        {r.reviewer_name || _t("m_36211850")} · {when(r.reviewed_at)}
                        {" "}{r.resolution ? _t("m_cc7ce1c5", {p0: r.resolution}) : ""}
                      </small>
                    ) : (
                      <div className="change-actions">
                        <button
                          className="primary"
                          disabled={busy}
                          onClick={() => {
                            setChosen(r);
                            setResolution("");
                          }}
                        >{_t("m_a6d3b909")}</button>
                      </div>
                    )}
                  </article>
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
            <p className="soft-empty">
              {status === "Open"
                ? _t("m_27e60553")
                : _t("m_5d5fe208")}
            </p>
          )
        }
      </Resource>
      {chosen && (
        <Modal title={_t("m_28d46e42")} close={() => setChosen(null)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      "/admin/problem-reports/" + chosen.id,
                      { resolution },
                      "PUT",
                    ),
                  _t("m_390dde05"),
                )
              )
                setChosen(null);
            }}
          >
            <p className="problem-text">{chosen.message}</p>
            <label>{_t("m_1eec998b")}<textarea
                rows={3}
                maxLength={1000}
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button type="button" onClick={() => setChosen(null)}>{_t("m_5ad62e9f")}</button>
              <button className="primary" disabled={busy}>{_t("m_a6d3b909")}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
