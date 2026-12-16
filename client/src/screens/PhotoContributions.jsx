import React, { useState } from "react";
import { useApp, useResource, Resource } from "../App";
import { Modal } from "../components";
import { request } from "../lib";
export default function PhotoContributions() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1),
    [selected, setSelected] = useState(null),
    [decision, setDecision] = useState("Approved");
  const state = useResource(
    "/admin/photo-contributions?page=" + page,
    revision,
  );
  return (
    <section>
      <h2>Fotoğraf Katkıları</h2>
      <Resource state={state}>
        {(rows) => (
          <>
            {!rows.length && (
              <p className="soft-empty">Onay bekleyen fotoğraf yok.</p>
            )}
            <div className="stack">
              {rows.map((p) => (
                <article className="panel" key={p.id}>
                  <h3>{p.catalog.title}</h3>
                  <p>
                    {p.catalog.sku} · {p.catalog.release_year} ·{" "}
                    {p.catalog.body_color} · {p.catalog.wheel_types}
                  </p>
                  <button
                    onClick={() => {
                      setDecision("Approved");
                      setSelected(p);
                    }}
                  >
                    Fotoğrafı incele
                  </button>
                </article>
              ))}
            </div>
            <div className="pager">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Önceki
              </button>
              <span>{page}</span>
              <button
                disabled={rows.length < 24}
                onClick={() => setPage(page + 1)}
              >
                Sonraki
              </button>
            </div>
          </>
        )}
      </Resource>
      {selected && (
        <Modal
          title="Fotoğraf Katkısını İncele"
          close={() => setSelected(null)}
        >
          <h3>{selected.catalog.title}</h3>
          <p>
            {selected.catalog.sku} · {selected.catalog.release_year} ·{" "}
            {selected.catalog.series_name} · {selected.catalog.body_color} ·{" "}
            {selected.catalog.wheel_types} · {selected.catalog.rarity}
          </p>
          <a href={"#vehicle/" + selected.variant_id}>Katalog detayını aç</a>
          <img
            className="copy-photo"
            src={"/api/v1/photos/" + selected.id}
            alt="Onay bekleyen kullanıcı fotoğrafı"
          />
          <a
            href={"/api/v1/photos/" + selected.id}
            target="_blank"
            rel="noreferrer"
          >
            Fotoğrafı tam boyutta aç
          </a>
          <p>Kullanıcı araç eşleşmesini ve paylaşım iznini onayladı.</p>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              if (
                await act(
                  () =>
                    request(
                      "/admin/photo-contributions/" + selected.id + "/review",
                      {
                        decision: data.get("decision"),
                        reason: data.get("reason"),
                        confirmed: data.get("confirmed") === "on",
                      },
                      "PUT",
                    ),
                  "Fotoğraf kararı kaydedildi.",
                )
              )
                setSelected(null);
            }}
          >
            <label>
              Karar
              <select
                name="decision"
                value={decision}
                onChange={(e) => setDecision(e.target.value)}
              >
                <option value="Approved">Onayla ve yayımla</option>
                <option value="Rejected">Reddet</option>
              </select>
            </label>
            <label className="checkbox">
              <input type="checkbox" name="confirmed" />
              Doğru varyantı gösteriyor; kalite ve içerik uygun, kişisel bilgi
              içermiyor.
            </label>
            <label>
              {decision === "Rejected"
                ? "Reddetme gerekçesi"
                : "Not (isteğe bağlı)"}
              <textarea
                name="reason"
                required={decision === "Rejected"}
                maxLength={1000}
              />
            </label>
            <p className="muted">İlk onayda kullanıcıya 1 Hot Point verilir.</p>
            <button className="primary" disabled={busy}>
              Kararı kaydet
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
