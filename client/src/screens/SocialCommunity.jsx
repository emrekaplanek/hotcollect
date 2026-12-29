import React, { useEffect, useState } from "react";
import {
  Users,
  Search,
  Compass,
  MessageCircle,
  Heart,
  ArrowUpRight,
  Plus,
  Car,
  Layers,
  ShieldCheck,
  Rss,
  Bookmark,
  Settings,
} from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import PostComposer from "./PostComposer";
import { PersonAvatar } from "./AccountMenu";
import { request } from "../lib";
import "../community.css";
const sorts = [
  ["popular", "En beğenilen"],
  ["week", "Bu hafta"],
  ["month", "Bu ay"],
  ["new", "Yeni garajlar"],
  ["fresh", "Yeni keşifler"],
  ["size", "Koleksiyon büyüklüğü"],
  ["rare", "Nadir araçlar"],
  ["spending", "Kayıtlı alış toplamı"],
];
function navigation() {
  const p = new URLSearchParams(location.hash.split("?")[1] || "");
  // "mine" moved to the profile's Paylaşımlar tab.
  const tab = p.get("tab");
  return {
    tab: !tab || tab === "mine" ? "feed" : tab,
    topic: p.get("topic") || "",
  };
}
function Avatar({ name, picture, small = false }) {
  return (
    <PersonAvatar
      name={name}
      picture={picture}
      className={"social-avatar" + (small ? " small" : "")}
      fallback={<Car size={20} />}
    />
  );
}
function PageControls({ page, setPage, more }) {
  return (
    <div className="social-pagination">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>
        Önceki
      </button>
      <small>Sayfa {page}</small>
      <button disabled={!more} onClick={() => setPage(page + 1)}>
        Sonraki
      </button>
    </div>
  );
}
export function GarageCard({ garage: g, currency }) {
  return (
    <a className="social-garage-card" href={"/u/" + g.username}>
      <div className="social-garage-cover">
        <Car size={66} strokeWidth={1} aria-hidden="true" />
        <span>HOTCOLLECT GARAJI</span>
      </div>
      <div className="social-garage-content">
        <Avatar name={g.display_name} picture={g.picture} />
        <h3>{g.display_name}</h3>
        <small className="social-handle">@{g.username}</small>
        {g.bio && <p className="social-card-bio">{g.bio}</p>}
        {g.featured?.length > 0 && (
          <div className="social-preview-strip">
            {g.featured.map((v) =>
              v.photo_id ? (
                <img
                  key={v.variant_id}
                  loading="lazy"
                  src={"/api/v1/community/photos/" + v.photo_id}
                  alt={v.title}
                />
              ) : (
                <span key={v.variant_id} title={v.title}>
                  <Car size={22} />
                  <small>{v.title}</small>
                </span>
              ),
            )}
          </div>
        )}
        <div className="social-garage-metrics">
          <span>
            <Heart size={15} />
            {g.votes || 0} beğeni
          </span>
          {g.variants != null && (
            <span>
              <Layers size={15} />
              {g.variants} varyant
            </span>
          )}
        </div>
        {g.spending != null && (
          <small>
            Kayıtlı alış: {g.spending} {currency} · kullanıcı beyanı
          </small>
        )}
        <span className="social-visit">
          Profili keşfet <ArrowUpRight size={16} />
        </span>
      </div>
    </a>
  );
}
const postTypes = {
  Update: "Koleksiyon hikâyesi",
  Vehicle: "Yeni araç",
  Showcase: "Vitrin",
  Question: "Soru",
  Guide: "Rehber",
};
export function TopicCard({ post, open }) {
  const { session, act, busy } = useApp();
  return (
    <article className="social-post">
      <header>
        {post.author_username ? (
          <a
            className="social-avatar-link"
            href={"/u/" + post.author_username}
            aria-label={(post.author_name || "Koleksiyoncu") + " profili"}
          >
            <Avatar name={post.author_name} picture={post.author_picture} />
          </a>
        ) : (
          <Avatar name={post.author_name} picture={post.author_picture} />
        )}
        <div>
          {post.author_username ? (
            <a className="social-author" href={"/u/" + post.author_username}>
              {post.author_name}
            </a>
          ) : (
            <strong>{post.author_name || "Koleksiyoncu"}</strong>
          )}
          <small>
            {new Date(post.created_at).toLocaleString("tr-TR", {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </small>
        </div>
        <span className="social-type">
          {postTypes[post.post_type] || "Konu"}
        </span>
      </header>
      <h3>{post.title}</h3>
      <p className="social-post-body">{post.body}</p>
      {post.has_image && (
        <img
          className="social-post-image"
          loading="lazy"
          src={"/api/v1/community/content/" + post.id + "/image"}
          alt={post.title + " paylaşım fotoğrafı"}
        />
      )}
      <div className="actions social-post-links">
        {post.variant_id && (
          <a href={"/#vehicle/" + post.variant_id}>
            {post.vehicle_title || "Aracı incele"} →
          </a>
        )}
        {post.space_id && (
          <a href={"/garaj/" + post.space_id}>Garajı incele →</a>
        )}
        {post.list_id && post.author_username && (
          <a href={"/u/" + post.author_username + "?list=" + post.list_id}>
            Listeyi incele →
          </a>
        )}
      </div>
      <footer>
        <button
          aria-pressed={!!post.liked}
          disabled={busy}
          onClick={() =>
            session.authenticated
              ? act(
                  () =>
                    request(
                      "/community/content/" + post.id + "/like",
                      { active: !post.liked },
                      "PUT",
                    ),
                  post.liked ? "Beğeni geri alındı." : "Beğenildi.",
                )
              : location.assign(
                  "/auth/google?returnUrl=" +
                    encodeURIComponent(location.pathname + location.hash),
                )
          }
        >
          <Heart size={18} />
          {post.likes || 0} beğeni
        </button>
        <button onClick={() => open(post.id)}>
          <MessageCircle size={18} />
          Sohbete katıl
        </button>
      </footer>
    </article>
  );
}
export default function SocialCommunity({ Forum, MyContent }) {
  const { session, revision, mine } = useApp();
  const initial = navigation();
  const [tab, setTab] = useState(initial.tab);
  const [compose, setCompose] = useState(false);
  const [topic, setTopic] = useState(initial.topic);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [sort, setSort] = useState("popular");
  const [discoveryKind, setDiscoveryKind] = useState("people");
  const [currency, setCurrency] = useState("TRY");
  const [page, setPage] = useState(1);
  const change = (next, id = "") => {
    setTab(next);
    setTopic(id);
    setPage(1);
    history.replaceState(
      history.state,
      "",
      "#community?" +
        new URLSearchParams({ tab: next, ...(id ? { topic: id } : {}) }),
    );
  };
  useEffect(() => {
    const f = () => {
      const n = navigation();
      setTab(n.tab);
      setTopic(n.topic);
      setPage(1);
    };
    addEventListener("hashchange", f);
    return () => removeEventListener("hashchange", f);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const members = useResource(
    "/community/explore?" +
      new URLSearchParams({
        q: term,
        sort,
        currency,
        page: tab === "explore" ? page : 1,
      }),
    revision,
  );
  const posts = useResource(
    "/community/content?latest=true&page=" + (tab === "feed" ? page : 1),
    revision,
  );
  const following = useResource(
    session.authenticated && tab === "following"
      ? "/community/content?following=true&latest=true&page=" + page
      : "/community/categories",
    revision,
  );
  const discovery = useResource(
    tab === "explore" && discoveryKind !== "people"
      ? "/community/discover?" +
          new URLSearchParams({ kind: discoveryKind, q: term, page })
      : "/community/categories",
    revision,
  );
  const suggestions =
    members.data?.items
      ?.filter((g) => g.public_id !== session.publicId)
      .slice(0, 4) || [];
  const own = members.data?.items?.find(
    (g) => g.public_id === session.publicId,
  );
  const tabs = [
    ["feed", "Akış", Rss],
    ["following", "Takip Ettiklerin", Heart],
    ["explore", "Keşfet", Compass],
    ["topics", "Konular", MessageCircle],
  ].filter(([id]) => session.authenticated || id !== "following");
  return (
    <div className="social-community">
      {compose && <PostComposer close={() => setCompose(false)} />}
      <header className="social-header">
        <div>
          <span className="eyebrow">AYNI TUTKU, FARKLI GARAJLAR</span>
          <h1>Topluluk</h1>
          <p>Koleksiyonlarını keşfet, hikâyelere katıl.</p>
        </div>
      </header>
      <div className="social-tabbar">
        <nav className="social-tabs" aria-label="Topluluk bölümleri">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                if (id !== "explore") {
                  setQ("");
                  setTerm("");
                }
                change(id);
              }}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>
        <label className="social-search">
          <Search size={20} aria-hidden="true" />
          <span className="sr-only">Toplulukta ara</span>
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              if (e.target.value.trim()) change("explore");
            }}
            placeholder="@kullanıcı, koleksiyoncu veya garaj ara"
          />
        </label>
      </div>
      <div className="social-layout">
        <div className="social-timeline">
          {session.authenticated && (tab === "feed" || tab === "topics") && (
            <section className="social-composer">
              <Avatar
                name={mine?.display_name || session.name}
                picture={session.picture}
              />
              <button onClick={() => setCompose(true)}>
                Koleksiyon dünyasında neler var?
              </button>
              <div>
                <button
                  className="share-primary"
                  onClick={() => setCompose(true)}
                >
                  <MessageCircle size={17} />
                  Paylaşım oluştur
                </button>
              </div>
            </section>
          )}
          {tab === "feed" && (
            <>
              <div className="social-section-heading">
                <h2>Koleksiyoncuların gündemi</h2>
                <span>En yeni paylaşımlar</span>
              </div>
              <Resource state={posts}>
                {(d) => (
                  <>
                    {d.items?.length ? (
                      d.items.map((post) => (
                        <TopicCard
                          key={post.id}
                          post={post}
                          open={(id) => change("topics", id)}
                        />
                      ))
                    ) : (
                      <section className="social-empty">
                        <div className="social-empty-icon">
                          <MessageCircle size={36} />
                        </div>
                        <h2>İlk sohbet burada başlasın.</h2>
                        <p>
                          Yeni bulduğun bir aracı, tamamladığın bir seriyi veya
                          koleksiyon hikâyeni konuşalım.
                        </p>
                        {session.authenticated && (
                          <button
                            className="primary"
                            onClick={() => setCompose(true)}
                          >
                            <Plus size={18} />
                            İlk paylaşımı oluştur
                          </button>
                        )}
                      </section>
                    )}
                    <PageControls
                      page={page}
                      setPage={setPage}
                      more={d.hasMore}
                    />
                  </>
                )}
              </Resource>
            </>
          )}
          {tab === "following" && (
            <>
              <div className="social-section-heading">
                <h2>Takip ettiğin insanların paylaşımları</h2>
                <span>Takip ettiğin koleksiyoncular</span>
              </div>
              <Resource state={following}>
                {(d) => (
                  <>
                    {d.items?.length ? (
                      d.items.map((e) => (
                        <TopicCard
                          key={e.id}
                          post={e}
                          open={(id) => change("topics", id)}
                        />
                      ))
                    ) : (
                      <section className="social-empty">
                        <div className="social-empty-icon">
                          <Users size={36} />
                        </div>
                        <h2>Akışını koleksiyoncularla doldur.</h2>
                        <p>
                          Koleksiyoncuları takip et; paylaştıkları hikâyeleri
                          burada gör.
                        </p>
                        <button
                          className="primary"
                          onClick={() => change("explore")}
                        >
                          Koleksiyoncuları keşfet <Compass size={18} />
                        </button>
                      </section>
                    )}
                    <PageControls
                      page={page}
                      setPage={setPage}
                      more={d.hasMore}
                    />
                  </>
                )}
              </Resource>
            </>
          )}
          {tab === "explore" && (
            <>
              <div className="social-section-heading">
                <div>
                  <h2>
                    {term ? "Arama sonuçları" : "Koleksiyon dünyasını keşfet"}
                  </h2>
                  <small>
                    Kullanıcı adı, görünen ad veya garaj adıyla bul.
                  </small>
                </div>
                {discoveryKind === "people" && (
                  <label className="social-sort">
                    <span className="sr-only">Garajları sırala</span>
                    <select
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value);
                        setPage(1);
                      }}
                    >
                      {sorts.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <nav className="social-discovery-tabs" aria-label="Keşif türü">
                {[
                  ["people", "Koleksiyoncular"],
                  ["spaces", "Garajlar"],
                  ["lists", "Listeler"],
                ].map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={discoveryKind === id}
                    onClick={() => {
                      setDiscoveryKind(id);
                      setPage(1);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </nav>
              {discoveryKind === "people" && sort === "spending" && (
                <label>
                  Para birimi
                  <select
                    value={currency}
                    onChange={(e) => {
                      setCurrency(e.target.value);
                      setPage(1);
                    }}
                  >
                    {["TRY", "USD", "EUR", "GBP"].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
              <Resource
                state={discoveryKind === "people" ? members : discovery}
              >
                {(d) => (
                  <>
                    {d.items?.length ? (
                      <div className="social-member-grid">
                        {d.items.map((g) =>
                          discoveryKind === "people" ? (
                            <GarageCard
                              garage={g}
                              key={g.public_id}
                              currency={currency}
                            />
                          ) : (
                            <a
                              className="discovery-showcase panel"
                              key={g.id}
                              href={
                                discoveryKind === "spaces"
                                  ? "/garaj/" + g.id
                                  : "/u/" + g.username + "?list=" + g.id
                              }
                            >
                              <span className="discovery-showcase-art">
                                {discoveryKind === "spaces" ? (
                                  <Car size={56} strokeWidth={1} />
                                ) : (
                                  <Layers size={48} strokeWidth={1} />
                                )}
                              </span>
                              <small>
                                @{g.username} · {g.display_name}
                              </small>
                              <h3>{g.name}</h3>
                              <p>{g.description}</p>
                              <strong>{g.vehicles} araç</strong>
                              <span>
                                {discoveryKind === "spaces"
                                  ? "Garaja göz at"
                                  : "Listeyi keşfet"}{" "}
                                ↗
                              </span>
                            </a>
                          ),
                        )}
                      </div>
                    ) : (
                      <section className="social-empty">
                        <Search size={34} />
                        <h2>Bu görünümde sonuç bulunamadı.</h2>
                        <p>
                          Farklı bir kullanıcı adı veya garaj adı
                          deneyebilirsin.
                        </p>
                      </section>
                    )}
                    <PageControls
                      page={page}
                      setPage={setPage}
                      more={d.hasMore}
                    />
                  </>
                )}
              </Resource>
            </>
          )}
          {tab === "topics" && <Forum key={topic || "all-topics"} />}
        </div>
        <aside className="social-rail">
          <section className="social-rail-card social-profile-card">
            <div className="social-profile-top">
              <Avatar
                name={mine?.display_name || own?.display_name || "Koleksiyoncu"}
                picture={session.authenticated ? session.picture : null}
              />
              <div>
                <h2>
                  {session.authenticated ? "Senin profilin" : "Sen de katıl"}
                </h2>
                <small>Koleksiyonunun sosyal yüzü</small>
              </div>
            </div>
            <p>
              {session.authenticated
                ? "Profilini düzenle, vitrindeki araçlarını seç ve koleksiyoncularla buluş."
                : "Giriş yaparak kendi garajını oluştur ve koleksiyoncularla buluş."}
            </p>
            <a
              className="button"
              href={
                session.authenticated
                  ? "#profile"
                  : "/auth/google?returnUrl=" +
                    encodeURIComponent("/#community")
              }
            >
              <Settings size={16} />
              {session.authenticated ? "Profilimi düzenle" : "Topluluğa katıl"}
            </a>
          </section>
          <section className="social-rail-card">
            <header>
              <h2>Koleksiyoncular</h2>
              <button
                onClick={() => change("explore")}
                aria-label="Tüm koleksiyoncuları gör"
              >
                <ArrowUpRight size={18} />
              </button>
            </header>
            {suggestions.length ? (
              suggestions.map((g) => (
                <a
                  className="social-person"
                  href={"/u/" + g.username}
                  key={g.public_id}
                >
                  <Avatar small name={g.display_name} picture={g.picture} />
                  <span>
                    <strong>{g.display_name}</strong>
                    <small>@{g.username}</small>
                  </span>
                  <ArrowUpRight size={15} />
                </a>
              ))
            ) : (
              <div className="social-rail-empty">
                <Users size={26} />
                <p>Yeni koleksiyoncular katıldıkça burada keşfedebilirsin.</p>
              </div>
            )}
          </section>
          <section className="social-rail-card social-guidelines">
            <ShieldCheck size={22} />
            <h2>Ortak tutkuya saygı.</h2>
            <p>
              Hikâyeni paylaş, kişisel bilgileri koru. Metin paylaşımları hemen,
              fotoğraflılar incelendikten sonra yayımlanır; uygunsuz içerik
              otomatik engellenir, şikâyet edilenleri moderatörler inceler.
            </p>
            <a href="#help">
              Topluluk ve gizlilik rehberi <ArrowUpRight size={14} />
            </a>
          </section>
        </aside>
      </div>
    </div>
  );
}
