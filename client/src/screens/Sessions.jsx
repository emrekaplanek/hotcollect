import React from "react";
import { useApp, useResource, Resource } from "../App";
import { request } from "../lib";
const when = (value) =>
  new Date(value).toLocaleString("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
export default function Sessions() {
  const { act, busy, revision } = useApp();
  const sessions = useResource("/sessions", revision);
  return (
    <section aria-labelledby="sessions-title">
      <h2 id="sessions-title">Açık oturumlar</h2>
      <p>
        Hesabının açık olduğu tarayıcılar ve mobil uygulamalar. Tanımadığın bir
        oturum görürsen kapat.
      </p>
      <Resource state={sessions}>
        {(list) =>
          list.length ? (
            <div className="stack">
              {list.map((s) => {
                const name =
                  s.device ||
                  (s.kind === "mobile" ? "Mobil uygulama" : "Tarayıcı");
                return (
                  <article className="panel actions" key={s.id}>
                    <div>
                      <strong>{name}</strong>
                      {s.current && (
                        <>
                          {" "}
                          <span className="status-badge">Bu cihaz</span>
                        </>
                      )}
                      <p className="muted">
                        Giriş: {when(s.created_at)} · Son kullanım:{" "}
                        {when(s.last_used_at)}
                      </p>
                    </div>
                    {!s.current && (
                      <button
                        className="danger"
                        disabled={busy}
                        aria-label={`Oturumu Sonlandır: ${name}`}
                        onClick={() =>
                          act(
                            () =>
                              request("/sessions/" + s.id, undefined, "DELETE"),
                            "Oturum kapatıldı.",
                          )
                        }
                      >
                        Oturumu Sonlandır
                      </button>
                    )}
                  </article>
                );
              })}
              {list.some((s) => !s.current) && (
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Bu cihaz dışındaki tüm oturumlar kapatılsın mı? Diğer cihazlarda yeniden giriş yapman gerekir.",
                      )
                    )
                      act(
                        () => request("/sessions/revoke-others", {}),
                        "Diğer oturumlar kapatıldı.",
                      );
                  }}
                >
                  Diğer Tüm Oturumları Kapat
                </button>
              )}
            </div>
          ) : (
            <p className="soft-empty">Bu profil için kayıtlı oturum yok.</p>
          )
        }
      </Resource>
    </section>
  );
}
