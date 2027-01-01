import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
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
import { ReportPerson } from "./Problems";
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
  useHCTranslation(["common","socialprofile"]);

  if (page === 1 && !more) return null;
  return (
    <div className="social-pagination">
      <button disabled={page === 1} onClick={() => set(page - 1)}>{_t("m_2037d289")}</button>
      <span>{_t("m_af10ec03", {p0: page})}</span>
      <button disabled={!more} onClick={() => set(page + 1)}>{_t("m_c2bc7132")}</button>
    </div>
  );
}
export function SpaceCard({ space: s }) {
  useHCTranslation(["common","socialprofile"]);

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
          {s.vehicles}{" "}{_t("m_544fbf93")}{" "}{s.public ? _t("m_72f08188") : _t("m_406ad718")}
        </span>
      </div>
    </a>
  );
}
export default function SocialProfile({ kind, address }) {
  useHCTranslation(["common","socialprofile"]);

  const isSpace = kind === "garaj" && /^[0-9a-f-]{36}$/i.test(address);
  return isSpace ? (
    <SpacePage id={address} />
  ) : (
    <ProfilePage kind={kind} address={address} />
  );
}
function ProfilePage({ kind, address }) {
  useHCTranslation(["common","socialprofile"]);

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
          <ArrowLeft size={19} aria-hidden="true" />{_t("m_9ce04a10")}</a>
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
  useHCTranslation(["common","socialprofile"]);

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
          aria-label={_t("m_1a5752d8")}
        >
          <ImageIcon size={16} aria-hidden="true" /><span className="cover-change-label">{_t("m_faefb46d")}</span></button>
      )}
      {picking && (
        <Modal title={_t("m_498ebcd9")} close={() => setPicking(false)}>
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
                      _t("m_97d49f9f"),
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
                  {_ui(label)}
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
  useHCTranslation(["common","socialprofile"]);

  return (
    <section className="panel private-profile">
      <PersonAvatar name={p.display_name} className="social-avatar" />
      <h1>{p.display_name}</h1>
      <p>@{p.username}</p>
      <p>{_t("m_3834e832")}</p>
    </section>
  );
}
function ProfileBody({ profile: p }) {
  useHCTranslation(["common","socialprofile"]);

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
              ? _t("m_b91ba395")
              : _t("m_db67a8f5")
            : kind === "vote"
              ? active
                ? _t("m_7798613a")
                : _t("m_efa27baf")
              : active
                ? "Engellendi."
                : _t("m_49577c63"),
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
              <strong>{p.followers ?? 0}</strong>{" "}{_t("m_160c3d36")}</button>
            <button onClick={() => change("following")}>
              <strong>{p.following_count ?? 0}</strong>{" "}{_t("m_f53e395d")}</button>
            <button onClick={() => change("spaces")}>
              <strong>{p.vehicles ?? 0}</strong>{" "}{_t("m_faa2dd74")}</button>
          </div>
          <div className="actions">
            {owned ? (
              <>
                <a className="button" href="/#profile">
                  <Settings size={18} />{_t("m_532c7174")}</a>
                <a className="button" href="/#garage-settings">{_t("m_81252655")}</a>
              </>
            ) : (
              <button
                disabled={busy}
                className="primary"
                aria-pressed={!!p.following}
                onClick={() => social()}
              >
                {p.following ? _t("m_f2fb9f19") : _t("m_5882245b")}
              </button>
            )}
          </div>
        </div>
        {!owned && (
          <div className="actions profile-counters">
            <button
              disabled={busy}
              aria-pressed={!!p.voted}
              aria-label={_t("m_2c55db9a", {p0: p.voted ? "Beğeniyi geri al" : "Beğen", p1: p.votes || 0})}
              onClick={() => social("vote", !p.voted)}
            >
              {p.voted ? _t("m_f5fc3add") : _t("m_0cc6f882")} · {p.votes || 0}
            </button>
            <button
              disabled={busy}
              onClick={() =>
                (p.blocked ||
                  confirm(
                    _t("m_64f89c03"),
                  )) &&
                social("block", !p.blocked)
              }
            >
              {p.blocked ? _t("m_c5926bb8") : "Engelle"}
            </button>
            <ReportPerson username={p.username} />
          </div>
        )}
        {p.bio && <p className="profile-bio">{p.bio}</p>}
      </section>
      <nav className="social-tabs" aria-label={_t("m_b4774d92")}>
        {[
          ["posts", _t("m_a9754dc4")],
          ["spaces", "Garajlar"],
          ...(p.show_collection ? [["collection", "Koleksiyon"]] : []),
          ...(p.show_lists !== false ? [["lists", _t("m_ca34f097")]] : []),
        ].map(([t, label]) => (
          <button key={t} aria-pressed={tab === t} onClick={() => change(t)}>
            {_ui(label)}
          </button>
        ))}
      </nav>
      {owned && (
        <div className="social-composer profile-composer">
          <button onClick={() => setCompose(true)}>{_t("m_27c8403c")}</button>
          <button className="share-primary" onClick={() => setCompose(true)}>
            <Share2 size={17} />{_t("m_e5aada5f")}</button>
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
                        <small>{_t("m_c259fd0c", {p0: x.vehicles})}</small>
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
                      ? _t("m_01aabfa3")
                      : _t("m_f33045cf")}
                  </h2>
                  {owned && tab === "spaces" && (
                    <a className="button" href="/#garage-settings">{_t("m_fb8d2cde")}</a>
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
  useHCTranslation(["common","socialprofile"]);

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
      title={_t("m_3d98f806")}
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
  useHCTranslation(["common","socialprofile"]);

  const { session } = useApp();
  return (
    <div className="community-grid">
      {items.map((v) => (
        <article className="panel" key={v.variant_id}>
          <a
            className="public-car-open"
            aria-label={_t("m_e13827ac", {p0: v.title || "Araç"})}
            onClick={() =>
              sessionStorage.setItem(
                VEHICLE_RETURN,
                JSON.stringify({
                  variant: v.variant_id,
                  href: location.pathname + location.search,
                  label: location.pathname.startsWith("/garaj/")
                    ? _t("m_374435dd")
                    : _t("m_e0e04aae"),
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
            <button onClick={() => remove(v.variant_id)}>{_t("m_35893b03")}</button>
          )}
        </article>
      ))}
    </div>
  );
}
function SpacePage({ id }) {
  useHCTranslation(["common","socialprofile"]);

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
          <ArrowLeft size={19} aria-hidden="true" />{_t("m_9ce04a10")}</a>
      </header>
      <Resource state={state}>
        {(g) => (
          <>
            <a className="back-link" href={"/u/" + g.username}>{_t("m_6e741010", {p0: g.username})}</a>
            <section className="garage-hero panel">
              <span className="eyebrow">{_t("m_088d191e")}</span>
              <h1>{g.name}</h1>
              <p>{g.description}</p>
              {g.owned && (
                <div className="actions">
                  <button onClick={() => setPick(true)}>
                    <Plus size={18} />{_t("m_d1ed73b7")}</button>
                  <button onClick={() => setCompose(true)}>
                    <Share2 size={18} />{_t("m_54a3c9c4")}</button>
                </div>
              )}
            </section>
            <label>{_t("m_a05271ff")}<input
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
                              _t("m_b9ceed09"),
                            )
                        : null
                    }
                  />
                  {!d.items.length && (
                    <section className="social-empty">
                      <Car size={44} />
                      <h2>
                        {term
                          ? _t("m_f10b8afe")
                          : g.owned
                            ? _t("m_4875e64c")
                            : _t("m_3de4bf6b")}
                      </h2>
                      {g.owned && !term && (
                        <p>{_t("m_3a548fe5")}</p>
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
                title={_t("m_fb8d2cde")}
                hint={_t("m_354a58c3")}
                maxSelection={200}
                close={() => setPick(false)}
                done={(ids) =>
                  ids.length
                    ? act(
                        () =>
                          request(api + `/spaces/${id}/members`, {
                            variantIds: ids,
                          }),
                        _t("m_af6bc470"),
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
  useHCTranslation(["common","socialprofile"]);

  const { revision } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource(
    api + `/profiles/${g.public_id}/lists?space=${g.id}&page=${page}`,
    revision,
  );
  if (page === 1 && (state.error || !state.data?.items?.length)) return null;
  return (
    <section>
      <h2>{_t("m_25ebc760")}</h2>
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
                  <small>{_t("m_c259fd0c", {p0: l.vehicles})}</small>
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
  useHCTranslation(["common","socialprofile"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource(api + "/spaces?page=" + page, revision);
  const mine = useResource(api + "/mine", revision);
  const [edit, setEdit] = useState(null);
  return (
    <section className="panel garage-manager">
      <div className="page-heading">
        <div>
          <h2>{_t("m_ac66e00f")}</h2>
          <p>{_t("m_fa0ca31b")}</p>
        </div>
        <button
          onClick={() => setEdit({ name: "", description: "", public: true })}
        >
          <Plus size={18} />{_t("m_9c8ebdef")}</button>
      </div>
      {mine.data?.username && (
        <a className="button" href={"/u/" + mine.data.username}>{_t("m_5eb57e1a")}</a>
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
                      <Settings size={16} />{_t("m_4d81c255")}</button>
                    {!s.is_default && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            confirm(
                              _t("m_f3d959f0"),
                            )
                          )
                            act(
                              () =>
                                request(
                                  api + `/spaces/${s.id}?version=${s.version}`,
                                  undefined,
                                  "DELETE",
                                ),
                              _t("m_93038c40"),
                            );
                        }}
                      >
                        <Trash2 size={16} />{_t("m_40bc51c7")}</button>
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
          title={edit.id ? _t("m_3759341f") : _t("m_9c8ebdef")}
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
                  _t("m_b79f4d26"),
                )
              )
                setEdit(null);
            }}
          >
            <label>{_t("m_58124f86")}<input
                required
                maxLength={80}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>{_t("m_3ed27d84")}<textarea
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
              />{_t("m_e226d950")}</label>
            <button className="primary" disabled={busy}>{_t("m_80a231d5")}</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
