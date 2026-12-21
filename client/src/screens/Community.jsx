import React, { lazy, Suspense, useEffect, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import AdminBack from "./AdminBack";
import { request } from "../lib";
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
function useDebounce(value) {
  const [v, set] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => set(value), 300);
    return () => clearTimeout(t);
  }, [value]);
  return v;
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
    version: data.version || 0,
  });
  const [preview, setPreview] = useState(false);
  const [ids, setIds] = useState(form.featured.join(", "));
  const [picking, setPicking] = useState(false);
  const [listPreview, setListPreview] = useState(null);
  const [listSpace, setListSpace] = useState({});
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
              maxLength={k === "bio" ? 500 : k === "tags" ? 160 : 80}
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
          Profilin açık olduğunda paylaştığın liste görünür. İstersen listeyi
          bir garajına bağlayabilirsin; bağlamak listeyi yayımlamaz.
        </p>
        {lists.map((l) => (
          <div className="community-list-row" key={l.id}>
            <span>
              {l.name} ·{" "}
              {data.public_lists?.find((p) => p.id === l.id)?.public
                ? "Açık"
                : "Özel"}
            </span>
            <select
              aria-label={l.name + " garajı"}
              disabled={busy}
              value={
                listSpace[l.id] ??
                data.public_lists?.find((x) => x.id === l.id)?.space_id ??
                ""
              }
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
              <option value="">Yalnız profilde</option>
              {spaces.data?.items?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <button disabled={busy} onClick={() => setListPreview(l)}>
              Paylaş
            </button>
            <button
              disabled={busy}
              onClick={() =>
                act(
                  () =>
                    request(path + "/lists/" + l.id, { public: false }, "PUT"),
                  "Liste özel yapıldı.",
                )
              }
            >
              Özel yap
            </button>
          </div>
        ))}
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
      {listPreview && (
        <Modal
          title="Liste paylaşımı önizlemesi"
          close={() => setListPreview(null)}
        >
          <h2>{listPreview.name}</h2>
          <p>{listPreview.description}</p>
          <p>
            Ziyaretçiler yalnız katalog araçlarını görür. Garajın da herkese
            açık olmalı.
          </p>
          <div className="actions">
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (
                  await act(
                    () =>
                      request(
                        path + "/lists/" + listPreview.id,
                        { public: true },
                        "PUT",
                      ),
                    "Liste paylaşıma açıldı.",
                  )
                )
                  setListPreview(null);
              }}
            >
              Bu listeyi herkese aç
            </button>
            {data.public && (
              <button
                onClick={() =>
                  shareGarage(
                    location.origin +
                      "/garaj/" +
                      data.slug +
                      "?list=" +
                      listPreview.id,
                    notify,
                  )
                }
              >
                Bağlantıyı kopyala
              </button>
            )}
          </div>
        </Modal>
      )}
      {preview && (
        <Modal
          title="Ziyaretçinin göreceği bilgiler"
          close={() => setPreview(false)}
        >
          <h2>{form.displayName}</h2>
          <strong>
            {form.displayName} · @{form.username}
          </strong>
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
export function PublicGarage({ kind, address }) {
  const { session, revision, act, busy } = useApp();
  const state = useResource(
    path + `/address/${kind}/${encodeURIComponent(address)}`,
    revision,
  );
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const term = useDebounce(q);
  const [list, setList] = useState(
    new URLSearchParams(location.search).get("list") || "",
  );
  const [compare, setCompare] = useState(false);
  const id = state.data?.public_id;
  const vehicles = useResource(
    id
      ? path +
          `/garages/${id}/vehicles?` +
          new URLSearchParams({ page, q: term, ...(list ? { list } : {}) })
      : path + "/categories",
    revision,
  );
  useEffect(() => {
    if (state.data) {
      const canonical = "/garaj/" + state.data.slug;
      if (location.pathname !== canonical)
        history.replaceState(null, "", canonical + location.search);
      document.title = state.data.name + " · HotCollect";
    }
    return () => {
      document.title = "HotCollect";
    };
  }, [state.data]);
  const social = (kind, active) =>
    session.authenticated
      ? act(
          () => request(path + `/garages/${id}/${kind}`, { active }, "PUT"),
          "Kaydedildi.",
        )
      : location.assign(
          "/auth/google?returnUrl=" +
            encodeURIComponent(location.pathname + location.search),
        );
  return (
    <main className="public-garage">
      <header className="page-heading">
        <a href="/#community">← Garajları keşfet</a>
        {session.authenticated ? (
          <a href="/#profile">Hesabım</a>
        ) : (
          <a
            className="button primary"
            href={
              "/auth/google?returnUrl=" +
              encodeURIComponent(location.pathname + location.search)
            }
          >
            Giriş yap
          </a>
        )}
      </header>
      <Resource state={state}>
        {(g) => (
          <>
            <section className="garage-hero panel">
              <span className="eyebrow">HOTCOLLECT GARAJI</span>
              <h1>{g.name}</h1>
              <strong>
                {g.display_name} · @{g.username}
              </strong>
              <p>{g.bio}</p>
              <div className="actions">
                <button
                  disabled={busy}
                  aria-pressed={g.voted}
                  onClick={() => social("vote", !g.voted)}
                >
                  +1 · {g.votes}
                </button>
                <button
                  disabled={busy}
                  aria-pressed={g.following}
                  onClick={() => social("follow", !g.following)}
                >
                  {g.following ? "Takip ediliyor" : "Takip et"} · {g.followers}
                </button>
                <button onClick={() => setCompare(!compare)}>
                  Karşılaştır
                </button>
                <button
                  disabled={busy}
                  onClick={() => social("block", !g.blocked)}
                >
                  {g.blocked ? "Engeli kaldır" : "Engelle"}
                </button>
              </div>
              {g.physical_count != null && (
                <p>{g.physical_count} fiziksel araç</p>
              )}
              {g.rare_variants != null && (
                <p>{g.rare_variants} nadir varyant</p>
              )}
              {g.approved_contributions > 0 && (
                <p>★ {g.approved_contributions} onaylı fotoğraf katkısı</p>
              )}
              {g.spending?.map((s) => (
                <p key={s.currency}>
                  Kayıtlı alış toplamı: {s.total ?? "Bilinmiyor"} {s.currency} ·{" "}
                  {s.priced} fiyat girilmiş, {s.unknown} fiyat bilinmiyor ·
                  kullanıcı beyanı
                </p>
              ))}
            </section>
            {g.featured?.length > 0 && (
              <section className="panel">
                <h2>Vitrin</h2>
                <div className="actions">
                  {g.featured.map((v) => (
                    <span key={v.variant_id}>
                      {v.title} · {v.year}
                    </span>
                  ))}
                </div>
              </section>
            )}
            {compare ? (
              <GarageCompare a={g.public_id} />
            ) : (
              <>
                <div className="community-toolbar">
                  <label>
                    Garajda ara
                    <input
                      value={q}
                      onChange={(e) => {
                        setQ(e.target.value);
                        setPage(1);
                      }}
                    />
                  </label>
                  <label>
                    Göster
                    <select
                      value={list}
                      onChange={(e) => {
                        setList(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="">Koleksiyon</option>
                      {g.lists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <Resource state={vehicles}>
                  {(d) => (
                    <>
                      <div className="community-grid">
                        {d.items?.map((v) => (
                          <article className="panel" key={v.variant_id}>
                            {v.photo_id ? (
                              <img
                                className="community-car-image"
                                src={"/api/v1/community/photos/" + v.photo_id}
                                loading="lazy"
                                alt={v.title}
                              />
                            ) : (
                              <div
                                className="community-placeholder"
                                aria-label="Onaylı fotoğraf yok"
                              >
                                ▱
                              </div>
                            )}
                            <h2>{v.title || "Katalog aracı"}</h2>
                            <p>
                              {[v.year, v.series, v.color, v.wheels]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                            {v.rarity && (
                              <span className="status-badge">{v.rarity}</span>
                            )}
                            {session.authenticated && (
                              <a
                                className="button"
                                href={"/#vehicle/" + v.variant_id}
                              >
                                Araç detayı
                              </a>
                            )}
                          </article>
                        ))}
                      </div>
                      {d.items?.length === 0 && <p>Bu görünümde araç yok.</p>}
                      <Pages page={page} setPage={setPage} more={d.hasMore} />
                    </>
                  )}
                </Resource>
              </>
            )}
            {g.completed_series?.length > 0 && (
              <section className="panel">
                <h2>Doğrulanmış seri başarıları</h2>
                {g.completed_series.map((s) => (
                  <p key={s.name + s.release_year + s.segment}>
                    ★ {s.name} · {s.release_year} · {s.segment}
                  </p>
                ))}
              </section>
            )}
            {g.comments_enabled && (
              <Forum
                garage={g.public_id}
                owned={g.public_id === session.publicId}
              />
            )}
          </>
        )}
      </Resource>
    </main>
  );
}
function GarageCompare({ a }) {
  const { notify } = useApp();
  const [b, setB] = useState("");
  const [confirmed, setConfirmed] = useState("");
  const [mode, setMode] = useState("common");
  const [page, setPage] = useState(1);
  const state = useResource(
    confirmed
      ? path +
          "/compare?" +
          new URLSearchParams({ a, b: confirmed, mode, page })
      : path + "/categories",
  );
  return (
    <section className="panel">
      <h2>Varyantları karşılaştır</h2>
      <form
        className="actions"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            if (/^[0-9a-f-]{36}$/i.test(b.trim())) setConfirmed(b.trim());
            else {
              const parts = b
                .trim()
                .replace(/^https?:\/\/[^/]+/, "")
                .split("/")
                .filter(Boolean);
              const kind = parts[0] === "garaj" ? "garaj" : "u";
              const address = parts.at(-1);
              const profile = await request(
                "/community/address/" +
                  kind +
                  "/" +
                  encodeURIComponent(address),
              );
              setConfirmed(profile.public_id);
            }
            setPage(1);
          } catch (e) {
            notify(e.message);
          }
        }}
      >
        <label>
          Diğer garajın bağlantısı veya kullanıcı adı
          <input required value={b} onChange={(e) => setB(e.target.value)} />
        </label>
        <button>Karşılaştır</button>
      </form>
      {confirmed && (
        <>
          <label>
            Göster
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setPage(1);
              }}
            >
              <option value="common">Ortak araçlar</option>
              <option value="onlyA">Yalnız bu garajda</option>
              <option value="onlyB">Yalnız diğer garajda</option>
            </select>
          </label>
          <Resource state={state}>
            {(d) => (
              <>
                <ul>
                  {d.items?.map((v) => (
                    <li key={v.variant_id}>
                      {v.title} · {v.year}
                    </li>
                  ))}
                </ul>
                <Pages page={page} setPage={setPage} more={d.hasMore} />
              </>
            )}
          </Resource>
        </>
      )}
    </section>
  );
}
export function Forum({ garage = null, owned = false }) {
  const { session, revision, act, busy } = useApp();
  const [category, setCategory] = useState("");
  const [parent, setParent] = useState(
    new URLSearchParams(location.hash.split("?")[1] || "").get("topic") || null,
  );
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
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
              setPage(1);
              setParent(null);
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
        <button onClick={() => setParent(null)}>← Tüm paylaşımlar</button>
      )}
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.length === 0 && <p>Henüz yayımlanmış paylaşım yok.</p>}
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
                <h3>{c.title}</h3>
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
                  {c.kind !== "Reply" && !c.locked && (
                    <button onClick={() => setParent(c.id)}>Yanıtlar</button>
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
                  kind: parent ? "Reply" : garage ? "Comment" : "Topic",
                  body,
                  title: parent || garage ? "" : title,
                  ...(parent ? { parent } : garage ? { garage } : { category }),
                }),
              parent ? "Yanıtın yayımlandı." : "Yorumun yayımlandı.",
            );
            if (ok) {
              setBody("");
              setTitle("");
            }
          }}
        >
          <h3>{parent ? "Yanıt yaz" : garage ? "Yorum yaz" : "Konu aç"}</h3>
          {!parent && !garage && (
            <label>
              Başlık
              <input
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
          )}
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
            {body.length}/3000 · Düz metin. Kişisel bilgi ve bağlantı
            paylaşmayın.
          </small>
          <button
            disabled={busy || (!parent && !garage && !category)}
            className="primary"
          >
            Gönder
          </button>
        </form>
      ) : (
        <p>Paylaşım yapmak için giriş yap.</p>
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
                <h3>{c.title || "Yorum"}</h3>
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
                  {
                    {
                      PendingReview: "İnceleme bekliyor",
                      Published: "Yayımlandı",
                      Rejected: "Reddedildi",
                      Removed: "Kaldırıldı",
                    }[c.status]
                  }{" "}
                  · {c.reason}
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
                    {a.status === "Pending"
                      ? "İtiraz inceleniyor"
                      : "İtiraz sonucu"}{" "}
                    · {a.resolution}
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
                        garage: edit.garage,
                        category: edit.category_id,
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
            <option key={s}>{s}</option>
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
                <h2>{c.title || c.kind}</h2>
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
              : ["Removed"]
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
                  {items.map((n) => (
                    <article className="community-notice" key={n.id}>
                      <small>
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
                Sürüm {h.version} · {h.action} · {h.reason}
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
    <details className="panel">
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
              inceleyin.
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
                {c.admin_only ? " · Yalnız admin" : ""}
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
              ["admin_only", "Yalnız admin konu açabilir"],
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
