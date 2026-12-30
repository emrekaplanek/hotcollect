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
      <summary className="account-pill" aria-label="Hesap menüsü">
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
            <User size={18} />
            Profil
          </a>
        )}
        <a
          role="menuitem"
          href="#pro"
          className={pro ? undefined : "menu-upgrade"}
          onClick={close}
        >
          <Crown size={18} />
          {pro ? "Pro üyeliğim" : "Pro'ya yükselt"}
        </a>
        <a role="menuitem" href="#profile" onClick={close}>
          <Settings size={18} />
          Ayarlarım
        </a>
        <a role="menuitem" href="#garage-settings" onClick={close}>
          <Warehouse size={18} />
          Garaj ayarları
        </a>
        <button
          role="menuitem"
          type="button"
          disabled={busy}
          onClick={() => {
            close();
            signOut();
          }}
        >
          <LogOut size={18} />
          Oturumu kapat
        </button>
      </div>
    </details>
  );
}

// Shown before anything else until the account has chosen its @username.
export function UsernameSetup({ done, signOut, suggested = "" }) {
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
        <h2>Kullanıcı adını belirle</h2>
        <p>
          HotCollect'te seni bu adla bulacaklar. Devam etmek için önce bir
          kullanıcı adı seç.
        </p>
        <label>
          Kullanıcı adı
          <span className="username-input">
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
          <small id="username-hint">
            3–40 karakter; harf, rakam ve tire. Adresin: {location.origin}/u/
            {value.trim().replace(/^@/, "") || "kullanici-adi"}
          </small>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={saving}>
          Devam et
        </button>
        <button type="button" className="link-button" onClick={signOut}>
          Oturumu kapat
        </button>
      </form>
    </main>
  );
}

// Bottom of "Koleksiyonuma Ekle": the chosen garages get the vehicle right after it is added.
export function GarageQuickPick({ spaces, selected, setSelected }) {
  if (!spaces?.length) return null;
  return (
    <fieldset className="garage-quick-pick">
      <legend>Garajlarıma da ekle</legend>
      <small>
        Araç önce koleksiyonuna eklenir; seçtiğin garajlarda da görünür.
      </small>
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
                {s.public ? "Herkese açık" : "Özel"} · {s.vehicles || 0} araç
              </small>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
