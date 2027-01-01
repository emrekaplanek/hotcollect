import { getCulture } from '../locale.js';
import { t as _t, ui as _ui } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { lazy, Suspense, useEffect, useState } from "react";
import { useApp, useResource, Resource } from "../App";
import AdminBack from "./AdminBack";
import { request, details } from "../lib";
import { Modal, Skeleton } from "../components";
import "../community.css";
import SocialCommunity from "./SocialCommunity";
import { GarageManager } from "./SocialProfile";
import { PersonAvatar } from "./AccountMenu";
import { RulesAcceptance, useRules } from "./RulesAcceptance";
const path = "/community";
const CollectionListPicker = lazy(() => import("./CollectionListPicker"));
function Pages({ page, setPage, more }) {
  useHCTranslation(["common","community"]);

  if(page===1 && !more)return null;
  return (
    <div className="actions">
      <button disabled={page === 1} onClick={() => setPage(page - 1)}>{_t("m_2037d289")}</button>
      <span>{_t("m_af10ec03", {p0: page})}</span>
      <button disabled={!more} onClick={() => setPage(page + 1)}>{_t("m_c2bc7132")}</button>
    </div>
  );
}
export async function shareGarage(url, notify) {
  try {
    if (navigator.share)
      await navigator.share({ title: _t("m_93cd18a1"), url });
    else {
      await navigator.clipboard.writeText(url);
      notify(_t("m_1f342559"));
    }
  } catch (e) {
    if (e.name !== "AbortError")
      notify(_t("m_e1967003"));
  }
}
export function GarageSettings() {
  useHCTranslation(["common","community"]);

  return (
    <>
      <div className="page-heading">
        <div>
          <a className="back-link" href="#collection">{_t("m_8cc43de3")}</a>
          <h1>{_t("m_81252655")}</h1>
        </div>
        <a href="#profile">{_t("m_7e8c3cb1")}</a>
      </div>
      <GarageManager />
    </>
  );
}
// Profile, visibility, sharing, notifications and list sharing: shown on "Ayarlarım".
export function ProfileSettings() {
  useHCTranslation(["common","community"]);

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
  useHCTranslation(["common","community"]);

  const [form, set] = useState({
    username: data.username || "",
    slug: data.slug || "",
    displayName: data.display_name || "",
    name: data.name || _t("m_ba4834ec"),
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
            _t("m_81112728"),
          );
        }}
      >
        <h2>{_t("m_eaefeddc")}</h2>
        <p>{_t("m_2b559262")}</p>
        {Object.entries({
          displayName: _t("m_c66a0ce4"),
          bio: _t("m_778f5406"),
          tags: _t("m_94b31695"),
        }).map(([k, label]) => (
          <label key={k}>
            {_ui(label)}
            <input
              required={k !== "bio" && k !== "tags"}
              maxLength={k === "bio" ? 500 : k === "tags" ? 160 : 60}
              value={form[k]}
              onChange={(e) => set({ ...form, [k]: e.target.value })}
            />
          </label>
        ))}
        <details open>
          <summary>{_t("m_0de3af11")}</summary>
          <label>{_t("m_d474d015")}<input
              value={form.username}
              maxLength={40}
              onChange={(e) => set({ ...form, username: e.target.value })}
            />
            <small>{_t("m_12817b3a")}</small>
          </label>
        </details>
        <fieldset className="privacy-visibility">
          <legend>{_t("m_60878359")}</legend>
          <div>
            {[
              [
                true,
                _t("m_72f08188"),
                _t("m_38a91f0f"),
              ],
              [
                false,
                _t("m_406ad718"),
                _t("m_3aa864dd"),
              ],
            ].map(([value, title, hint]) => (
              <button
                type="button"
                key={String(value)}
                aria-pressed={form.public === value}
                onClick={() => set({ ...form, public: value })}
              >
                <strong>{title}</strong>
                <small>{_ui(hint)}</small>
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset className="privacy-preferences">
          <legend>{_t("m_fd4a9ffa")}</legend>
          <div className="privacy-option-grid">
            {Object.entries({
              showCollection: _t("m_0778dbe2"),
              showLists: _t("m_31e42b8e"),
            }).map(([key, label]) => (
              <label className="privacy-option" key={key}>
                <span>{_ui(label)}</span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={_ui(label)}
                  checked={form[key]}
                  onChange={(e) => set({ ...form, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <small>{_t("m_a3b0fac1")}</small>
        </fieldset>
        <fieldset className="privacy-preferences">
          <legend>{_t("m_6a2ae5c6")}</legend>
          <div className="privacy-option-grid">
            {Object.entries({
              shareCollection: _t("m_cda94075"),
              searchVisible: _t("m_285cde22"),
            }).map(([key, label]) => (
              <label className="privacy-option" key={key}>
                <span>{_ui(label)}</span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={_ui(label)}
                  checked={form[key]}
                  disabled={!form.public}
                  onChange={(e) => set({ ...form, [key]: e.target.checked })}
                />
              </label>
            ))}
          </div>
          <small>{_t("m_227a1271")}</small>
          {data.public && data.share_collection && (
            <a href={"/tr/collectors/" + data.username}>{_t("m_051c3f56")}</a>
          )}
        </fieldset>
        <fieldset className="privacy-preferences">
          <legend>{_t("m_19a75464")}</legend>
          <div className="privacy-option-grid">
            {Object.entries(fields).map(([key, label]) => (
              <label className="privacy-option" key={key}>
                <span>{_ui(label)}</span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={_ui(label)}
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
          <summary>{_t("m_a744d4a9")}</summary>
          <div className="privacy-option-grid">
            {Object.entries({
              social: _t("m_4c78ce2f"),
              responses: _t("m_f9e8ef44"),
              moderation: _t("m_c2ea20fd"),
              account: _t("m_b27b38ae"),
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
        <button type="button" onClick={() => setPicking(true)}>{_t("m_cb481b63", {p0: " ", p1: ids.split(",").filter((x) => x.trim()).length})}</button>
        <div className="actions">
          <button type="button" onClick={() => setPreview(true)}>{_t("m_480ddda5")}</button>
          <button className="primary" disabled={busy}>{_t("m_060e5be2")}</button>
        </div>
      </form>
      {data.public && (
        <section className="panel">
          <label>{_t("m_4bab385c")}<input readOnly value={location.origin + "/u/" + data.username} />
          </label>
          <div className="actions">
            <button
              onClick={() =>
                shareGarage(location.origin + "/u/" + data.username, notify)
              }
            >{_t("m_2938f2ed")}</button>
            <a className="button" href={"/u/" + data.username}>{_t("m_28529d6a")}</a>
          </div>
        </section>
      )}
      <BlockedAccounts />
      <section className="panel">
        <h2>{_t("m_5e41f1b7")}</h2>
        <p>{_t("m_5d157c8d")}</p>
        <div className="list-share-rows">
          {lists.map((l) => {
            const shared = data.public_lists?.find((x) => x.id === l.id);
            const isPublic = listPublic[l.id] ?? Boolean(shared?.public);
            return (
              <div className="list-share-row" key={l.id}>
                <span className="list-share-name">
                  <strong>{l.name}</strong>
                  <small>{isPublic ? _t("m_72f08188") : _t("m_406ad718")}</small>
                </span>
                <select
                  aria-label={_t("m_742068ef", {p0: l.name})}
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
                        _t("m_8a5539b6"),
                      )
                    )
                      setListSpace({ ...listSpace, [l.id]: value });
                  }}
                >
                  <option value="">{_t("m_3d00c8ee")}</option>
                  {spaces.data?.items?.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={_t("m_90aabb6e", {p0: l.name})}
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
                        value ? _t("m_9dd033cb") : _t("m_eecaf179"),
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
          title={_t("m_b072776c")}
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
                <li key={k}>{_ui(label)}</li>
              ))}
          </ul>
          <p>{_t("m_d80119cf")}</p>
        </Modal>
      )}
    </>
  );
}
export default function Community() {
  useHCTranslation(["common","community"]);

  return <SocialCommunity Forum={Forum} MyContent={MyContent} />;
}
export function Forum({ garage = null, owned = false }) {
  useHCTranslation(["common","community"]);

  const { session, revision, act, busy } = useApp();
  const [category, setCategory] = useState("");
  const [parent, setParent] = useState(
    new URLSearchParams(location.hash.split("?")[1] || "").get("topic") || null,
  );
  const [page, setPage] = useState(1);
  const [body, setBody] = useState("");
  const rules = useRules();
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
      <h2>{garage ? _t("m_0c054b28") : "Konular"}</h2>
      {!garage && (
        <label>{_t("m_81ea5329")}<select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              openThread(null);
            }}
          >
            <option value="">{_t("m_fb6d3f23")}</option>
            {cats.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {" "}{c.archived ? _t("m_66133375") : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {parent && (
        <button onClick={() => openThread(null)}>
          ← {garage ? _t("m_d56e3a97") : _t("m_3af7325a")}
        </button>
      )}
      <Resource state={state}>
        {(d) => (
          <>
            {d.items.length === 0 && (
              <p>
                {parent
                  ? _t("m_7b7fab2c")
                  : garage
                    ? _t("m_00b47b1b")
                    : _t("m_33764185")}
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
                    {new Date(c.created_at).toLocaleDateString(getCulture())}
                  </small>
                </div>
                {c.title && <h3>{c.title}</h3>}
                <p>{c.body}</p>
                {c.has_image && (
                  <img
                    className="social-post-image"
                    src={"/api/v1/community/content/" + c.id + "/image"}
                    alt={_t("m_54954d5e")}
                    loading="lazy"
                  />
                )}
                <div className="actions">
                  {c.kind !== "Reply" && c.id !== parent && !c.locked && (
                    <button onClick={() => openThread(c.id)}>{_t("m_520f9f7d")}</button>
                  )}
                  {c.locked && <span>{_t("m_06e71ba9")}</span>}
                  {session.authenticated && (
                    <button
                      onClick={() => {
                        setReport(c);
                        setReason("");
                      }}
                    >{_t("m_fefb225a")}</button>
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
                  rulesAccepted: rules.accepted,
                  ...(parent ? { parent } : { garage }),
                }),
              parent ? _t("m_8b05c46c") : _t("m_cdaf8f3d"),
            );
            if (ok) setBody("");
          }}
        >
          <h3>{parent ? _t("m_ed97e96e") : _t("m_535e2403")}</h3>
          <label>{_t("m_8b3d7a8a")}<textarea
              required
              maxLength={3000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <small>
            {body.length}{_t("m_023b5007")}</small>
          <RulesAcceptance rules={rules} />
          <button disabled={busy || !rules.accepted || !body.trim()} className="primary">{_t("m_5228efad")}</button>
        </form>
      ) : (
        <p>
          {parent ? _t("m_b6e24836") : "Yorum"}{" "}{_t("m_bd9a6af9")}{" "}
          <a
            href={
              "/auth/google?returnUrl=" +
              encodeURIComponent(
                location.pathname + location.search + location.hash,
              )
            }
          >{_t("m_7449a7cf")}</a>
          .
        </p>
      )}
      {report && (
        <Modal title={_t("m_1c8ba78a")} close={() => setReport(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await act(
                  () =>
                    request(path + "/content/" + report.id + "/reports", {
                      reason,
                    }),
                  _t("m_a47c029f"),
                )
              )
                setReport(null);
            }}
          >
            <label>{_t("m_0bfd00e9")}<textarea
                required
                maxLength={1000}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <button disabled={busy}>{_t("m_5228efad")}</button>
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
  useHCTranslation(["common","community"]);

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
            {items.length === 0 && <p>{_t("m_67c4f1b6")}</p>}
            {items.map((c) => (
              <article className="panel" key={c.id}>
                <h3>{c.title || kinds[c.kind] || _t("m_c78299c5")}</h3>
                <p className="community-text">{c.body}</p>
                {c.has_image && (
                  <img
                    className="social-post-image"
                    src={"/api/v1/community/content/" + c.id + "/image"}
                    alt={_t("m_5a088749")}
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
                  >{_t("m_4d81c255")}</button>
                  <button
                    disabled={busy || c.status === "Removed"}
                    onClick={() =>
                      confirm(
                        _t("m_d4004023"),
                      ) &&
                      act(
                        () =>
                          request(
                            path + "/content/" + c.id + "?version=" + c.version,
                            undefined,
                            "DELETE",
                          ),
                        _t("m_31e3e4fd"),
                      )
                    }
                  >{_t("m_40bc51c7")}</button>
                  {["Rejected", "Removed"].includes(c.status) && c.reason && (
                    <button
                      onClick={() => {
                        setAppeal(c);
                        setMessage("");
                      }}
                    >{_t("m_c7b8be0b")}</button>
                  )}
                </div>
                {c.appeals?.map((a) => (
                  <p key={a.id}>
                    {details(
                      a.status === "Pending"
                        ? _t("m_f3554e37")
                        : _t("m_bdd0353e"),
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
        <Modal title={_t("m_bfbb727e")} close={() => setEdit(null)}>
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
                    ? _t("m_5fc5a1c1")
                    : _t("m_b13c8dfb"),
                )
              )
                setEdit(null);
            }}
          >
            {edit.kind === "Topic" && (
              <label>{_t("m_cf304c33")}<input
                  required
                  value={edit.title}
                  maxLength={120}
                  onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                />
              </label>
            )}
            <label>{_t("m_8b3d7a8a")}<textarea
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
                />{_t("m_3cbdbe49")}</label>
            )}
            {(edit.status === "Rejected" || edit.status === "Removed") && (
              <p>{_t("m_7dc68193")}</p>
            )}
            <button disabled={busy}>{_t("m_80a231d5")}</button>
          </form>
        </Modal>
      )}
      {appeal && (
        <Modal title={_t("m_ec4845d4")} close={() => setAppeal(null)}>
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
                  _t("m_7b3a54b6"),
                )
              )
                setAppeal(null);
            }}
          >
            <p>{appeal.reason}</p>
            <label>{_t("m_3ed27d84")}<textarea
                required
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </label>
            <button disabled={busy}>{_t("m_5228efad")}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function CommunityModeration() {
  useHCTranslation(["common","community"]);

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
      <h1>{_t("m_364a1dfb")}</h1>
      <ContentAppeals />
      {(session.owner || session.permissions?.includes("CommunityManage")) && (
        <CategoryEditor />
      )}
      <label>{_t("m_27c7e486")}<select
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
            {items.length === 0 && <p>{_t("m_d5be7009")}</p>}
            {items.map((c) => (
              <article className="panel community-text" key={c.id}>
                <small>{_t("m_baa8d021", {p0: c.display_name, p1: c.version, p2: c.reports})}</small>
                <h2>{c.title || kinds[c.kind] || _t("m_c78299c5")}</h2>
                <p>{c.body}</p>
                {c.has_image && (
                  <img
                    className="social-post-image"
                    src={"/api/v1/community/content/" + c.id + "/image"}
                    alt={_t("m_54954d5e")}
                    loading="lazy"
                  />
                )}
                <button
                  onClick={() => {
                    setChosen(c);
                    setReason("");
                  }}
                >{_t("m_e78a3414")}</button>
              </article>
            ))}
            <Pages page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen && (
        <Modal title={_t("m_d8d744f2")} close={() => setChosen(null)}>
          <p>{chosen.body}</p>
          {chosen.has_image && (
            <>
              <img
                className="social-post-image"
                src={"/api/v1/community/content/" + chosen.id + "/image"}
                alt={_t("m_1bd3442c")}
              />
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!chosen.photoReviewed}
                  onChange={(e) =>
                    setChosen({ ...chosen, photoReviewed: e.target.checked })
                  }
                />{_t("m_bbf2d772")}</label>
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
                    _t("m_2662287a"),
                  )
                )
                  setChosen(null);
              }}
            >{_t("m_ca281bf8")}</button>
          )}
          <label>{_t("m_0bfd00e9")}<textarea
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
                      _t("m_c4ff4b02"),
                    )
                  )
                    setChosen(null);
                }}
              >
                {
                  {
                    Published: _t("m_a1dc0053"),
                    Rejected: _t("m_03619c19"),
                    Removed: _t("m_2a243d1e"),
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
                    _t("m_506c1655"),
                  )
                )
                  setChosen(null);
              }}
            >
              {chosen.locked ? _t("m_42f60e13") : "Kilitle"}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}

export function CommunityNotices() {
  useHCTranslation(["common","community"]);

  const { revision, act } = useApp();
  const [page, setPage] = useState(1);
  const state = useResource("/community/notices?page=" + page, revision);
  return (
    <section className="panel">
      <h2>{_t("m_91da2721")}</h2>
      <Resource state={state}>
        {(data) => {
          const items = Array.isArray(data) ? data : data.items || [];
          return (
            <>
              {items.length === 0 ? (
                <p>{_t("m_ea5c79f6")}</p>
              ) : (
                <>
                  {items.some((n) => !n.read_at) && (
                    <button
                      onClick={() =>
                        act(
                          () => request("/community/notices/read", {}, "PUT"),
                          _t("m_515c75ff"),
                        )
                      }
                    >{_t("m_c8af52dd")}</button>
                  )}
                  {items.map((n) => (
                    <article
                      className={
                        "community-notice" + (n.read_at ? "" : " unread")
                      }
                      key={n.id}
                    >
                      <small>
                        {!n.read_at && <strong>{_t("m_9e16261b")}</strong>}
                        {" "}{new Date(n.created_at).toLocaleString(getCulture())}
                      </small>
                      <p>{n.message}</p>
                      <a
                        className="button"
                        href={n.destination || "#community"}
                      >{_t("m_76652113")}</a>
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
  useHCTranslation(["common","community"]);

  const state = useResource(path + "/moderation/" + id);
  return (
    <details>
      <summary>{_t("m_23c7ba4b")}</summary>
      <Resource state={state}>
        {(d) => (
          <>
            {d.reports.map((r) => (
              <p key={r.id}>{_t("m_f6769c23", {p0: r.reason})}</p>
            ))}
            {d.history.map((h, i) => (
              <p key={i}>{_t("m_d39b9693")}{" "}{h.version} ·{" "}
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
  useHCTranslation(["common","community"]);

  const { revision, act, busy } = useApp();
  const [page, setPage] = useState(1);
  const [chosen, setChosen] = useState(null);
  const [resolution, setResolution] = useState("");
  const state = useResource(path + "/content-appeals?page=" + page, revision);
  return (
    <details className="panel content-appeals">
      <summary>{_t("m_1c499ef2")}</summary>
      <Resource state={state}>
        {(items) => (
          <>
            {items.length === 0 && <p>{_t("m_6d42b850")}</p>}
            {items.map((a) => (
              <article key={a.id}>
                <h3>{a.title || _t("m_c78299c5")}</h3>
                <p>{a.body}</p>
                <p>{_t("m_6311c2b0", {p0: a.reason})}</p>
                <p>{_t("m_9101cf4f", {p0: a.message})}</p>
                <button
                  onClick={() => {
                    setChosen(a);
                    setResolution("");
                  }}
                >{_t("m_a6d3b909")}</button>
              </article>
            ))}
            <Pages page={page} setPage={setPage} more={items.length === 24} />
          </>
        )}
      </Resource>
      {chosen && (
        <Modal title={_t("m_43352ffe")} close={() => setChosen(null)}>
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
                  _t("m_a21771b0"),
                )
              )
                setChosen(null);
            }}
          >
            <label>{_t("m_11d065dc")}<textarea
                required
                maxLength={1000}
                value={resolution}
                onChange={(e) => setResolution(e.target.value)}
              />
            </label>
            <p>{_t("m_9cb25882")}</p>
            <button disabled={busy}>{_t("m_80a231d5")}</button>
          </form>
        </Modal>
      )}
    </details>
  );
}
function CategoryEditor() {
  useHCTranslation(["common","community"]);

  const { revision, act, busy } = useApp();
  const state = useResource(path + "/categories", revision);
  const [edit, setEdit] = useState(null);
  return (
    <details className="panel">
      <summary>{_t("m_b3064828")}</summary>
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
      >{_t("m_ddca268e")}</button>
      <Resource state={state}>
        {(items) =>
          items.map((c) => (
            <div className="community-list-row" key={c.id}>
              <span>
                {c.name}
                {" "}{c.archived ? _t("m_4a1322dd") : ""}
                {" "}{c.admin_only ? _t("m_9eb8b856") : ""}
              </span>
              <button onClick={() => setEdit(c)}>{_t("m_4d81c255")}</button>
            </div>
          ))
        }
      </Resource>
      {edit && (
        <Modal title={_t("m_629be1bb")} close={() => setEdit(null)}>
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
                  _t("m_9334d805"),
                )
              )
                setEdit(null);
            }}
          >
            <label>{_t("m_46d54a78")}<input
                required
                maxLength={80}
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value })}
              />
            </label>
            <label>{_t("m_c77dde20")}<input
                type="number"
                value={edit.position}
                onChange={(e) =>
                  setEdit({ ...edit, position: Number(e.target.value) })
                }
              />
            </label>
            {[
              ["admin_only", _t("m_62a6909b")],
              ["archived", _t("m_119ad12f")],
            ].map(([key, label]) => (
              <label className="community-check" key={key}>
                <input
                  type="checkbox"
                  checked={edit[key]}
                  onChange={(e) =>
                    setEdit({ ...edit, [key]: e.target.checked })
                  }
                />
                {_ui(label)}
              </label>
            ))}
            <button disabled={busy}>{_t("m_80a231d5")}</button>
          </form>
        </Modal>
      )}
    </details>
  );
}

function BlockedAccounts() {
  useHCTranslation(["common","community"]);

  const { revision, act, busy } = useApp();
  const state = useResource(path + "/blocks", revision);
  return (
    <details className="panel">
      <summary>{_t("m_f0033ff7")}</summary>
      <Resource state={state}>
        {(items) => (
          <>
            {items.length === 0 && <p>{_t("m_d3111932")}</p>}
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
                      _t("m_49577c63"),
                    )
                  }
                >{_t("m_c5926bb8")}</button>
              </div>
            ))}
          </>
        )}
      </Resource>
    </details>
  );
}
