import { getCulture } from '../locale.js';
import { t as _t } from "../locale.js";
import { LanguagePicker, useLocale as useHCTranslation } from "../i18n";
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
  (bytes / 1048576).toLocaleString(getCulture(), { maximumFractionDigits: 1 });
export default function Profile() {
  useHCTranslation(["common","profile"]);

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
          <h1>{_t("m_0b8427a5")}</h1>
          <p>{session.name}</p>
          {session.email && <small>{session.email}</small>}
          {session.admin && <p className="status-badge">{_t("m_2e1ce3ba")}</p>}
        </div>
      </div>
      <AccountStanding />
      <section className="panel"><h2>{getCulture()==="tr-TR"?"Dil":"Language"}</h2><LanguagePicker/></section>
      <div className="profile-grid">
        <section className="panel">
          <Resource state={points}>
            {(d) => (
              <span className="hot-points-badge">
                <strong>{d.total}</strong>{" "}{_t("m_45bb9cd2")}</span>
            )}
          </Resource>
          <p>{_t("m_92575f0e")}</p>
          <ConvertPoints />
          <a href="#help">{_t("m_d499714f")}</a>
          <details className="point-history">
            <summary>{_t("m_71caa06e")}</summary>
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
                          {entry.points}{" "}{_t("m_73a19653")}{" "}
                          {new Date(entry.created_at).toLocaleDateString(
                            getCulture(),
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>{_t("m_0420de3b")}</p>
                  )}
                  <div className="actions">
                    <button
                      disabled={pointPage === 1}
                      onClick={() => setPointPage((p) => p - 1)}
                    >{_t("m_181c2e7a")}</button>
                    <span>{_t("m_af10ec03", {p0: pointPage})}</span>
                    <button
                      disabled={!data.hasMore}
                      onClick={() => setPointPage((p) => p + 1)}
                    >{_t("m_74cd270d")}</button>
                  </div>
                </>
              )}
            </Resource>
          </details>
          <h2>{_t("m_2059a0db")}</h2>
          <label>{_t("m_494e229c")}<select value={theme} onChange={(e) => setTheme(e.target.value)}>
              <option value="system">{_t("m_915e43b4")}</option>
              <option value="light">{_t("m_af7076f2")}</option>
              <option value="dark">{_t("m_5e449606")}</option>
            </select>
          </label>
          <h2>{_t("m_bd4839a5")}</h2>
          <div className="stack">
            {[
              ["garage-settings", _t("m_81252655")],
              ["community", "Topluluk"],
              ["community-moderation", _t("m_364a1dfb")],
              ["lists", _t("m_9d8bad15")],
              ["stats", _t("m_d48d5222")],
              ["requests", _t("m_96df701a")],
              ["notifications", "Bildirimler"],
              ["help", _t("m_570d662f")],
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
              <a className="button" href="#admin">{_t("m_b1f42ed4")}</a>
            )}
          </div>
        </section>
        <section className="panel">
          <h2>{_t("m_ed882915")}</h2>
          <p>{_t("m_6fcdba52")}</p>
          <p>
            {session.mock
              ? _t("m_dc7dd983")
              : _t("m_8c73b449")}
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
          >{_t("m_cbd1e11b")}</button>
          <h2>{_t("m_1b9c7c4d")}</h2>
          <p>{_t("m_e3d3f2e9")}</p>
          <DeleteAccount />
          {session.developmentLogin && (
            <>
              <h3>{_t("m_deb14bed")}</h3>
              <p className="muted">{_t("m_9753c0be")}</p>
              <div className="actions">
                {[
                  ...(session.developmentProfile
                    ? [["owner", _t("m_4bddd0cc")]]
                    : []),
                  ["collector", "Koleksiyoncu"],
                  ["second", _t("m_cfed3715")],
                  ["admin", _t("m_36211850")],
                ].map(([id, t]) => (
                  <button
                    key={id}
                    disabled={busy || session.developmentProfile === id}
                    onClick={() =>
                      act(async () => {
                        await request("/development-login/" + id, {});
                        window.location.reload();
                      }, _t("m_ea18aef1"))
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
        <h2>{_t("m_2f43b85c")}</h2>
        {storage.data?.limit > 0 && (
          <p className="muted">{_t("m_d4712d68")}{" "}{megabytes(storage.data.used)} /{" "}
            {megabytes(storage.data.limit)}{" "}{_t("m_1aaf28ac")}</p>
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
                          ? _t("m_a6af6cf8")
                          : _t("m_08d0bbef")}
                      </p>
                    </div>
                    <a className="button" href={"#vehicle/" + p.variant_id}>{_t("m_44862288")}</a>
                    {p.status !== "Removed" && (
                      <button
                        disabled={busy}
                        className="danger"
                        onClick={() => {
                          if (
                            confirm(
                              _t("m_d15db56f"),
                            )
                          )
                            act(
                              () =>
                                request("/photos/" + p.id, undefined, "DELETE"),
                              _t("m_6b2c9f3c"),
                            );
                        }}
                      >{_t("m_1afa2eb0")}</button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="soft-empty">{_t("m_4d442b0a")}</p>
            )
          }
        </Resource>
      </section>
    </>
  );
}
