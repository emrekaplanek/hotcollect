import { getCulture } from '../locale.js';
import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { Modal, Pager } from "../components";
import { request } from "../lib";
import { fieldLabel, shownValue } from "../catalogFields";
import "../catalogChanges.css";

const when = (value) =>
  new Date(value).toLocaleString(getCulture(), {
    dateStyle: "medium",
    timeStyle: "short",
  });

// Admin queue of user-suggested catalog fixes: approve applies them, reject needs a reason.
export default function AdminCatalogChanges() {
  useHCTranslation(["common","admincatalogchanges"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [rejecting, setRejecting] = useState(null);
  const top = useRef(null);
  const state = useResource("/admin/catalog-changes?page=" + page, revision);
  const review = (id, decision, reason) =>
    act(
      () =>
        request(
          `/admin/catalog-changes/${id}/review`,
          { decision, reason: reason || null },
          "PUT",
        ),
      decision === "Approved"
        ? _t("m_8709a295")
        : _t("m_a30eb898"),
    );
  return (
    <section>
      <h2 ref={top}>{_t("m_091f4a35")}</h2>
      {rejecting && (
        <RejectChange
          busy={busy}
          close={() => setRejecting(null)}
          submit={async (reason) => {
            if (await review(rejecting.id, _t("m_f050c067"), reason))
              setRejecting(null);
          }}
        />
      )}
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <>
              <div className="change-grid">
                {d.items.map((r) => (
                  <article className="panel change-card" key={r.id}>
                    <header>
                      <a href={"#vehicle/" + r.variant_id}>{r.title}</a>
                      <a
                        className="icon-link"
                        href={"/#vehicle/" + r.variant_id}
                        target="_blank"
                        rel="noopener"
                        aria-label={_t("m_db3b0130")}
                        title={_t("m_e88b51d2")}
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    </header>
                    <small>
                      {r.requester_name || _t("m_e2fd264f")} ·{" "}
                      {when(r.created_at)}
                    </small>
                    <table className="change-table">
                      <thead>
                        <tr>
                          <th scope="col">{_t("m_6fc85ac7")}</th>
                          <th scope="col">{_t("m_8533de81")}</th>
                          <th scope="col">{_t("m_1a824c44")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(r.changes).map(([key, change]) => (
                          <tr key={key}>
                            <th scope="row">{fieldLabel[key] || key}</th>
                            <td
                              className={
                                change.from == null || change.from === ""
                                  ? "unknown"
                                  : ""
                              }
                            >
                              {shownValue(change.from)}
                            </td>
                            <td className="proposed">{String(change.to)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {r.note && <p className="change-note">“{r.note}”</p>}
                    <div className="change-actions">
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => review(r.id, "Approved")}
                      >{_t("m_317646a5")}</button>
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() => setRejecting(r)}
                      >{_t("m_03619c19")}</button>
                    </div>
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
            <p className="soft-empty">{_t("m_b0979a9b")}</p>
          )
        }
      </Resource>
    </section>
  );
}

function RejectChange({ busy, close, submit }) {
  useHCTranslation(["common","admincatalogchanges"]);

  const [reason, setReason] = useState("");
  return (
    <Modal title={_t("m_fd5d3153")} close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) submit(reason.trim());
        }}
      >
        <label>{_t("m_4ffc1431")}<textarea
            rows={3}
            maxLength={1000}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="button" onClick={close}>{_t("m_5ad62e9f")}</button>
          <button className="danger" disabled={busy || !reason.trim()}>{_t("m_03619c19")}</button>
        </div>
      </form>
    </Modal>
  );
}
