import React, { useRef, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { Modal, Pager } from "../components";
import { request } from "../lib";
import { fieldLabel, shownValue } from "../catalogFields";
import "../catalogChanges.css";

const when = (value) =>
  new Date(value).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  });

// Admin queue of user-suggested catalog fixes: approve applies them, reject needs a reason.
export default function AdminCatalogChanges() {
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
        ? "Düzeltme onaylandı, katalog güncellendi."
        : "Düzeltme önerisi reddedildi.",
    );
  return (
    <section>
      <h2 ref={top}>Bilgi Düzeltme Talepleri</h2>
      {rejecting && (
        <RejectChange
          busy={busy}
          close={() => setRejecting(null)}
          submit={async (reason) => {
            if (await review(rejecting.id, "Rejected", reason))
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
                        aria-label="Aracı yeni sekmede aç"
                        title="Yeni sekmede aç"
                      >
                        <ExternalLink size={14} aria-hidden="true" />
                      </a>
                    </header>
                    <small>
                      {r.requester_name || "Adı kayıtlı değil"} ·{" "}
                      {when(r.created_at)}
                    </small>
                    <table className="change-table">
                      <thead>
                        <tr>
                          <th scope="col">Alan</th>
                          <th scope="col">Mevcut</th>
                          <th scope="col">Önerilen</th>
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
                      >
                        Onayla
                      </button>
                      <button
                        className="danger"
                        disabled={busy}
                        onClick={() => setRejecting(r)}
                      >
                        Reddet
                      </button>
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
            <p className="soft-empty">Onay bekleyen düzeltme önerisi yok.</p>
          )
        }
      </Resource>
    </section>
  );
}

function RejectChange({ busy, close, submit }) {
  const [reason, setReason] = useState("");
  return (
    <Modal title="Düzeltme Önerisini Reddet" close={close}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (reason.trim()) submit(reason.trim());
        }}
      >
        <label>
          Reddetme gerekçesi
          <textarea
            rows={3}
            maxLength={1000}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <div className="modal-actions">
          <button type="button" onClick={close}>
            Vazgeç
          </button>
          <button className="danger" disabled={busy || !reason.trim()}>
            Reddet
          </button>
        </div>
      </form>
    </Modal>
  );
}
