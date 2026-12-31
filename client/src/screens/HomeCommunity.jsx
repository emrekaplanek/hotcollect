import { getCulture } from '../locale.js';
import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React from "react";
import { MessageCircle, ArrowUpRight, Users } from "lucide-react";
import { useApp, useResource, Resource } from "../App";
import "../community.css";
import { PersonAvatar } from "./AccountMenu";
export default function HomeCommunity() {
  useHCTranslation(["common","homecommunity"]);

  const { revision } = useApp();
  const state = useResource(
    "/community/content?latest=true&pageSize=3&page=1",
    revision,
  );
  return (
    <section className="home-community" aria-labelledby="home-community-title">
      <div className="section-heading">
        <div>
          <h2 id="home-community-title">{_t("m_28e45de0")}</h2>
        </div>
        <a href="#community?tab=feed">{_t("m_f591775b")}</a>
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
                          (p.author_name || _t("m_6a99aad1")) + " profili"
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
                      {new Date(p.created_at).toLocaleDateString(getCulture(), {
                        day: "numeric",
                        month: "short",
                      })}
                    </time>
                  </header>
                  {p.has_image && (
                    <img
                      loading="lazy"
                      src={"/api/v1/community/content/" + p.id + "/image"}
                      alt={_t("m_0f9f2eec", {p0: p.title})}
                    />
                  )}
                  <a
                    className="home-community-story"
                    href={"#community?tab=topics&topic=" + p.id}
                  >
                    <h3>{p.title}</h3>
                    <p>{p.body}</p>
                    <span>
                      <MessageCircle size={16} />{_t("m_63dc6d1e")}</span>
                  </a>
                </article>
              ))}
            </div>
          ) : (
            <div className="home-community-empty">
              <Users size={30} />
              <div>
                <h3>{_t("m_03335b33")}</h3>
                <p>{_t("m_62d5e62b")}</p>
              </div>
              <a className="button" href="#community?tab=explore">{_t("m_c15fabd0")}<ArrowUpRight size={16} />
              </a>
            </div>
          )
        }
      </Resource>
    </section>
  );
}
