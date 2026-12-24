import React, { useRef, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Empty, Modal, Pager } from "../components";
import { imageUrl } from "../lib";
import AdminBack from "./AdminBack";
import AiFeatures from "./AiFeatures";
import "../catalogChanges.css";

const day = (value) =>
  new Date(value).toLocaleDateString("tr-TR", { dateStyle: "medium" });
const when = (value) =>
  new Date(value).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const kind = (s) => (s.scan_type === "Carded" ? "Kartonetli" : "Kartonetsiz");
const member = (s) =>
  [s.member_name || "Adı kayıtlı değil", s.username && "@" + s.username]
    .filter(Boolean)
    .join(" · ");
const expiry = (s) =>
  s.expires_at
    ? `${day(s.expires_at)} tarihinde silinir`
    : "Doğrulama talebi sonuçlanana kadar saklanır";

// The member's own scans, or with `admin` everyone's. Members cannot delete: administrators review scans for misuse.
export default function Scans({ admin = false }) {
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
  if (!allowed) return <p role="alert">Bu alan için yönetici yetkisi gerekir.</p>;
  return (
    <>
      {admin && <AdminBack />}
      <div className="page-heading">
        <div>
          <h1 ref={top}>{admin ? "Üye taramaları" : "Taramalarım"}</h1>
          <p>
            {admin
              ? "Bir taramayı açtığında bu işlem geçmişine yazılır. Taramalar 30 gün sonra silinir."
              : "Görsel analize gönderdiğin fotoğraflar 30 gün saklanır. Kötüye kullanımı önlemek için yetkili yöneticiler inceleyebilir."}
          </p>
          <p className="muted">
            Kartondaki yazıdan cihazda bulunan araçlar burada görünmez, çünkü o
            fotoğraflar cihazdan çıkmaz.
          </p>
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
            aria-label="Üye ara"
            placeholder="Ad veya kullanıcı adı"
            maxLength={100}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button>Ara</button>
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
                      <strong>{s.model_name || "Tanımlanamayan araç"}</strong>
                      {admin && <p>{member(s)}</p>}
                      <small>
                        {when(s.created_at)} · {kind(s)} · {s.photo_count}{" "}
                        fotoğraf
                      </small>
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
                term ? "Bu aramaya uygun tarama yok." : "Saklanan tarama yok."
              }
              text={
                admin
                  ? "Üyelerin görsel analize gönderdiği taramalar burada görünür."
                  : "Araç Ara ekranında görsel analize gönderdiğin fotoğraflar burada görünür."
              }
              action={
                !admin && (
                  <a className="button primary" href="#scan">
                    Araç Tara
                  </a>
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
  const { open } = useApp();
  // No revision here: a background refresh must not record a second view.
  const state = useResource(
    (admin ? "/admin/scans/" : "/recognitions/") + scan.id,
  );
  return (
    <Modal title="Tarama" close={close} wide>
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
                  alt={"Taranan fotoğraf " + (i + 1)}
                />
              ))}
            </div>
            <h3>
              Yapay zekânın gözlemleri {s.result?.ai?.isMock && "· Demo"}
            </h3>
            <AiFeatures features={s.result?.ai?.features} />
            <h3>Katalog eşleşmeleri</h3>
            {!s.result?.matches?.length && <p>Eşleşen katalog kaydı yok.</p>}
            <div className="stack">
              {s.result?.matches?.map((m) => (
                <button
                  key={m.variantId}
                  onClick={() => {
                    close();
                    open({ variant_id: m.variantId });
                  }}
                >
                  {m.catalog?.title} · {m.catalog?.release_year ?? "Yıl bilinmiyor"}
                </button>
              ))}
            </div>
          </>
        )}
      </Resource>
    </Modal>
  );
}
