import React, { useRef, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal, Pager } from "../components";
import { request } from "../lib";
import AdminBack from "./AdminBack";
import "../catalogChanges.css";

const clients = { web: "Web", ios: "iOS", android: "Android" };
const when = (value) =>
  new Date(value).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  });

// Help page: sends the text to the admin panel, never to a third party.
export function ReportProblem() {
  const { session, act, busy } = useApp();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const ready = message.trim().length >= 10;
  if (!session?.authenticated) return null;
  return (
    <>
      <button onClick={() => setOpen(true)}>Teknik Sorun Bildir</button>
      {open && (
        <Modal title="Teknik Sorun Bildir" close={() => setOpen(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                ready &&
                (await act(
                  () => request("/problem-reports", { message, client: "web" }),
                  "Bildirimin yönetime iletildi.",
                ))
              ) {
                setMessage("");
                setOpen(false);
              }
            }}
          >
            <label>
              Ne yaparken, ne oldu?
              <textarea
                rows={6}
                minLength={10}
                maxLength={2000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <small>
              Bildirimini yöneticiler okur. Parola, telefon veya adres yazma.
              Sonuçlandığında Bildirimler sayfanda görürsün.
            </small>
            <div className="modal-actions">
              <button type="button" onClick={() => setOpen(false)}>
                Vazgeç
              </button>
              <button className="primary" disabled={busy || !ready}>
                Gönder
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

export default function AdminProblems() {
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
  if (!allowed) return <p role="alert">Bu alan için yönetici yetkisi gerekir.</p>;
  return (
    <>
      <AdminBack />
      <div className="page-heading">
        <h1 ref={top}>Teknik sorun bildirimleri</h1>
      </div>
      <label className="status-filter">
        Durum
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="Open">Bekleyen</option>
          <option value="Resolved">Sonuçlanan</option>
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
                      {r.reporter_name || "Adı kayıtlı değil"} ·{" "}
                      {[clients[r.client], r.app_version]
                        .filter(Boolean)
                        .join(" ")}{" "}
                      · {when(r.created_at)}
                    </small>
                    <p className="problem-text">{r.message}</p>
                    {r.status === "Resolved" ? (
                      <small>
                        {r.reviewer_name || "Yönetici"} · {when(r.reviewed_at)}
                        {r.resolution ? ` · Yanıt: ${r.resolution}` : ""}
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
                        >
                          Sonuçlandır
                        </button>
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
                ? "Bekleyen bildirim yok."
                : "Sonuçlanan bildirim yok."}
            </p>
          )
        }
      </Resource>
      {chosen && (
        <Modal title="Bildirimi Sonuçlandır" close={() => setChosen(null)}>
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
                  "Bildirim sonuçlandırıldı.",
                )
              )
                setChosen(null);
            }}
          >
            <p className="problem-text">{chosen.message}</p>
            <label>
              Kullanıcıya yanıt (isteğe bağlı)
              <textarea
                rows={3}
                maxLength={1000}
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button type="button" onClick={() => setChosen(null)}>
                Vazgeç
              </button>
              <button className="primary" disabled={busy}>
                Sonuçlandır
              </button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
