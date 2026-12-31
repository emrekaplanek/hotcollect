import React, { lazy, Suspense, useEffect, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import AdminBack from "./AdminBack";
import { request, details } from "../lib";
import { Modal, Skeleton } from "../components";
import "../community.css";
import SocialCommunity from "./SocialCommunity";
import { GarageManager } from "./SocialProfile";
import { PersonAvatar } from "./AccountMenu";
const path = "/community";
const CollectionListPicker = lazy(() => import("./CollectionListPicker"));
function Pages({ page, setPage, more }) {
  return (
    <div className="actions">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>
        Önceki
      </button>
      <span>Sayfa {page}</span>
      <button disabled={!more} onClick={() => setPage(page + 1)}>
        Sonraki
      </button>
    </div>
  );
}
export async function shareGarage(url, notify) {
  try {
    if (navigator.share)
      await navigator.share({ title: "HotCollect Garajım", url });
    else {
      await navigator.clipboard.writeText(url);
      notify("Bağlantı kopyalandı.");
    }
  } catch (e) {
    if (e.name !== "AbortError")
      notify("Bağlantıyı adres alanından kopyalayabilirsin.");
  }
}
export function GarageSettings() {
  return (
    <>
      <div className="page-heading">
        <div>
          <a className="back-link" href="#collection">
            ← Koleksiyonum
          </a>
          <h1>Garaj ayarları</h1>
        </div>
        <a href="#profile">Profil ve paylaşım ayarları →</a>
      </div>
      <GarageManager />
    </>
  );
}
// Profile, visibility, sharing, notifications and list sharing: shown on "Ayarlarım".
export function ProfileSettings() {
  const { revision, act, busy, notify, lists } = useApp();
  const state = useResource(path + "/mine", revision);
  return (
    <Resource state={state}>
      {(d) => (
        <GarageForm
          key={d.version || 0}
          data={d}
          act={act}
          busy={busy}
          notify={notify}
          lists={lists}
        />
      )}
    </Resource>
  );
}
const fields = {
  showCounts: "Fiziksel araç adedimi göster",
  showRarity: "Nadir araç özetimi göster",
  showSpending: "Para birimine göre kayıtlı alış toplamımı göster",
  rankSpending: "Kayıtlı alış toplamı sıralamasına katıl",
  commentsEnabled: "Garaj yorumlarını aç",
  socialNotifications: "Topluluk bildirimlerini al",
};
function GarageForm({ data, act, busy, notify, lists }) {
  const [form, set] = useState({
    username: data.username || "",
    slug: data.slug || "",
    displayName: data.display_name || "",
    name: data.name || "Garajım",
    bio: data.bio || "",
    tags: data.tags || "",
    public: data.public ?? true,
    showCounts: data.show_counts || false,
    showRarity: data.show_rarity || false,
    showSpending: data.show_spending || false,
    rankSpending: data.rank_spending || false,
    shareActivity: data.share_activity || false,
    commentsEnabled: data.comments_enabled || false,
    socialNotifications: data.social_notifications ?? true,
    notificationPreferences: data.notification_preferences || {},
    featured: data.featured || [],
    showCollection: data.show_collection ?? false,
    showLists: data.show_lists ?? true,
    shareCollection: data.share_collection ?? false,
    searchVisible: data.search_visible ?? false,
    version: data.version || 0,
  });
  const [preview, setPreview] = useState(false);
  const [ids, setIds] = useState(form.featured.join(", "));
  const [picking, setPicking] = useState(false);
  const [listSpace, setListSpace] = useState({});
  const [listPublic, setListPublic] = useState({});
  const spaces = useResource(path + "/spaces?page=1");
  const url = location.origin + "/u/" + form.username;
  return (
    <>
      <form
        className="panel community-form"
        onSubmit={async (e) => {
          e.preventDefault();
          await act(
            () =>
              request(
                path + "/mine",
                {
                  ...form,
                  featured: ids
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                },
                "PUT",
              ),
            "Profil ayarların kaydedildi.",
          );
        }}
      >
        <h2>Profil ve paylaşım</h2>
        <p>
          Profilini kimlerin göreceğini seç. Koleksiyonun özel, garajların
          seçtiğin araçlardan oluşur.
        </p>
        {Object.entries({
          displayName: "Görünen ad",
          bio: "Kısa açıklama",
          tags: "Temalar / etiketler",
        }).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              required={k !== "bio" && k !== "tags"}
              maxLength={k === "bio" ? 500 : k === "tags" ? 160 : 60}
              value={form[k]}
              onChange={(e) => set({ ...form, [k]: e.target.value })}
            />
          </label>
        ))}
        <details open>
          <summary>Profil ayrıntıları</summary>
          <label>
            Kullanıcı adı
            <input
              value={form.username}
              maxLength={40}
              onChange={(e) => set({ ...form, username: e.target.value })}
            />
            <small>
              Benzersiz @kullanıcı adın. Görünen adın ise kartlarda yazan
              isimdir.
            </small>
          </label>
        </details>
        <fieldset className="privacy-visibility">
          <legend>Profil görünürlüğü</legend>
          <div>
            {[
              [
                true,
                "Herkese açık",
                "Diğer koleksiyoncular profilini ve açık garajlarını keşfedebilir.",
              ],
              [
                false,
                "Özel",
                "Profilin keşifte ve herkese açık bağlantıda görünmez.",
              ],
            ].map(([value, title, hint]) => (
              <button
                type="button"
                key={String(value)}
                aria-pressed={form.public === value}
                onClick={() => set({ ...form, public: value })}
              >
                <strong>{title}</strong>
                <small>{hint}</small>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="privacy-preferences">
          <legend>Profilde görünen bölümler</legend>
          <div className="privacy-option-grid">
            {Object.entries({
              showCollection: "Koleksiyonumu profilimde göster",
              showLists: "Paylaştığım listeleri profilimde göster",
            }).map(([key, label]) => (
              <label className="privacy-option" key={key}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={label}
                  checked={form[key]}
                  onChange={(e) => set({ ...form, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <small>
            Koleksiyon bölümünde yalnız araçların katalog bilgileri görünür;
            fiyat, not ve tarih paylaşılmaz.
          </small>
        </fieldset>
        <fieldset className="privacy-preferences">
          <legend>HotCollect dışında</legend>
          <div className="privacy-option-grid">
            {Object.entries({
              shareCollection: "Koleksiyonumun herkese açık bir sayfası olsun",
              searchVisible: "Profilim arama motorlarında çıkabilsin",
            }).map(([key, label]) => (
              <label className="privacy-option" key={key}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={label}
                  checked={form[key]}
                  disabled={!form.public}
                  onChange={(e) => set({ ...form, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <small>
            Koleksiyon sayfanı bağlantıyı bilen herkes üye olmadan görebilir:
            adın, kısa açıklaman ve araçların. Fiyat, not ve kopya bilgileri yer
            almaz. İkisi de yalnız profilin herkese açıkken çalışır; kapatınca
            sayfa hemen kapanır, arama motorlarının listesinden silinmesi zaman
            alabilir.
          </small>
          {data.public && data.share_collection && (
            <a href={"/tr/collectors/" + data.username}>
              Koleksiyon sayfanı aç
            </a>
          )}
        </fieldset>
        <fieldset className="privacy-preferences">
          <legend>Paylaşım tercihleri</legend>
          <div className="privacy-option-grid">
            {Object.entries(fields).map(([key, label]) => (
              <label className="privacy-option" key={key}>
                <span>{label}</span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={label}
                  checked={form[key]}
                  onChange={(e) =>
                    set({
                      ...form,
                      [key]: e.target.checked,
                      ...(key === "showSpending" && !e.target.checked
                        ? { rankSpending: false }
                        : {}),
                    })
                  }
                />
              </label>
            ))}
          </div>
        </fieldset>
        <details className="notification-preferences">
          <summary>Bildirim türleri</summary>
          <div className="privacy-option-grid">
            {Object.entries({
              social: "Beğeni ve takip",
              responses: "Yorum ve yanıtlar",
              moderation: "Moderasyon ve içerik itirazları",
              account: "Hesap durumu ve itiraz sonuçları",
            }).map(([key, title]) => (
              <label className="privacy-option" key={key}>
                <span>{title}</span>
                <input
                  role="switch"
                  aria-label={title}
                  type="checkbox"
                  checked={form.notificationPreferences[key] ?? true}
                  disabled={!form.socialNotifications}
                  onChange={(e) =>
                    set({
                      ...form,
                      notificationPreferences: {
                        ...form.notificationPreferences,
                        [key]: e.target.checked,
                      },
                    })
                  }
                />
              </label>
            ))}
          </div>
        </details>
        <button type="button" onClick={() => setPicking(true)}>
          Vitrin araçlarını seç ·{" "}
          {ids.split(",").filter((x) => x.trim()).length}/6
        </button>
        <div className="actions">
          <button type="button" onClick={() => setPreview(true)}>
            Önizle
          </button>
          <button className="primary" disabled={busy}>
            Tercihleri kaydet
          </button>
        </div>
      </form>
      {data.public && (
        <section className="panel">
          <label>
            Kalıcı profil bağlantın
            <input readOnly value={location.origin + "/u/" + data.username} />
          </label>
          <div className="actions">
            <button
              onClick={() =>
                shareGarage(location.origin + "/u/" + data.username, notify)
              }
            >
              Bağlantıyı paylaş
            </button>
            <a className="button" href={"/u/" + data.username}>
              Profili görüntüle
            </a>
          </div>
        </section>
      )}
      <BlockedAccounts />
      <section className="panel">
        <h2>Liste paylaşımı</h2>
        <p>
          Açtığın listeler profilinde görünür. İstersen bir garajına da
          bağlayabilirsin.
        </p>
        <div className="list-share-rows">
          {lists.map((l) => {
            const shared = data.public_lists?.find((x) => x.id === l.id);
            const isPublic = listPublic[l.id] ?? Boolean(shared?.public);
            return (
              <div className="list-share-row" key={l.id}>
                <span className="list-share-name">
                  <strong>{l.name}</strong>
                  <small>{isPublic ? "Herkese açık" : "Özel"}</small>
                </span>
                <select
                  aria-label={l.name + " garajı"}
                  disabled={busy}
                  value={listSpace[l.id] ?? shared?.space_id ?? ""}
                  onChange={async (e) => {
                    const value = e.target.value;
                    if (
                      await act(
                        () =>
                          request(
                            path + `/lists/${l.id}/space`,
                            { space: value || null },
                            "PUT",
                          ),
                        "Liste bağlantısı kaydedildi.",
                      )
                    )
                      setListSpace({ ...listSpace, [l.id]: value });
                  }}
                >
                  <option value="">Garaja bağlama</option>
                  {spaces.data?.items?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={l.name + " herkese açık"}
                  disabled={busy}
                  checked={isPublic}
                  onChange={async (e) => {
                    const value = e.target.checked;
                    if (
                      await act(
                        () =>
                          request(
                            path + "/lists/" + l.id,
                            { public: value },
                            "PUT",
                          ),
                        value ? "Liste herkese açıldı." : "Liste özel yapıldı.",
                      )
                    )
                      setListPublic({ ...listPublic, [l.id]: value });
                  }}
                />
              </div>
            );
          })}
        </div>
      </section>
      {picking && (
        <Suspense fallback={<Skeleton />}>
          <CollectionListPicker
            close={() => setPicking(false)}
            done={(selected) => setIds(selected.join(", "))}
            initialSelected={ids
              .split(",")
              .map((x) => x.trim())
              .filter(Boolean)}
            maxSelection={6}
          />
        </Suspense>
      )}
      {preview && (
        <Modal
          title="Ziyaretçinin göreceği bilgiler"
          close={() => setPreview(false)}
        >
          <h2>{form.displayName}</h2>
          <strong>@{form.username}</strong>
          <p>{form.bio}</p>
          <p>{url}</p>
          <ul>
            {Object.entries(fields)
              .filter(
                ([k]) =>
                  ![
                    "socialNotifications",
                    "rankSpending",
                    "shareActivity",
                    "commentsEnabled",
                  ].includes(k) && form[k],
              )
              .map(([k, label]) => (
                <li key={k}>{label}</li>
              ))}
          </ul>
          <p>
            Notlar, tekil alış fiyatları ve kişisel fotoğraflar paylaşılmaz.
          </p>
        </Modal>
      )}
    </>
  );
}
export default function Community() {
  return <SocialCommunity Forum={Forum} MyContent={MyContent} />;
}
export function Forum({ garage = null, owned = false }) {
  const { session, revision, act, busy } = useApp();
  const [category, setCategory] = useState("");
  const [parent, setParent] = useState(
    new URLSearchParams(location.hash.split("?")[1] || "").get("topic") || null,
  );
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const openThread = (id) => {
    setParent(id);
    setPage(1);
    setBody("");
  };
  const [report, setReport] = useState(null);
  const [reason, setReason] = useState("");
  const cats = useResource(path + "/categories");
  const state = useResource(
    path +
      "/content?" +
      new URLSearchParams({
        page,
        ...(garage ? { garage } : {}),
        ...(parent ? { parent } : {}),
        ...(category ? { category } : {}),
      }),
    revision,
  );
  return (
    <section className="community-forum">
      <h2>{garage ? "Garaj yorumları" : "Konular"}</h2>
      {!garage && (
        <label>
          Kategori
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              openThread(null);
            }}
          >
            <option value="">Tüm kategoriler</option>
            {cats.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.archived ? " (Arşiv)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {parent && (
        <button onClick={() => openThread(null)}>
          ← {garage ? "Tüm yorumlar" : "Tüm konular"}
        </button>
      )}
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.length === 0 && (
              <p>
                {parent
                  ? "Henüz yanıt yok."
                  : garage
                    ? "Henüz yorum yok."
                    : "Bu bölümde henüz konu yok."}
              </p>
            )}
            {d.items.map((c) => (
              <article className="panel community-text" key={c.id}>
                <div className="community-author">
                  {c.author_username ? (
                    <a href={"/u/" + c.author_username}>
                      <PersonAvatar
                        name={c.author_name}
                        picture={c.author_picture}
                        className="social-avatar small"
                      />
                      <strong>{c.author_name}</strong>
                      <small>@{c.author_username}</small>
                    </a>
                  ) : (
                    <span>
                      <PersonAvatar
                        name={c.author_name}
                        picture={c.author_picture}
                        className="social-avatar small"
                      />
                      <strong>{c.author_name || "Koleksiyoncu"}</strong>
                    </span>
                  )}
                  <small>
                    {new Date(c.created_at).toLocaleDateString("tr-TR")}
                  </small>
                </div>
                {c.title && <h3>{c.title}</h3>}
                <p>{c.body}</p>
                {c.has_image && (
                  <img
                    className="social-post-image"
                    src={"/api/v1/community/content/" + c.id + "/image"}
                    alt="Paylaşım fotoğrafı"
                    loading="lazy"
                  />
                )}
                <div className="actions">
                  {c.kind !== "Reply" && c.id !== parent && !c.locked && (
                    <button onClick={() => openThread(c.id)}>Yanıtlar</button>
                  )}
                  {c.locked && <span>Kilitli</span>}
                  {session.authenticated && (
                    <button
                      onClick={() => {
                        setReport(c);
                        setReason("");
                      }}
                    >
                      Şikâyet et
                    </button>
                  )}
                </div>
              </article>
            ))}
            <Pages page={page} setPage={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      {!parent && !garage ? null : session.authenticated ? (
        <form
          className="panel community-form"
          onSubmit={async (e) => {
            e.preventDefault();
            const ok = await act(
              () =>
                request(path + "/content", {
                  kind: parent ? "Reply" : "Comment",
                  body,
                  title: "",
                  ...(parent ? { parent } : { garage }),
                }),
              parent ? "Yanıtın yayımlandı." : "Yorumun yayımlandı.",
            );
            if (ok) setBody("");
          }}
        >
          <h3>{parent ? "Yanıt yaz" : "Yorum yaz"}</h3>
          <label>
            Metin
            <textarea
              required
              maxLength={3000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <small>
            {body.length}/3000 · Düz metin. Kişisel bilgi ve bağlantı paylaşma.
          </small>
          <button disabled={busy || !body.trim()} className="primary">
            Gönder
          </button>
        </form>
      ) : (
        <p>
          {parent ? "Yanıt" : "Yorum"} yazmak için{" "}
          <a
            href={
              "/auth/google?returnUrl=" +
              encodeURIComponent(
                location.pathname + location.search + location.hash,
              )
            }
          >
            giriş yap
          </a>
          .
        </p>
      )}
      {report && (
        <Modal title="Paylaşımı şikâyet et" close={() => setReport(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(path + "/content/" + report.id + "/reports", {
                      reason,
                    }),
                  "Şikâyetin incelemeye alındı.",
                )
              )
                setReport(null);
            }}
          >
            <label>
              Gerekçe
              <textarea
                required
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button disabled={busy}>Gönder</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
const kinds = { Topic: "Konu", Comment: "Yorum", Reply: "Yanıt" };
const contentStatuses = {
  PendingReview: "İnceleme bekliyor",
  Reported: "Şikâyet edildi",
  Published: "Yayımlandı",
  Rejected: "Reddedildi",
  Removed: "Kaldırıldı",
};
const contentActions = {
  edit: "Yazar düzenledi",
  Manage: "Konu durumu değiştirildi",
  ...contentStatuses,
};
export function MyContent() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [edit, setEdit] = useState(null);
  const [appeal, setAppeal] = useState(null);
  const [message, setMessage] = useState("");
  const state = useResource(path + "/my-content?page=" + page, revision);
  return (
    <>
      <Resource state={state}>
        {(items) => (
          <>
            {items.length === 0 && <p>Henüz paylaşımın yok.</p>}
            {items.map((c) => (
              <article className="panel" key={c.id}>
                <h3>{c.title || kinds[c.kind] || "Paylaşım"}</h3>
                <p className="community-text">{c.body}</p>
                {c.has_image && (
                  <img
                    className="social-post-image"
                    src={"/api/v1/community/content/" + c.id + "/image"}
                    alt="Paylaşım fotoğrafım"
                    loading="lazy"
                  />
                )}
                <p>
                  {details(
                    contentStatuses[c.status],
                    c.status !== "Published" && c.reason,
                  )}
                </p>
                <div className="actions">
                  <button
                    disabled={busy || c.status === "Removed"}
                    onClick={() => setEdit(c)}
                  >
                    Düzenle
                  </button>
                  <button
                    disabled={busy || c.status === "Removed"}
                    onClick={() =>
                      confirm(
                        "Bu paylaşım silinsin mi? Bu işlem geri alınamaz.",
                      ) &&
                      act(
                        () =>
                          request(
                            path + "/content/" + c.id + "?version=" + c.version,
                            undefined,
                            "DELETE",
                          ),
                        "Paylaşım silindi.",
                      )
                    }
                  >
                    Sil
                  </button>
                  {["Rejected", "Removed"].includes(c.status) && c.reason && (
                    <button
                      onClick={() => {
                        setAppeal(c);
                        setMessage("");
                      }}
                    >
                      Karara itiraz et
                    </button>
                  )}
                </div>
                {c.appeals?.map((a) => (
                  <p key={a.id}>
                    {details(
                      a.status === "Pending"
                        ? "İtirazın inceleniyor"
                        : "İtirazın sonuçlandı",
                      a.resolution,
                    )}
                  </p>
                ))}
              </article>
            ))}
            <Pages page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {edit && (
        <Modal title="Paylaşımı düzenle" close={() => setEdit(null)}>
          <form
            className="community-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      path + "/content/" + edit.id,
                      {
                        kind: edit.kind,
                        body: edit.body,
                        title: edit.title,
                        garage: edit.kind === "Comment" ? edit.garage : null,
                        category:
                          edit.kind === "Topic" ? edit.category_id : null,
                        parent: edit.parent_id,
                        version: edit.version,
                        postType: edit.post_type,
                        variant: edit.variant_id,
                        space: edit.space_id,
                        list: edit.list_id,
                        removePhoto: !!edit.removePhoto,
                      },
                      "PUT",
                    ),
                  edit.status === "Rejected" || edit.status === "Removed"
                    ? "Düzenleme incelemeye gönderildi."
                    : "Düzenleme kaydedildi.",
                )
              )
                setEdit(null);
            }}
          >
            {edit.kind === "Topic" && (
              <label>
                Başlık
                <input
                  required
                  value={edit.title}
                  maxLength={120}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                />
              </label>
            )}
            <label>
              Metin
              <textarea
                required
                maxLength={3000}
                value={edit.body}
                onChange={(e) => setEdit({ ...edit, body: e.target.value })}
              />
            </label>
            {edit.has_image && (
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!edit.removePhoto}
                  onChange={(e) =>
                    setEdit({ ...edit, removePhoto: e.target.checked })
                  }
                />
                Fotoğrafı kaldır ve paylaşım iznini geri çek
              </label>
            )}
            {(edit.status === "Rejected" || edit.status === "Removed") && (
              <p>
                Moderatörün kaldırdığı içerik yeniden onaylanana kadar gizli
                kalır.
              </p>
            )}
            <button disabled={busy}>Kaydet</button>
          </form>
        </Modal>
      )}
      {appeal && (
        <Modal title="Moderasyon kararına itiraz" close={() => setAppeal(null)}>
          <form
            className="community-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(path + "/content/" + appeal.id + "/appeals", {
                      message,
                    }),
                  "İtiraz incelemeye alındı.",
                )
              )
                setAppeal(null);
            }}
          >
            <p>{appeal.reason}</p>
            <label>
              Açıklama
              <textarea
                required
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <button disabled={busy}>Gönder</button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function CommunityModeration() {
  const { revision, act, busy, session } = useApp();
  const [status, setStatus] = useState("PendingReview");
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState(null);
  const [reason, setReason] = useState("");
  const state = useResource(
    path + "/moderation?" + new URLSearchParams({ status, page }),
    revision,
  );
  return (
    <>
      <AdminBack />
      <h1>Topluluk moderasyonu</h1>
      <ContentAppeals />
      {(session.owner || session.permissions?.includes("CommunityManage")) && (
        <CategoryEditor />
      )}
      <label>
        Durum
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          {[
            "PendingReview",
            "Reported",
            "Published",
            "Rejected",
            "Removed",
          ].map((s) => (
            <option key={s} value={s}>
              {contentStatuses[s]}
            </option>
          ))}
        </select>
      </label>
      <Resource state={state}>
        {(items) => (
          <>
            {items.length === 0 && <p>Bu kuyrukta paylaşım yok.</p>}
            {items.map((c) => (
              <article className="panel community-text" key={c.id}>
                <small>
                  {c.display_name} · Sürüm {c.version} · {c.reports} şikâyet
                </small>
                <h2>{c.title || kinds[c.kind] || "Paylaşım"}</h2>
                <p>{c.body}</p>
                {c.has_image && (
                  <img
                    className="social-post-image"
                    src={"/api/v1/community/content/" + c.id + "/image"}
                    alt="Paylaşım fotoğrafı"
                    loading="lazy"
                  />
                )}
                <button
                  onClick={() => {
                    setChosen(c);
                    setReason("");
                  }}
                >
                  İncele
                </button>
              </article>
            ))}
            <Pages page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen && (
        <Modal title="Moderasyon kararı" close={() => setChosen(null)}>
          <p>{chosen.body}</p>
          {chosen.has_image && (
            <>
              <img
                className="social-post-image"
                src={"/api/v1/community/content/" + chosen.id + "/image"}
                alt="İncelenen paylaşım fotoğrafı"
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!chosen.photoReviewed}
                  onChange={(e) =>
                    setChosen({ ...chosen, photoReviewed: e.target.checked })
                  }
                />
                Fotoğrafı inceledim; uygunsuz içerik, kişisel veya hassas bilgi
                içermiyor.
              </label>
            </>
          )}
          <ModerationDetails id={chosen.id} />
          {["Rejected", "Removed"].includes(chosen.status) && (
            <button
              disabled={busy || !reason.trim()}
              onClick={async () => {
                if (
                  await act(
                    () =>
                      request(
                        path + "/moderation/" + chosen.id,
                        {
                          decision: "PendingReview",
                          reason,
                          version: chosen.version,
                        },
                        "PUT",
                      ),
                    "Yeniden incelemeye alındı.",
                  )
                )
                  setChosen(null);
              }}
            >
              Yeniden incelemeye al
            </button>
          )}
          <label>
            Gerekçe
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
            />
          </label>
          <div className="actions">
            {(chosen.status === "PendingReview"
              ? ["Published", "Rejected"]
              : chosen.status === "Published"
                ? ["Removed"]
                : []
            ).map((decision) => (
              <button
                key={decision}
                disabled={
                  busy ||
                  !reason.trim() ||
                  (decision === "Published" &&
                    chosen.has_image &&
                    !chosen.photoReviewed)
                }
                onClick={async () => {
                  if (
                    await act(
                      () =>
                        request(
                          path + "/moderation/" + chosen.id,
                          {
                            decision,
                            reason,
                            version: chosen.version,
                            photoReviewed: !!chosen.photoReviewed,
                          },
                          "PUT",
                        ),
                      "Karar kaydedildi.",
                    )
                  )
                    setChosen(null);
                }}
              >
                {
                  {
                    Published: "Yayımla",
                    Rejected: "Reddet",
                    Removed: "Kaldır",
                  }[decision]
                }
              </button>
            ))}
            <button
              disabled={busy || !reason.trim()}
              onClick={async () => {
                if (
                  await act(
                    () =>
                      request(
                        path + "/moderation/" + chosen.id,
                        {
                          decision: "Manage",
                          reason,
                          version: chosen.version,
                          locked: !chosen.locked,
                        },
                        "PUT",
                      ),
                    "Konu durumu değişti.",
                  )
                )
                  setChosen(null);
              }}
            >
              {chosen.locked ? "Kilidi aç" : "Kilitle"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function CommunityNotices() {
  const { revision, act } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource("/community/notices?page=" + page, revision);
  return (
    <section className="panel">
      <h2>Topluluk bildirimleri</h2>
      <Resource state={state}>
        {(data) => {
          const items = Array.isArray(data) ? data : data.items || [];
          return (
            <>
              {items.length === 0 ? (
                <p>Henüz topluluk bildirimi yok.</p>
              ) : (
                <>
                  {items.some((n) => !n.read_at) && (
                    <button
                      onClick={() =>
                        act(
                          () => request("/community/notices/read", {}, "PUT"),
                          "Okundu olarak işaretlendi.",
                        )
                      }
                    >
                      Tümünü okundu işaretle
                    </button>
                  )}
                  {items.map((n) => (
                    <article
                      className={
                        "community-notice" + (n.read_at ? "" : " unread")
                      }
                      key={n.id}
                    >
                      <small>
                        {!n.read_at && <strong>Yeni · </strong>}
                        {new Date(n.created_at).toLocaleString("tr-TR")}
                      </small>
                      <p>{n.message}</p>
                      <a
                        className="button"
                        href={n.destination || "#community"}
                      >
                        Görüntüle
                      </a>
                    </article>
                  ))}
                </>
              )}
              <Pages page={page} setPage={setPage} more={data.hasMore} />
            </>
          );
        }}
      </Resource>
    </section>
  );
}

function ModerationDetails({ id }) {
  const state = useResource(path + "/moderation/" + id);
  return (
    <details>
      <summary>Şikâyetler ve geçmiş</summary>
      <Resource state={state}>
        {(d) => (
          <>
            {d.reports.map((r) => (
              <p key={r.id}>Şikâyet: {r.reason}</p>
            ))}
            {d.history.map((h, i) => (
              <p key={i}>
                Sürüm {h.version} ·{" "}
                {details(contentActions[h.action] || h.action, h.reason)}
              </p>
            ))}
          </>
        )}
      </Resource>
    </details>
  );
}
function ContentAppeals() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState(null);
  const [resolution, setResolution] = useState("");
  const state = useResource(path + "/content-appeals?page=" + page, revision);
  return (
    <details className="panel content-appeals">
      <summary>İçerik itirazları</summary>
      <Resource state={state}>
        {(items) => (
          <>
            {items.length === 0 && <p>Bekleyen itiraz yok.</p>}
            {items.map((a) => (
              <article key={a.id}>
                <h3>{a.title || "Paylaşım"}</h3>
                <p>{a.body}</p>
                <p>Karar: {a.reason}</p>
                <p>İtiraz: {a.message}</p>
                <button
                  onClick={() => {
                    setChosen(a);
                    setResolution("");
                  }}
                >
                  Sonuçlandır
                </button>
              </article>
            ))}
            <Pages page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen && (
        <Modal title="İçerik itirazı sonucu" close={() => setChosen(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      path + "/content-appeals/" + chosen.id,
                      { resolution },
                      "PUT",
                    ),
                  "İtiraz sonucu kaydedildi.",
                )
              )
                setChosen(null);
            }}
          >
            <label>
              Sonuç açıklaması
              <textarea
                required
                maxLength={1000}
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
              />
            </label>
            <p>
              İçerik yeniden yayımlanacaksa moderasyon kuyruğundan güncel sürümü
              incele.
            </p>
            <button disabled={busy}>Kaydet</button>
          </form>
        </Modal>
      )}
    </details>
  );
}
function CategoryEditor() {
  const { revision, act, busy } = useApp();
  const state = useResource(path + "/categories", revision);
  const [edit, setEdit] = useState(null);
  return (
    <details className="panel">
      <summary>Kategori yönetimi</summary>
      <button
        onClick={() =>
          setEdit({
            id: crypto.randomUUID(),
            name: "",
            admin_only: false,
            archived: false,
            position: 10,
          })
        }
      >
        Yeni kategori
      </button>
      <Resource state={state}>
        {(items) =>
          items.map((c) => (
            <div className="community-list-row" key={c.id}>
              <span>
                {c.name}
                {c.archived ? " · Arşiv" : ""}
                {c.admin_only ? " · Yalnız yönetici" : ""}
              </span>
              <button onClick={() => setEdit(c)}>Düzenle</button>
            </div>
          ))
        }
      </Resource>
      {edit && (
        <Modal title="Topluluk kategorisi" close={() => setEdit(null)}>
          <form
            className="community-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      path + "/categories/" + edit.id,
                      {
                        name: edit.name,
                        adminOnly: edit.admin_only,
                        archived: edit.archived,
                        position: edit.position,
                      },
                      "PUT",
                    ),
                  "Kategori kaydedildi.",
                )
              )
                setEdit(null);
            }}
          >
            <label>
              Ad
              <input
                required
                maxLength={80}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>
              Sıra
              <input
                type="number"
                value={edit.position}
                onChange={(e) =>
                  setEdit({ ...edit, position: Number(e.target.value) })
                }
              />
            </label>
            {[
              ["admin_only", "Yalnız yönetici konu açabilir"],
              ["archived", "Arşivle"],
            ].map(([key, label]) => (
              <label className="community-check" key={key}>
                <input
                  type="checkbox"
                  checked={edit[key]}
                  onChange={(e) =>
                    setEdit({ ...edit, [key]: e.target.checked })
                  }
                />
                {label}
              </label>
            ))}
            <button disabled={busy}>Kaydet</button>
          </form>
        </Modal>
      )}
    </details>
  );
}

function BlockedAccounts() {
  const { revision, act, busy } = useApp();
  const state = useResource(path + "/blocks", revision);
  return (
    <details className="panel">
      <summary>Engellediğim hesaplar</summary>
      <Resource state={state}>
        {(items) => (
          <>
            {items.length === 0 && <p>Engellediğin hesap yok.</p>}
            {items.map((b) => (
              <div className="community-list-row" key={b.public_id}>
                <span>{b.name}</span>
                <button
                  disabled={busy}
                  onClick={() =>
                    act(
                      () =>
                        request(
                          path + "/garages/" + b.public_id + "/block",
                          { active: false },
                          "PUT",
                        ),
                      "Engel kaldırıldı.",
                    )
                  }
                >
                  Engeli kaldır
                </button>
              </div>
            ))}
          </>
        )}
      </Resource>
    </details>
  );
}
