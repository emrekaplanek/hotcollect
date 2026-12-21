import React from "react";
import { MessageCircle, ArrowUpRight, Users } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import "../community.css";
import { PersonAvatar } from "./AccountMenu";
export default function HomeCommunity() {
  const { revision } = useApp();
  const state = useResource(
    "/community/content?latest=true&pageSize=3&page=1",
    revision,
  );
  return (
    <section className="home-community" aria-labelledby="home-community-title">
      <div className="section-heading">
        <div>
          <span className="eyebrow">AYNI TUTKUYU PAYLAŞ</span>
          <h2 id="home-community-title">Topluluktan</h2>
        </div>
        <a href="#community?tab=feed">
          Tümünü gör <ArrowUpRight size={16} />
        </a>
      </div>
      <Resource state={state}>
        {(d) =>
          d.items?.length ? (
            <div className="home-community-grid">
              {d.items.map((p) => (
                <article className="home-community-card" key={p.id}>
                  <header>
                    {p.author_username ? (
                      <a
                        className="social-avatar-link"
                        href={"/u/" + p.author_username}
                        aria-label={
                          (p.author_name || "Koleksiyoncu") + " profili"
                        }
                      >
                        <PersonAvatar
                          name={p.author_name}
                          picture={p.author_picture}
                          className="social-avatar small"
                        />
                      </a>
                    ) : (
                      <PersonAvatar
                        name={p.author_name}
                        picture={p.author_picture}
                        className="social-avatar small"
                      />
                    )}
                    {p.author_username ? (
                      <a href={"/u/" + p.author_username}>{p.author_name}</a>
                    ) : (
                      <strong>{p.author_name || "Koleksiyoncu"}</strong>
                    )}
                    <time dateTime={p.created_at}>
                      {new Date(p.created_at).toLocaleDateString("tr-TR", {
                        day: "numeric",
                        month: "short",
                      })}
                    </time>
                  </header>
                  {p.has_image && (
                    <img
                      loading="lazy"
                      src={"/api/v1/community/content/" + p.id + "/image"}
                      alt={p.title + " paylaşım fotoğrafı"}
                    />
                  )}
                  <a
                    className="home-community-story"
                    href={"#community?tab=topics&topic=" + p.id}
                  >
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                    <span>
                      <MessageCircle size={16} />
                      Sohbete katıl <ArrowUpRight size={16} />
                    </span>
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <div className="home-community-empty">
              <Users size={30} />
              <div>
                <h3>Koleksiyon hikâyeleri burada buluşacak.</h3>
                <p>Garajları keşfet veya kendi hikâyeni paylaş.</p>
              </div>
              <a className="button" href="#community?tab=explore">
                Topluluğu keşfet <ArrowUpRight size={16} />
              </a>
            </div>
          )
        }
      </Resource>
    </section>
  );
}
