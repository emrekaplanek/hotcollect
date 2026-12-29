import React, { lazy, Suspense, useState, useEffect } from "react";
import { PersonAvatar } from "./AccountMenu";
import {
  ArrowLeft,
  Car,
  Plus,
  Settings,
  Layers,
  Share2,
  Trash2,
  ImageIcon,
  Check,
} from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import { request, VEHICLE_RETURN } from "../lib";
import { Modal, Skeleton } from "../components";
import VehicleImage from "../VehicleImage";
const MyContent = lazy(() =>
  import("./Community").then((m) => ({ default: m.MyContent })),
);
import PostComposer from "./PostComposer";
import CollectionListPicker from "./CollectionListPicker";
import { TopicCard } from "./SocialCommunity";

import "../community.css";
const api = "/community";
function Pager({ page, set, more }) {
  return (
    <div className="social-pagination">
      <button disabled={page === 1} onClick={() => set(page - 1)}>
        Önceki
      </button>
      <span>Sayfa {page}</span>
      <button disabled={!more} onClick={() => set(page + 1)}>
        Sonraki
      </button>
    </div>
  );
}
export function SpaceCard({ space: s }) {
  const { session } = useApp();
  return (
    <a className="profile-space-card" href={"/garaj/" + s.id}>
      <div className="profile-space-cover">
        {s.preview?.length ? (
          s.preview.map((v) => (
            <div className="profile-space-preview" key={v.variant_id}>
              <VehicleImage
                item={{ ...v, catalog: { title: v.title } }}
                publicView={!session.authenticated}
              />
            </div>
          ))
        ) : (
          <Car size={76} strokeWidth={1} />
        )}
      </div>
      <div>
        <h3>{s.name}</h3>
        <p>{s.description}</p>
        <span>
          <Layers size={16} />
          {s.vehicles} araç · {s.public ? "Herkese açık" : "Özel"}
        </span>
      </div>
    </a>
  );
}
export default function SocialProfile({ kind, address }) {
  const isSpace = kind === "garaj" && /^[0-9a-f-]{36}$/i.test(address);
  return isSpace ? (
    <SpacePage id={address} />
  ) : (
    <ProfilePage kind={kind} address={address} />
  );
}
function ProfilePage({ kind, address }) {
  const { revision } = useApp();
  const legacy = useResource(
    kind === "garaj"
      ? api + "/address/garaj/" + encodeURIComponent(address)
      : api + "/profiles/" + encodeURIComponent(address),
    revision,
  );
  return (
    <main className="public-garage">
      <header className="page-heading">
        <a className="button profile-back" href="/#community">
          <ArrowLeft size={19} aria-hidden="true" />
          Topluluğa dön
        </a>
      </header>
      <Resource state={legacy}>
        {(p) =>
          p.private ? (
            <PrivateProfile profile={p} />
          ) : (
            <ProfileBody profile={p} />
          )
        }
      </Resource>
    </main>
  );
}
// Built-in profile covers (client/public/covers); the server assigns one at random.
export const COVERS = [
  ["jdm", "JDM"],
  ["american-muscle", "American Muscle"],
  ["supercar", "Supercar"],
  ["ralli", "Ralli"],
  ["off-road", "Off-Road"],
  ["formula", "Formula"],
  ["le-mans", "Le Mans"],
  ["hot-rod", "Hot Rod"],
  ["lowrider", "Lowrider"],
];
const coverUrl = (key) => "/covers/" + key + ".jpg";
function ProfileCover({ cover, owned, children }) {
  const { act, busy } = useApp();
  const [current, setCurrent] = useState(cover);
  const [picking, setPicking] = useState(false);
  useEffect(() => setCurrent(cover), [cover]);
  const known = COVERS.some(([key]) => key === current);
  return (
    <div className={"profile-cover" + (known ? " has-image" : "")}>
      {known && <img src={coverUrl(current)} alt="" />}
      {children}
      {owned && (
        <button
          className="cover-change"
          onClick={() => setPicking(true)}
          aria-label="Kapak fotoğrafını değiştir"
        >
          <ImageIcon size={16} aria-hidden="true" /> Kapağı değiştir
        </button>
      )}
      {picking && (
        <Modal title="Kapak fotoğrafı seç" close={() => setPicking(false)}>
          <div className="cover-picker">
            {COVERS.map(([key, label]) => (
              <button
                key={key}
                aria-pressed={key === current}
                disabled={busy}
                onClick={async () => {
                  if (key === current) return setPicking(false);
                  if (
                    await act(
                      () => request(api + "/mine/cover", { cover: key }, "PUT"),
                      "Kapak fotoğrafı güncellendi.",
                    )
                  ) {
                    setCurrent(key);
                    setPicking(false);
                  }
                }}
              >
                <img src={coverUrl(key)} alt="" loading="lazy" />
                <span>
                  {key === current && <Check size={14} aria-hidden="true" />}
                  {label}
                </span>
              </button>
            ))}
          </div>
        </Modal>
      )}
    </div>
  );
}
function PrivateProfile({ profile: p }) {
  return (
    <section className="panel private-profile">
      <PersonAvatar name={p.display_name} className="social-avatar" />
      <h1>{p.display_name}</h1>
      <p>@{p.username}</p>
      <p>
        Bu koleksiyoncu profilini gizli tutuyor. Garajları ve listeleri
        görünmüyor.
      </p>
    </section>
  );
}
function ProfileBody({ profile: p }) {
  const { session, act, busy, revision } = useApp();
  const owned = p.owned || p.public_id === session.publicId;
  const [tab, setTab] = useState("posts"),
    [page, setPage] = useState(1),
    [compose, setCompose] = useState(false);
  const id = p.public_id;
  useEffect(() => {
    history.replaceState(null, "", "/u/" + p.username + location.search);
    document.title = p.display_name + " · HotCollect";
    return () => {
      document.title = "HotCollect";
    };
  }, [p.username]);
  const endpoint =
    tab === "spaces"
      ? `/profiles/${id}/spaces`
      : tab === "lists"
        ? `/profiles/${id}/lists`
        : tab === "collection"
          ? `/profiles/${id}/collection`
          : tab === "followers" || tab === "following"
            ? `/profiles/${id}/connections?followers=${tab === "followers"}`
            : `/content?author=${id}`;
  const state = useResource(
    api + endpoint + (endpoint.includes("?") ? "&" : "?") + "page=" + page,
    revision,
  );
  const change = (t) => {
    setTab(t);
    setPage(1);
  };
  const social = (kind = "follow", active = !p.following) =>
    session.authenticated
      ? act(
          () => request(api + `/garages/${id}/${kind}`, { active }, "PUT"),
          kind === "follow"
            ? active
              ? "Takip ediliyor."
              : "Takip bırakıldı."
            : kind === "vote"
              ? active
                ? "Beğenildi."
                : "Beğeni geri alındı."
              : active
                ? "Engellendi."
                : "Engel kaldırıldı.",
        )
      : location.assign(
          "/auth/google?returnUrl=" +
            encodeURIComponent(location.pathname + location.search),
        );
  return (
    <>
      <section className="profile-hero">
        <ProfileCover cover={p.cover} owned={owned}>
          <div className="profile-identity">
            <PersonAvatar
              name={p.display_name}
              picture={p.picture}
              className="social-avatar"
            />
            <div>
              <h1>{p.display_name}</h1>
              <p>@{p.username}</p>
            </div>
          </div>
        </ProfileCover>
        <div className="profile-toolbar">
          <div className="profile-counters">
            <button onClick={() => change("followers")}>
              <strong>{p.followers ?? 0}</strong> takipçi
            </button>
            <button onClick={() => change("following")}>
              <strong>{p.following_count ?? 0}</strong> takip edilen
            </button>
            <button onClick={() => change("spaces")}>
              <strong>{p.vehicles ?? 0}</strong> paylaşılan araç
            </button>
          </div>
          <div className="actions">
            {owned ? (
              <>
                <a className="button" href="/#profile">
                  <Settings size={18} />
                  Profili düzenle
                </a>
                <a className="button" href="/#garage-settings">
                  Garaj ayarları
                </a>
              </>
            ) : (
              <button
                disabled={busy}
                className="primary"
                aria-pressed={!!p.following}
                onClick={() => social()}
              >
                {p.following ? "Takip ediliyor" : "Takip et"}
              </button>
            )}
          </div>
        </div>
        {!owned && (
          <div className="actions profile-counters">
            <button
              disabled={busy}
              aria-pressed={!!p.voted}
              aria-label={`${p.voted ? "Beğeniyi geri al" : "Beğen"}, ${p.votes || 0} beğeni`}
              onClick={() => social("vote", !p.voted)}
            >
              {p.voted ? "Beğendin" : "Beğen"} · {p.votes || 0}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                (p.blocked ||
                  confirm(
                    "Bu koleksiyoncu engellensin mi? Birbirinizin profilini ve paylaşımlarını göremezsiniz.",
                  )) &&
                social("block", !p.blocked)
              }
            >
              {p.blocked ? "Engeli kaldır" : "Engelle"}
            </button>
          </div>
        )}
        {p.bio && <p className="profile-bio">{p.bio}</p>}
      </section>
      <nav className="social-tabs" aria-label="Profil bölümleri">
        {[
          ["posts", "Paylaşımlar"],
          ["spaces", "Garajlar"],
          ...(p.show_collection ? [["collection", "Koleksiyon"]] : []),
          ...(p.show_lists !== false ? [["lists", "Listeler"]] : []),
        ].map(([t, label]) => (
          <button key={t} aria-pressed={tab === t} onClick={() => change(t)}>
            {label}
          </button>
        ))}
      </nav>
      {owned && (
        <div className="social-composer profile-composer">
          <button onClick={() => setCompose(true)}>
            Koleksiyonundan bir hikâye paylaş…
          </button>
          <button className="share-primary" onClick={() => setCompose(true)}>
            <Share2 size={17} />
            Paylaş
          </button>
        </div>
      )}
      {owned && tab === "posts" ? (
        <Suspense fallback={<Skeleton />}>
          <MyContent />
        </Suspense>
      ) : (
        <Resource state={state}>
          {(d) => (
            <>
              {tab === "posts" ? (
                d.items.map((post) => (
                  <TopicCard
                    key={post.id}
                    post={post}
                    open={(i) =>
                      location.assign("/#community?tab=topics&topic=" + i)
                    }
                  />
                ))
              ) : tab === "collection" ? (
                <PublicCars items={d.items} />
              ) : (
                <div className="community-grid">
                  {d.items.map((x) =>
                    tab === "spaces" ? (
                      <SpaceCard key={x.id} space={x} />
                    ) : tab === "lists" ? (
                      <a
                        key={x.id}
                        className="profile-list-card panel"
                        href={"/u/" + p.username + "?list=" + x.id}
                      >
                        <Layers size={28} />
                        <h3>{x.name}</h3>
                        <p>{x.description}</p>
                        <small>{x.vehicles} araç</small>
                      </a>
                    ) : (
                      <a
                        key={x.public_id}
                        className="panel profile-connection"
                        href={"/u/" + x.username}
                      >
                        <PersonAvatar
                          name={x.display_name}
                          picture={x.picture}
                          className="social-avatar"
                        />
                        <h3>{x.display_name}</h3>
                        <p>@{x.username}</p>
                      </a>
                    ),
                  )}
                </div>
              )}
              {!d.items.length && (
                <section className="social-empty">
                  <Car size={40} />
                  <h2>
                    {tab === "spaces"
                      ? "Henüz paylaşılan bir garaj yok"
                      : "Burada henüz içerik yok"}
                  </h2>
                  {owned && tab === "spaces" && (
                    <a className="button" href="/#garage-settings">
                      Garajına araç seç
                    </a>
                  )}
                </section>
              )}
              <Pager page={page} set={setPage} more={d.hasMore} />
            </>
          )}
        </Resource>
      )}
      <PublicList profile={p} />
      {compose && <PostComposer close={() => setCompose(false)} />}
    </>
  );
}
function PublicList({ profile }) {
  const list = new URLSearchParams(location.search).get("list");
  const { revision } = useApp();

  const [page, setPage] = useState(1);
  const paged = useResource(
    list
      ? api + `/garages/${profile.public_id}/vehicles?list=${list}&page=${page}`
      : api + "/categories",
    revision,
  );
  if (!list) return null;
  return (
    <Modal
      title="Paylaşılan liste"
      wide
      close={() => {
        location.assign("/u/" + profile.username);
      }}
    >
      <Resource state={paged}>
        {(d) => (
          <>
            <PublicCars items={d.items} />
            <Pager page={page} set={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
    </Modal>
  );
}
function PublicCars({ items, remove }) {
  const { session } = useApp();
  return (
    <div className="community-grid">
      {items.map((v) => (
        <article className="panel" key={v.variant_id}>
          <a
            className="public-car-open"
            aria-label={`${v.title || "Araç"} detayları`}
            onClick={() =>
              sessionStorage.setItem(
                VEHICLE_RETURN,
                JSON.stringify({
                  variant: v.variant_id,
                  href: location.pathname + location.search,
                  label: location.pathname.startsWith("/garaj/")
                    ? "Garaja dön"
                    : "Profile dön",
                }),
              )
            }
            href={
              session.authenticated
                ? "/#vehicle/" + v.variant_id
                : "/auth/google?returnUrl=" +
                  encodeURIComponent("/#vehicle/" + v.variant_id)
            }
          >
            <div className="community-car-image">
              <VehicleImage
                item={{ ...v, catalog: { title: v.title } }}
                publicView={!session.authenticated}
              />
            </div>
            <h3>{v.title}</h3>
            <p>
              {[v.year, v.series, v.color, v.wheels]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </a>
          {remove && (
            <button onClick={() => remove(v.variant_id)}>Garajdan çıkar</button>
          )}
        </article>
      ))}
    </div>
  );
}
function SpacePage({ id }) {
  const { revision, act, session } = useApp();
  const state = useResource(api + "/spaces/" + id, revision);
  const [page, setPage] = useState(1),
    [q, setQ] = useState(""),
    [term, setTerm] = useState(""),
    [compose, setCompose] = useState(false),
    [pick, setPick] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const vehicles = useResource(
    api + `/spaces/${id}/vehicles?` + new URLSearchParams({ page, q: term }),
    revision,
  );
  return (
    <main className="public-garage">
      <header className="page-heading">
        <a className="button profile-back" href="/#community">
          <ArrowLeft size={19} aria-hidden="true" />
          Topluluğa dön
        </a>
      </header>
      <Resource state={state}>
        {(g) => (
          <>
            <a className="back-link" href={"/u/" + g.username}>
              @{g.username} profilini gör →
            </a>
            <section className="garage-hero panel">
              <span className="eyebrow">HOTCOLLECT GARAJI</span>
              <h1>{g.name}</h1>
              <p>{g.description}</p>
              {g.owned && (
                <div className="actions">
                  <button onClick={() => setPick(true)}>
                    <Plus size={18} />
                    Koleksiyonumdan seç
                  </button>
                  <button onClick={() => setCompose(true)}>
                    <Share2 size={18} />
                    Toplulukta paylaş
                  </button>
                </div>
              )}
            </section>
            <label>
              Garajda ara
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </label>
            <Resource state={vehicles}>
              {(d) => (
                <>
                  <PublicCars
                    items={d.items}
                    remove={
                      g.owned
                        ? (v) =>
                            act(
                              () =>
                                request(
                                  api + `/spaces/${id}/members`,
                                  { variantId: v, active: false },
                                  "PUT",
                                ),
                              "Garajdan çıkarıldı.",
                            )
                        : null
                    }
                  />
                  {!d.items.length && (
                    <section className="social-empty">
                      <Car size={44} />
                      <h2>
                        {term
                          ? "Bu aramaya uygun araç yok."
                          : g.owned
                            ? "Garajın araçlarını bekliyor"
                            : "Bu garajda henüz araç yok."}
                      </h2>
                      {g.owned && !term && (
                        <p>
                          Koleksiyonundaki araçlar buraya kendiliğinden
                          eklenmez.
                        </p>
                      )}
                    </section>
                  )}
                  <Pager page={page} set={setPage} more={d.hasMore} />
                </>
              )}
            </Resource>
            <SpaceLists g={g} />
            {pick && (
              <CollectionListPicker
                title="Garajına araç seç"
                hint="Seçtiğin araçlar bu garajda gösterilir. Koleksiyon kayıtların korunur."
                maxSelection={200}
                close={() => setPick(false)}
                done={(ids) =>
                  ids.length
                    ? act(
                        () =>
                          request(api + `/spaces/${id}/members`, {
                            variantIds: ids,
                          }),
                        "Araçlar garajına eklendi.",
                      )
                    : false
                }
              />
            )}
            {compose && (
              <PostComposer space={id} close={() => setCompose(false)} />
            )}
          </>
        )}
      </Resource>
    </main>
  );
}
// Hidden entirely when the garage has no linked shared list (first page empty).
function SpaceLists({ g }) {
  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource(
    api + `/profiles/${g.public_id}/lists?space=${g.id}&page=${page}`,
    revision,
  );
  if (page === 1 && (state.error || !state.data?.items?.length)) return null;
  return (
    <section>
      <h2>Garajın listeleri</h2>
      <Resource state={state}>
        {(d) => (
          <>
            <div className="community-grid">
              {d.items.map((l) => (
                <a
                  className="panel"
                  key={l.id}
                  href={"/u/" + g.username + "?list=" + l.id}
                >
                  <Layers />
                  <h3>{l.name}</h3>
                  <p>{l.description}</p>
                  <small>{l.vehicles} araç</small>
                </a>
              ))}
            </div>
            <Pager page={page} set={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
    </section>
  );
}
export function GarageManager() {
  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource(api + "/spaces?page=" + page, revision);
  const mine = useResource(api + "/mine", revision);
  const [edit, setEdit] = useState(null);
  return (
    <section className="panel garage-manager">
      <div className="page-heading">
        <div>
          <h2>Garajlarım</h2>
          <p>
            Koleksiyonun özel kalır. Her garaja göstermek istediğin araçları
            seç.
          </p>
        </div>
        <button
          onClick={() => setEdit({ name: "", description: "", public: true })}
        >
          <Plus size={18} />
          Yeni garaj
        </button>
      </div>
      {mine.data?.username && (
        <a className="button" href={"/u/" + mine.data.username}>
          Profilimi görüntüle →
        </a>
      )}
      <Resource state={state}>
        {(d) => (
          <>
            <div className="community-grid">
              {d.items.map((s) => (
                <div className="garage-manager-item" key={s.id}>
                  <SpaceCard space={s} />
                  <div className="actions">
                    <button onClick={() => setEdit(s)}>
                      <Settings size={16} />
                      Düzenle
                    </button>
                    {!s.is_default && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              "Bu garaj silinsin mi? Koleksiyonun korunur.",
                            )
                          )
                            act(
                              () =>
                                request(
                                  api + `/spaces/${s.id}?version=${s.version}`,
                                  undefined,
                                  "DELETE",
                                ),
                              "Garaj silindi.",
                            );
                        }}
                      >
                        <Trash2 size={16} />
                        Sil
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <Pager page={page} set={setPage} more={d.hasMore} />
          </>
        )}
      </Resource>
      {edit && (
        <Modal
          title={edit.id ? "Garajı düzenle" : "Yeni garaj"}
          close={() => setEdit(null)}
        >
          <form
            className="community-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(
                      api + "/spaces" + (edit.id ? "/" + edit.id : ""),
                      edit,
                      edit.id ? "PUT" : "POST",
                    ),
                  "Garaj kaydedildi.",
                )
              )
                setEdit(null);
            }}
          >
            <label>
              Garaj adı
              <input
                required
                maxLength={80}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>
              Açıklama
              <textarea
                maxLength={500}
                value={edit.description}
                onChange={(e) =>
                  setEdit({ ...edit, description: e.target.value })
                }
              />
            </label>
            <label className="check">
              <input
                type="checkbox"
                checked={edit.public}
                onChange={(e) => setEdit({ ...edit, public: e.target.checked })}
              />
              Profilimde herkese açık göster
            </label>
            <button className="primary" disabled={busy}>
              Kaydet
            </button>
          </form>
        </Modal>
      )}
    </section>
  );
}
