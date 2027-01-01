import { t as _t } from "../locale.js";
import { useLocale as useHCTranslation } from "../i18n";
import React, { useEffect, useRef, useState } from "react";
import { Crown, LogOut, Settings, User, Warehouse } from "lucide-react";
import { request } from "../lib";
import Logo from "../Logo";

// Initials, or the Google photo when one is available and loads.
export function initials(name) {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toLocaleUpperCase("tr-TR") || ""
  );
}
export function PersonAvatar({ name, picture, className = "", fallback }) {
  useHCTranslation(["common","accountmenu"]);

  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [picture]);
  return (
    <span className={className} aria-hidden="true">
      {picture && !failed ? (
        <img
          src={picture}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        initials(name) || fallback
      )}
    </span>
  );
}

export function AccountMenu({ session, pro, mine, signOut, busy }) {
  useHCTranslation(["common","accountmenu"]);

  const ref = useRef(null);
  const close = () => {
    if (ref.current) ref.current.open = false;
  };
  const username = mine?.username;
  return (
    <details
      className="account-menu"
      ref={ref}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          close();
          e.currentTarget.querySelector("summary").focus();
        }
      }}
    >
      <summary className="account-pill" aria-label={_t("m_86f91ebd")}>
        <span className="avatar">
          <PersonAvatar
            name={mine?.display_name || session.name}
            picture={session.picture}
            className="avatar-face"
            fallback="K"
          />
        </span>
        {username && <span className="account-pill-name">@{username}</span>}
      </summary>
      {/* Safari does not focus tapped links; a focusable panel keeps onBlur from closing the menu before the tap lands. */}
      <div role="menu" tabIndex={-1}>
        <header>
          <strong>{mine?.display_name || session.name}</strong>
          {username && <small>@{username}</small>}
        </header>
        {username && (
          <a role="menuitem" href={"/u/" + username} onClick={close}>
            <User size={18} />{_t("m_8b01539f")}</a>
        )}
        <a
          role="menuitem"
          href="#pro"
          className={pro ? undefined : "menu-upgrade"}
          onClick={close}
        >
          <Crown size={18} />
          {pro ? _t("m_9fa27f50") : _t("m_44097489")}
        </a>
        <a role="menuitem" href="#profile" onClick={close}>
          <Settings size={18} />{_t("m_0b8427a5")}</a>
        <a role="menuitem" href="#garage-settings" onClick={close}>
          <Warehouse size={18} />{_t("m_81252655")}</a>
        <button
          role="menuitem"
          type="button"
          disabled={busy}
          onClick={() => {
            close();
            signOut();
          }}
        >
          <LogOut size={18} />{_t("m_3f63247b")}</button>
      </div>
    </details>
  );
}

// Shown before anything else until the account has chosen its @username.
export function UsernameSetup({ done, signOut, suggested = "" }) {
  useHCTranslation(["common","accountmenu"]);

  const [value, setValue] = useState(suggested);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return (
    <main className="signin username-setup">
      <h1>
        <Logo className="logo-signin" />
      </h1>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setSaving(true);
          setError("");
          try {
            await request(
              "/community/mine/username",
              { username: value.trim().replace(/^@/, "") },
              "PUT",
            );
            await done();
          } catch (err) {
            setError(err.message);
          } finally {
            setSaving(false);
          }
        }}
      >
        <h2>{_t("m_c5882ee3")}</h2>
        <p>{_t("m_b7864724")}</p>
        <label>{_t("m_d474d015")}<span className="username-input">
            <span aria-hidden="true">@</span>
            <input
              required
              autoFocus
              minLength={3}
              maxLength={40}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              aria-describedby="username-hint"
            />
          </span>
          <small id="username-hint">{_t("m_be151c97")}{location.origin}{_t("m_bc8a60ba")}{value.trim().replace(/^@/, "") || "kullanici-adi"}
          </small>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={saving}>{_t("m_b7c20a9b")}</button>
        <button type="button" className="link-button" onClick={signOut}>{_t("m_3f63247b")}</button>
      </form>
    </main>
  );
}

// Bottom of "Koleksiyonuma Ekle": the chosen garages get the vehicle right after it is added.
export function GarageQuickPick({ spaces, selected, setSelected }) {
  useHCTranslation(["common","accountmenu"]);

  if (!spaces?.length) return null;
  return (
    <fieldset className="garage-quick-pick">
      <legend>{_t("m_3876cd0c")}</legend>
      <small>{_t("m_5ee3e5b6")}</small>
      <div>
        {spaces.map((s) => (
          <label className="check" key={s.id}>
            <input
              type="checkbox"
              checked={selected.includes(s.id)}
              onChange={(e) =>
                setSelected(
                  e.target.checked
                    ? [...selected, s.id]
                    : selected.filter((id) => id !== s.id),
                )
              }
            />
            <span>
              {s.name}
              <small>
                {s.public ? _t("m_72f08188") : _t("m_406ad718")} · {s.vehicles || 0}{" "}{_t("m_0906d412")}</small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
