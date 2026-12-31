import React, { lazy, Suspense, useState } from "react";
import { Skeleton } from "../components";
import { ConvertPoints } from "./Pro";
import { useApp, useResource, Resource, go } from "../App";
import { AccountStanding } from "./AccessManagement";
import { request, statuses } from "../lib";
import Sessions from "./Sessions";
import DeleteAccount from "./DeleteAccount";
const ProfileSettings = lazy(() =>
  import("./Community").then((m) => ({ default: m.ProfileSettings })),
);
const megabytes = (bytes) =>
  (bytes / 1048576).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
export default function Profile() {
  const { session, theme, setTheme, act, busy, loadSession, revision } =
    useApp();
  const [pointPage, setPointPage] = useState(1);
  const history = useResource(
    `/hot-points/history?page=${pointPage}`,
    revision,
  );
  const points = useResource("/hot-points", revision);
  const photos = useResource("/my-photos", revision);
  const storage = useResource("/photo-storage", revision);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Ayarlarım</h1>
          <p>{session.name}</p>
          {session.email && <small>{session.email}</small>}
          {session.admin && <p className="status-badge">Yönetici hesabı</p>}
        </div>
      </div>
      <AccountStanding />
      <div className="profile-grid">
        <section className="panel">
          <Resource state={points}>
            {(d) => (
              <span className="hot-points-badge">
                <strong>{d.total}</strong> Hot Point
              </span>
            )}
          </Resource>
          <p>
            İlk onaylanan araç fotoğrafı katkın 1 Hot Point kazandırır. Aynı
            araç veya görsel tekrar puan kazandırmaz. Ücretsiz yapay zekâ
            hakkın bitince 1 puan bir tarama yapar.
          </p>
          <ConvertPoints />
          <a href="#help">Puanlar nasıl çalışır? →</a>
          <details className="point-history">
            <summary>Puan geçmişi</summary>
            <Resource state={history}>
              {(data) => (
                <>
                  {data.items?.length ? (
                    <ul>
                      {data.items.map((entry, i) => (
                        <li key={i}>
                          {entry.variant_id ? (
                            <a href={`#vehicle/${entry.variant_id}`}>
                              {entry.title}
                            </a>
                          ) : (
                            entry.title
                          )}{" "}
                          · {entry.points > 0 && "+"}
                          {entry.points} Hot Point ·{" "}
                          {new Date(entry.created_at).toLocaleDateString(
                            "tr-TR",
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>
                      Henüz puan kazanmadın. Araç detayından fotoğraf katkısı
                      yapabilirsin.
                    </p>
                  )}
                  <div className="actions">
                    <button
                      disabled={pointPage === 1}
                      onClick={() => setPointPage((p) => p - 1)}
                    >
                      Önceki puanlar
                    </button>
                    <span>Sayfa {pointPage}</span>
                    <button
                      disabled={!data.hasMore}
                      onClick={() => setPointPage((p) => p + 1)}
                    >
                      Sonraki puanlar
                    </button>
                  </div>
                </>
              )}
            </Resource>
          </details>
          <h2>Görünüm</h2>
          <label>
            Tema tercihi
            <select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="system">Sistem Tercihi</option>
              <option value="light">Açık Tema</option>
              <option value="dark">Koyu Tema</option>
            </select>
          </label>
          <h2>Garajın</h2>
          <div className="stack">
            {[
              ["garage-settings", "Garaj ayarları"],
              ["community", "Topluluk"],
              ["community-moderation", "Topluluk moderasyonu"],
              ["lists", "Listelerim"],
              ["stats", "İstatistikler"],
              ["requests", "Doğrulama Taleplerim"],
              ["notifications", "Bildirimler"],
              ["help", "Yardım ve Gizlilik"],
            ]
              .filter(
                ([p]) =>
                  p !== "community-moderation" ||
                  session.owner ||
                  session.permissions?.includes("ModerationReview"),
              )
              .map(([p, t]) => (
                <a className="button" href={"#" + p} key={p}>
                  {t} ↗
                </a>
              ))}
            {(session.admin || session.moderator) && (
              <a className="button" href="#admin">
                Admin Paneli ↗
              </a>
            )}
          </div>
        </section>
        <section className="panel">
          <h2>Hesap ve veri</h2>
          <p>
            Fotoğrafların varsayılan olarak kişiseldir. Araç tanımada görseller
            onayınla Google Gemini’ye gönderilir, 30 gün saklanır ve kötüye
            kullanımı önlemek için yetkili yöneticiler inceleyebilir. Katalog
            katkılarını yönetici inceler.
          </p>
          <p>
            {session.mock
              ? "Demo modu açık. Görseller Gemini tarafından analiz edilmez."
              : "Gemini sonuçları tahmindir; katalog eşleşmelerini sen onaylarsın."}
          </p>

          <button
            disabled={busy}
            onClick={() =>
              act(async () => {
                await request("/logout", {});
                await loadSession();
                go("home");
              })
            }
          >
            Oturumu Kapat
          </button>
          <h2>Hesabı silme</h2>
          <p>Hesabını ve ona bağlı verilerini kalıcı olarak silebilirsin.</p>
          <DeleteAccount />
          {session.developmentLogin && (
            <>
              <h3>Yerel geliştirme profilleri</h3>
              <p className="muted">
                Yerel profillerin koleksiyonları asıl hesabından ayrıdır.
              </p>
              <div className="actions">
                {[
                  ...(session.developmentProfile
                    ? [["owner", "Asıl hesabıma dön"]]
                    : []),
                  ["collector", "Koleksiyoncu"],
                  ["second", "İkinci Kullanıcı"],
                  ["admin", "Yönetici"],
                ].map(([id, t]) => (
                  <button
                    key={id}
                    disabled={busy || session.developmentProfile === id}
                    onClick={() =>
                      act(async () => {
                        await request("/development-login/" + id, {});
                        window.location.reload();
                      }, "Yerel profil değiştirildi.")
                    }
                  >
                    {t}
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
      <section className="profile-settings">
        <Suspense fallback={<Skeleton />}>
          <ProfileSettings />
        </Suspense>
      </section>
      <Sessions />
      <section>
        <h2>Fotoğraflarım ve paylaşım izinlerim</h2>
        {storage.data?.limit > 0 && (
          <p className="muted">
            Fotoğraf alanın: {megabytes(storage.data.used)} /{" "}
            {megabytes(storage.data.limit)} MB dolu. Yayımlanan katalog
            fotoğrafların bu alana sayılmaz.
          </p>
        )}
        <Resource state={photos}>
          {(d) =>
            d.length ? (
              <div className="stack">
                {d.map((p) => (
                  <article className="panel actions" key={p.id}>
                    <div>
                      <strong>{statuses[p.status] || p.status}</strong>
                      <p>
                        {p.consent
                          ? "Genel katalog paylaşım izni verildi."
                          : "Genel paylaşım izni yok."}
                      </p>
                    </div>
                    <a className="button" href={"#vehicle/" + p.variant_id}>
                      Aracı Gör
                    </a>
                    {p.status !== "Removed" && (
                      <button
                        disabled={busy}
                        className="danger"
                        onClick={() => {
                          if (
                            confirm(
                              "Fotoğraf silinsin ve varsa katalog paylaşım izni geri çekilsin mi?",
                            )
                          )
                            act(
                              () =>
                                request("/photos/" + p.id, undefined, "DELETE"),
                              "Fotoğraf kaldırıldı, paylaşım izni geri çekildi.",
                            );
                        }}
                      >
                        Fotoğrafı Sil / İzni Geri Çek
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="soft-empty">Henüz fotoğraf yüklemedin.</p>
            )
          }
        </Resource>
      </section>
    </>
  );
}
