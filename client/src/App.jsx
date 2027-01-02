import { getCulture } from './locale.js';
import { listDisplayName, t as _t, ui as _ui } from "./locale.js";
import { useLocale as useHCTranslation } from "./i18n";
import { LanguagePicker, synchronizeLocale } from "./i18n";
import React, {
  createContext,
  lazy,
  Suspense,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Camera,
  Home,
  Library,
  Car,
  ScanLine,
  User,
  Heart,
  ChartNoAxesCombined,
  Bell,
  ClipboardCheck,
  Crown,
  Shield,
  Sun,
  Moon,
  ArrowUpRight,
  ChevronDown,
  Menu,
  Search,
  Users,
} from "lucide-react";
import {
  request,
  addCollectionWithGarages,
  readStored,
  writeStored,
  VEHICLE_RETURN,
} from "./lib";
import {
  Empty,
  LoadingOverlay,
  Modal,
  Skeleton,
  VehicleCard,
} from "./components";
import "./garage.css";
import "./vitrin.css";
import "./membership.css";
import "./cam.css";
import Logo from "./Logo";
import CookieConsent from "./CookieConsent";
import Legal, { LEGAL, LegalLinks } from "./screens/Legal";
import AdSlot from "./AdSlot";
import { siteConfig, subscribeSite } from "./site";
import { useConsent } from "./consent";
import { trackOnce, track, useAnalytics } from "./analytics";
import ScanArtwork from "./ScanArtwork";
import { KPI_INFO } from "./kpiInfo";
import GuideNotice from "./screens/GuideNotice";
import {
  AccountMenu,
  GarageQuickPick,
  UsernameSetup,
} from "./screens/AccountMenu";
const Community = lazy(() => import("./screens/Community"));
const PublicGarage = lazy(() => import("./screens/SocialProfile"));
const GarageSettings = lazy(() =>
  import("./screens/Community").then((m) => ({ default: m.GarageSettings })),
);
const CommunityModeration = lazy(() =>
  import("./screens/Community").then((m) => ({
    default: m.CommunityModeration,
  })),
);
const CommunityNotices = lazy(() =>
  import("./screens/Community").then((m) => ({ default: m.CommunityNotices })),
);
const AdminProblems = lazy(() => import("./screens/Problems"));
const AdminMissing = lazy(() => import("./screens/AdminMissing"));
const AccessManagement = lazy(() => import("./screens/AccessManagement"));
const AdminHome = lazy(() =>
  import("./screens/AccessManagement").then((m) => ({ default: m.AdminHome })),
);
const RestrictedAccount = lazy(() =>
  import("./screens/AccessManagement").then((m) => ({
    default: m.RestrictedAccount,
  })),
);
const SeriesDetail = lazy(() => import("./screens/SeriesDetail"));
const CollectionSeries = lazy(() => import("./screens/CollectionSeries"));
const HomeSpotlight = lazy(() => import("./screens/HomeSpotlight"));
const HomeCommunity = lazy(() => import("./screens/HomeCommunity"));
const Compare = lazy(() => import("./screens/Compare"));
const Help = lazy(() => import("./screens/Help"));
const Pro = lazy(() => import("./screens/Pro"));
const AdminPlans = lazy(() => import("./screens/AdminPlans"));
const settingsPage = (name) =>
  lazy(() =>
    import("./screens/AdminSettings").then((m) => ({ default: m[name] })),
  );
const AdminAds = settingsPage("AdminAds");
const AdminAnalytics = settingsPage("AdminAnalytics");
const AdminSite = settingsPage("AdminSite");
const AdminScanRules = settingsPage("AdminScanRules");
const AdminDiagnostics = settingsPage("AdminDiagnostics");
const AdminLocalization=lazy(()=>import('./screens/AdminLocalization'));
const AdminSeo = lazy(() => import("./screens/AdminSeo"));
const AdminServices = lazy(() => import("./screens/AdminServices"));
const LandingPage = lazy(() => import("./landing/LandingPage"));
const Catalog = lazy(() => import("./screens/Catalog"));
const Collection = lazy(() => import("./screens/Collection"));
const InstanceForm = lazy(() =>
  import("./screens/Collection").then((m) => ({ default: m.InstanceForm })),
);
const Lists = lazy(() => import("./screens/Lists"));
const Scan = lazy(() => import("./screens/Scan"));
const Stats = lazy(() => import("./screens/Stats"));
const Requests = lazy(() => import("./screens/Requests"));
const Scans = lazy(() => import("./screens/Scans"));
const Profile = lazy(() => import("./screens/Profile"));
const Detail = lazy(() => import("./screens/Detail"));
export const Context = createContext();
export const useApp = () => useContext(Context);
export function useResource(path, revision = 0) {
  const [state, setState] = useState({
    data: null,
    loading: true,
    error: null,
  });
  const lastPath = useRef(path);
  useEffect(() => {
    const controller = new AbortController();
    // A refresh of the same view keeps what is on screen, so the page does not
    // collapse to a skeleton and jump to the top after an add or edit.
    const samePath = lastPath.current === path;
    lastPath.current = path;
    setState((old) =>
      samePath && old.data
        ? { ...old, loading: true, error: null }
        : { data: null, loading: true, error: null },
    );
    request(path, undefined, undefined, controller.signal)
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((e) => {
        if (e.name !== "AbortError")
          setState({ data: null, loading: false, error: e.message });
      });
    return () => controller.abort();
  }, [path, revision]);
  return state;
}
export function Resource({ state, children }) {
  useHCTranslation(["common"]);

  if (state.loading && !state.data) return <Skeleton />;
  if (state.error)
    return (
      <div className="error" role="alert">
        {state.error}
      </div>
    );
  return children(state.data);
}
// A malformed address shows "not found" instead of breaking the page.
const safeDecode = (value) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};
export const go = (page) => {
  location.hash = page;
};
const nav = [
  ["home", "Ana Sayfa", Home],
  ["catalog", "Katalog", Library],
  ["scan", "Araç Tara", Camera],
  ["collection", "Koleksiyonum", Car],
  ["community", "Topluluk", Users],
  ["lists", "Listelerim", Heart],
  ["stats", "İstatistikler", ChartNoAxesCombined],
  ["scans", "Taramalarım", ScanLine],
  ["requests", "Doğrulama Taleplerim", ClipboardCheck],
  ["notifications", "Bildirimler", Bell],
  ["profile", "Ayarlarım", User],
  ["help", "Yardım ve Gizlilik", Library],
];
// Earned Hot Points beside the theme button; hidden until the user has at least one.
function HotPoints({ revision }) {
  useHCTranslation(["common"]);

  const points = useResource("/hot-points", revision);
  const total = Number(points.data?.total) || 0;
  if (!total) return null;
  const label = `${total.toLocaleString(getCulture())} Hot Point`;
  return (
    <a
      className="hot-points-badge"
      href="#profile"
      aria-label={_t("m_ca9569bf", {p0: label})}
      title={_ui(label)}
    >
      <GoldWheel />
      <strong>{total.toLocaleString(getCulture())}</strong>
    </a>
  );
}
function GoldWheel() {
  useHCTranslation(["common"]);

  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <defs>
        <linearGradient id="gold-wheel" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffe48a" />
          <stop offset="0.5" stopColor="#f5b70a" />
          <stop offset="1" stopColor="#b77905" />
        </linearGradient>
      </defs>
      <circle cx="12" cy="12" r="11" fill="#2b2f36" />
      <circle cx="12" cy="12" r="8.2" fill="url(#gold-wheel)" />
      <g stroke="#7a5203" strokeWidth="1.3" strokeLinecap="round">
        {[0, 72, 144, 216, 288].map((a) => (
          <line
            key={a}
            x1="12"
            y1="12"
            x2="12"
            y2="4.8"
            transform={`rotate(${a} 12 12)`}
          />
        ))}
      </g>
      <circle cx="12" cy="12" r="2.6" fill="#fff3c4" stroke="#7a5203" />
    </svg>
  );
}
function MoreMenu({ base, admin, pro, mobile = false }) {
  useHCTranslation(["common"]);

  const links = mobile
    ? [nav.find(([id]) => id === "lists"), ...nav.slice(6)]
    : nav.slice(6);
  if (admin) links.push(["admin", _t("m_5cd28fc9"), Shield]);
  return (
    <details
      className="more-menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget))
          e.currentTarget.open = false;
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.currentTarget.open = false;
          e.currentTarget.querySelector("summary").focus();
        }
      }}
    >
      <summary
        className={
          base === "pro" || links.some(([id]) => base === id) ? "active" : ""
        }
      >
        {mobile && <Menu size={20} aria-hidden="true" />}
        <span>{_t("m_b28e5860")}</span>
        {!mobile && <ChevronDown size={18} aria-hidden="true" />}
      </summary>
      {/* Safari does not focus tapped links; a focusable panel keeps onBlur from closing the menu before the tap lands. */}
      <div tabIndex={-1}>
        {[
          ["pro", pro ? _t("m_9fa27f50") : _t("m_44097489"), Crown],
          ...links,
        ].map(([id, label, Icon]) => (
          <a
            key={id}
            href={"#" + id}
            className={id === "pro" && !pro ? "menu-upgrade" : undefined}
            aria-current={base === id ? "page" : undefined}
            onClick={(e) => (e.currentTarget.closest("details").open = false)}
          >
            <Icon size={18} />
            {_ui(label)}
          </a>
        ))}
      </div>
    </details>
  );
}
// Finds a vehicle from any screen; the catalog has its own, live search field.
function QuickSearch({ className = "" }) {
  useHCTranslation(["common"]);

  const [q, setQ] = useState("");
  return (
    <form
      role="search"
      className={"quick-search " + className}
      onSubmit={(e) => {
        e.preventDefault();
        const term = q.trim();
        if (!term) return;
        setQ("");
        go("catalog?" + new URLSearchParams({ q: term }));
      }}
    >
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        enterKeyHint="search"
        aria-label={_t("m_ac54c416")}
        placeholder={_t("m_94f53224")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <button type="submit" disabled={!q.trim()}>{_t("m_9efb58a1")}</button>
    </form>
  );
}
export default function App() {
  useHCTranslation(["common"]);

  return (
    <>
      <AppScreens />
      <ConsentLayer />
      <LoadingOverlay />
    </>
  );
}
function ConsentLayer() {
  useHCTranslation(["common"]);

  const [page, setPage] = useState(location.hash.slice(1));
  useEffect(() => {
    const change = () => setPage(location.hash.slice(1));
    addEventListener("hashchange", change);
    return () => removeEventListener("hashchange", change);
  }, []);
  useAnalytics(useEffect);
  return <CookieConsent page={page} />;
}
function AppScreens() {
  useHCTranslation(["common"]);

  const [session, setSession] = useState(null),
    [error, setError] = useState(""),
    [page, setPage] = useState(location.hash.slice(1) || "home"),
    [toast, setToast] = useState(""),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [listPicker, setListPicker] = useState(null),
    [collecting, setCollecting] = useState(null),
    [collectSpaces, setCollectSpaces] = useState([]);
  const [comparisonIds, setComparisonIds] = useState([]),
    [comparing, setComparing] = useState(false);
  // Account switches must never carry another account's UI selection.
  useEffect(() => {
    setComparisonIds([]);
    setComparing(false);
  }, [session?.email, session?.name, session?.developmentProfile]);
  useEffect(() => {
    if (!comparisonIds.length) setComparing(false);
  }, [comparisonIds.length]);
  const removeComparison = (id) =>
    setComparisonIds((ids) => ids.filter((value) => value !== id));
  const toggleComparison = (id) => {
    if (!comparisonIds.includes(id) && comparisonIds.length >= 4) {
      setToast(_t("m_f6f982aa"));
      return;
    }
    setComparisonIds((ids) =>
      ids.includes(id)
        ? ids.filter((value) => value !== id)
        : ids.length < 4
          ? [...ids, id]
          : ids,
    );
  };
  const [theme, setTheme] = useState(
    () => readStored("hotcollect-theme") || "system",
  );
  const chosen = useConsent();
  const [systemDark, setSystemDark] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  // What is on screen now; the theme button switches away from this.
  const dark = theme === "system" ? systemDark : theme === "dark";
  const refresh = () => setRevision((v) => v + 1);
  async function loadSession() {
    try {
      const next = await request("/session");
      setSession(next);
      await synchronizeLocale(next);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    loadSession();
    const listener = () => {
      const anchor = document.getElementById(location.hash.slice(1));
      if (anchor?.closest(".landing-page")) return;
      setPage(location.hash.slice(1) || "home");
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", listener);
    listener();
    return () => removeEventListener("hashchange", listener);
  }, []);
  // An administrator switched ads on or off: read again what this member may see.
  useEffect(() => {
    let ads = null;
    return subscribeSite(() => {
      const next = siteConfig().ads;
      if (ads !== null && ads !== next) loadSession();
      ads = next;
    });
  }, []);
  useEffect(() => {
    const media = matchMedia(_t("m_90c7ea41"));
    const apply = () => {
      setSystemDark(media.matches);
      document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "dark" : "light") : theme;
    };
    apply();
    media.addEventListener("change", apply);
    writeStored("hotcollect-theme", theme);
    return () => media.removeEventListener("change", apply);
  }, [theme, chosen]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(t);
  }, [toast]);
  const signedIn =
    session?.authenticated &&
    (!session.accountStatus || session.accountStatus === "Active");
  // Coming back signed in to a tab that was signed out counts as one sign-in.
  useEffect(() => {
    if (!session) return;
    try {
      if (!session.authenticated)
        chosen.analytics && sessionStorage.setItem("hotcollect-visitor", "1");
      else if (sessionStorage.getItem("hotcollect-visitor")) {
        sessionStorage.removeItem("hotcollect-visitor");
        track("login");
      }
    } catch {
      // Without session storage the sign-in is not counted.
    }
  }, [session?.authenticated, chosen]);
  const lists = useResource(signedIn ? "/lists" : "/session", revision);
  // Own profile: @username for the account menu and the first-sign-in step.
  const mine = useResource(signedIn ? "/community/mine" : "/session", revision);
  // Plan, remaining AI scans and subscription; the server decides, this only shows it.
  const plan = useResource(signedIn ? "/membership" : "/session", revision);
  const membership = signedIn && plan.data?.plan ? plan.data : null;
  const pro = (membership?.plan || session?.plan) === "Pro";
  // The plan can change while the page is open; ads must stop or start with it.
  useEffect(() => {
    if (membership && session?.plan && membership.plan !== session.plan)
      loadSession();
  }, [membership?.plan, session?.plan]);
  const spaces = useResource(
    signedIn && collecting ? "/community/spaces?page=1" : "/session",
    revision,
  );
  useEffect(() => setCollectSpaces([]), [collecting]);
  async function signOut() {
    await act(async () => {
      await request("/logout", {});
      await loadSession();
      go("home");
    });
  }
  async function act(fn, message) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await fn();
      refresh();
      if (message) setToast(message);
      return result ?? true;
    } catch (e) {
      setToast(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function wish(item) {
    const list = lists.data?.find?.((l) => l.kind === "wishlist");
    if (!list)
      return setToast(
        _t("m_286d99f2"),
      );
    if (
      await act(
        () =>
          request(`/lists/${list.id}/items`, { variantId: item.variant_id }),
        _t("m_3f348c4c"),
      )
    )
      track("add_to_wishlist");
  }
  const open = (item, back = null) => {
    try {
      if (back) sessionStorage.setItem(VEHICLE_RETURN, JSON.stringify({ ...back, variant: item.variant_id }));
      else sessionStorage.removeItem(VEHICLE_RETURN);
    } catch {}
    go("vehicle/" + item.variant_id);
  };
  const value = {
    session,
    loadSession,
    revision,
    refresh,
    notify: setToast,
    act,
    busy,
    lists: lists.data || [],
    mine: signedIn ? mine.data : null,
    membership,
    pro,
    wish,
    open,
    chooseList: setListPicker,
    collect: setCollecting,
    theme,
    dark,
    setTheme,
    comparisonIds,
    toggleComparison,
    removeComparison,
  };
  if (error)
    return (
      <main className="signin">
        <h1>
          <Logo className="logo-signin" />
        </h1>
        <p role="alert">{error}</p>
        <button onClick={() => location.reload()}>{_t("m_30cd1f85")}</button>
      </main>
    );
  if (!session)
    return (
      <main className="signin">
        <h1>
          <Logo className="logo-signin" />
        </h1>
        <Skeleton />
      </main>
    );
  const publicMatch = location.pathname.match(/^\/(?:tr\/|en\/)?(garaj|u)\/([^/]+)\/?$/);
  if (
    publicMatch ||
    (!session.authenticated && page.split(/[/?]/)[0] === "community")
  )
    return (
      <Context.Provider value={value}>
        <Suspense fallback={<Skeleton />}>
          {publicMatch ? (
            <PublicGarage
              kind={publicMatch[1]}
              address={safeDecode(publicMatch[2])}
            />
          ) : (
            <main className="public-garage">
              <a className="back-link" href="/">{_t("m_e8de3d3e")}</a>
              <Community />
            </main>
          )}
        </Suspense>
        <Toast text={toast} close={() => setToast("")} />
      </Context.Provider>
    );
  if (
    session.authenticated &&
    session.accountStatus &&
    session.accountStatus !== "Active"
  )
    return (
      <Context.Provider value={value}>
        <Suspense fallback={<Skeleton />}>
          <RestrictedAccount />
        </Suspense>
        <Toast text={toast} close={() => setToast("")} />
      </Context.Provider>
    );
  if (signedIn && !mine.data && mine.loading)
    return (
      <main className="signin">
        <h1>
          <Logo className="logo-signin" />
        </h1>
        <Skeleton />
      </main>
    );
  if (signedIn && mine.data && !mine.loading && mine.data.generated === true)
    return (
      <Context.Provider value={value}>
        <UsernameSetup
          signOut={signOut}
          done={async () => {
            trackOnce("sign_up");
            refresh();
            go("home");
          }}
        />
      </Context.Provider>
    );
  if (!session.authenticated)
    return (
      <Context.Provider value={value}>
        <Suspense
          fallback={
            <main className="signin">
              <Skeleton />
            </main>
          }
        >
          {["help", "pro", ...LEGAL].includes(page.split(/[/?]/)[0]) ? (
            <main className="public-help">
              <a className="back-link" href="#home">{_t("m_98f32ea6")}</a>
              {LEGAL.includes(page) ? (
                <Legal page={page} notify={setToast} />
              ) : page.startsWith("pro") ? (
                <Pro />
              ) : (
                <Help />
              )}
              <Toast text={toast} close={() => setToast("")} />
            </main>
          ) : (
            <LandingPage notice={toast} dismissNotice={() => setToast("")} />
          )}
        </Suspense>
      </Context.Provider>
    );
  const base = page.split(/[/?]/)[0];
  return (
    <Context.Provider value={value}>
      <div className="app-shell">
        <a className="skip" href="#main">{_t("m_0a89f3cb")}</a>
        <GuideNotice unseen={mine.data?.guide_seen === false} page={base} />
        <aside className="sidebar">
          <a href="#home" className="brand" aria-label={_t("m_a8dd155e")}>
            <Logo alt="" />
          </a>

          <nav>
            {nav.slice(0, 6).map(([id, label, Icon]) => (
              <a
                key={id}
                href={"#" + id}
                aria-current={base === id ? "page" : undefined}
                className={base === id ? "active" : ""}
              >
                <Icon size={19} />
                {_ui(label)}
              </a>
            ))}
            <MoreMenu
              base={base}
              admin={session.admin || session.moderator}
              pro={pro}
            />
          </nav>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <a
              href="#home"
              className="mobile-brand brand"
              aria-label={_t("m_a8dd155e")}
            >
              <Logo alt="" />
            </a>

            {base !== "catalog" && <QuickSearch className="topbar-search" />}
            <div className="top-actions">
              <button
                className="icon-button"
                aria-label={_t("m_88dddd11")}
                onClick={() => setTheme(dark ? "light" : "dark")}
              >
                {dark ? <Sun size={20} /> : <Moon size={20} />}
              </button>
              <HotPoints revision={revision} />
              <MoreMenu
                base={base}
                admin={session.admin || session.moderator}
                pro={pro}
                mobile
              />
              <LanguagePicker />
              <AccountMenu
                session={session}
                pro={pro}
                mine={mine.data}
                signOut={signOut}
                busy={busy}
              />
            </div>
          </header>
          <main
            id="main"
            className={"content " + (base === "scan" ? "scan-content" : "")}
          >
            <Suspense fallback={<Skeleton />}>
              {base === "home" ? (
                <HomePage />
              ) : base === "catalog" ? (
                <Catalog key={page} />
              ) : base === "vehicle" ? (
                <Detail id={page.split("/")[1]} />
              ) : base === "collection" ? (
                <Collection key={page} />
              ) : base === "series" ? (
                <SeriesDetail key={page} />
              ) : base === "lists" ? (
                <Lists key={page} id={page.split("/")[1]} />
              ) : base === "scan" ? (
                <Scan />
              ) : base === "stats" ? (
                <Stats />
              ) : base === "scans" ? (
                <Scans />
              ) : base === "requests" ? (
                <Requests />
              ) : base === "admin" ? (
                <AdminHome />
              ) : base === "admin-review" ? (
                <Requests admin />
              ) : base === "admin-scans" ? (
                <Scans admin />
              ) : base === "admin-missing" ? (
                <AdminMissing id={page.split("/")[1]} />
              ) : base === "admin-problems" ? (
                <AdminProblems />
              ) : base === "admin-users" ? (
                <AccessManagement />
              ) : base === "admin-admins" ? (
                <AccessManagement admins />
              ) : base === "community" ? (
                <Community />
              ) : base === "garage-settings" ? (
                <GarageSettings />
              ) : base === "community-moderation" ? (
                <CommunityModeration />
              ) : base === "notifications" ? (
                <Notifications />
              ) : base === "help" ? (
                <Help />
              ) : base === "pro" ? (
                <Pro key={page} />
              ) : base === "admin-plans" ? (
                <AdminPlans />
              ) : base === "admin-ads" ? (
                <AdminAds />
              ) : base === "admin-analytics" ? (
                <AdminAnalytics />
              ) : base === "admin-site" ? (
                <AdminSite />
              ) : base === "admin-localization" ? (
                <AdminLocalization />
              ) : base === "admin-seo" ? (
                <AdminSeo />
              ) : base === "admin-services" ? (
                <AdminServices />
              ) : base === "admin-scan-rules" ? (
                <AdminScanRules />
              ) : base === "admin-diagnostics" ? (
                <AdminDiagnostics />
              ) : LEGAL.includes(base) ? (
                <Legal page={base} notify={setToast} />
              ) : base === "profile" ? (
                <Profile />
              ) : (
                <Empty
                  title={_t("m_4e799ba2")}
                  text={_t("m_cc1f53a1")}
                  action={
                    <a className="button primary" href="#home">{_t("m_0fbc0487")}</a>
                  }
                />
              )}
            </Suspense>
          </main>
          <footer className="app-footer">
            <Logo className="logo-footer" />
            <a href="#pro">{_t("m_2fefe73a")}</a>
            <a href="#help">{_t("m_570d662f")}</a>
            <LegalLinks />
          </footer>
        </div>
        <nav className="bottom-nav" aria-label={_t("m_871e2fb9")}>
          {[
            ["home", _t("m_0fbc0487"), Home],
            ["catalog", _t("m_d5d43710"), Library],
            ["scan", _t("m_9f0fbc9c"), Camera],
            ["collection", _t("m_6ec6d0bb"), Car],
            ["community", "Topluluk", Users],
          ].map(([id, label, Icon]) => (
            <a
              aria-label={_ui(label)}
              href={"#" + id}
              key={id}
              aria-current={base === id ? "page" : undefined}
              className={
                (id === "scan" ? "scan-nav " : "") +
                (base === id ? "active" : "")
              }
            >
              <span>
                <Icon size={22} />
              </span>
              <small>{_ui(label)}</small>
            </a>
          ))}
        </nav>
        <Toast text={toast} close={() => setToast("")} />
        {comparisonIds.length > 0 && (
          <aside
            className="comparison-tray"
            aria-label={_t("m_352bdac9")}
          >
            <span role="status">{comparisonIds.length}{_t("m_dcdd80b9")}</span>
            <button
              className="primary"
              disabled={comparisonIds.length < 2}
              onClick={() => setComparing(true)}
            >{_t("m_0ceefb66")}</button>
            <button
              onClick={() => {
                setComparisonIds([]);
                setComparing(false);
              }}
            >{_t("m_fba63539")}</button>
          </aside>
        )}
        {comparing && comparisonIds.length > 0 && (
          <Suspense fallback={<Skeleton />}>
            <Compare ids={comparisonIds} close={() => setComparing(false)} />
          </Suspense>
        )}
        {collecting && (
          <Modal
            title={
              collecting.owned || collecting.quantity
                ? _t("m_2b7a92f5")
                : _t("m_e3300f5d")
            }
            close={() => setCollecting(null)}
          >
            <p className="modal-subtitle">
              {collecting.catalog?.title || _t("m_8babf632")}
            </p>
            <Suspense fallback={<Skeleton />}>
              <InstanceForm
                busy={busy}
                submit={async (instance) => {
                  const chosen = collectSpaces;
                  if (
                    await act(async () => {
                      setToast(
                        await addCollectionWithGarages(
                          {
                            variantId: collecting.variant_id,
                            instance,
                            addCopy: Boolean(
                              collecting.owned || collecting.quantity,
                            ),
                          },
                          chosen,
                        ),
                      );
                    })
                  )
                    setCollecting(null);
                }}
              >
                <GarageQuickPick
                  spaces={spaces.data?.items}
                  selected={collectSpaces}
                  setSelected={setCollectSpaces}
                />
              </InstanceForm>
            </Suspense>
          </Modal>
        )}
        {listPicker && (
          <Modal title={_t("m_b530f451")} close={() => setListPicker(null)}>
            <div className="stack">
              {Array.isArray(lists.data) &&
                lists.data.map((l) => (
                  <button
                    key={l.id}
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await act(
                          () =>
                            request(`/lists/${l.id}/items`, {
                              variantId: listPicker.variant_id,
                            }),
                          _t("m_6c322f2c"),
                        )
                      ) {
                        if (l.kind === "wishlist") track("add_to_wishlist");
                        setListPicker(null);
                      }
                    }}
                  >
                    {listDisplayName(l)}
                    <span>{_t("m_c259fd0c", {p0: l.count})}</span>
                  </button>
                ))}
              <a
                className="button"
                href="#lists"
                onClick={() => setListPicker(null)}
              >{_t("m_67bb59e8")}</a>
            </div>
          </Modal>
        )}
      </div>
    </Context.Provider>
  );
}
function Toast({ text, close }) {
  useHCTranslation(["common"]);

  if (!text) return null;
  return (
    <div className="toast" role="status">
      {text}
      <button
        className="icon-button"
        onClick={close}
        aria-label={_t("m_90ff9319")}
      >
        ×
      </button>
    </div>
  );
}
function HomePage() {
  useHCTranslation(["common"]);

  const { revision, open, collect, chooseList } = useApp();
  const stats = useResource("/statistics", revision),
    recent = useResource("/collection?page=1", revision),
    // Random picks from the whole catalog, new on every visit to the home page.
    [seed] = useState(() => Math.random().toString(36).slice(2, 10)),
    discover = useResource(
      "/catalog?sort=random&pageSize=4&seed=" + seed,
      revision,
    );
  const t = stats.data?.totals;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{_t("m_0fbc0487")}</h1>
          {t?.physical_count > 0 && (
            <p>{_t("m_da08cfed")}{" "}{Number(t.physical_count).toLocaleString(getCulture())}{" "}{_t("m_0906d412")}{t.variant_count > 0 &&
                _t("m_b373dafa", {p0: Number(t.variant_count).toLocaleString(getCulture())})}{" "}{_t("m_09ab87b0")}{" "}<a href="#stats">{_t("m_e5569e9d")}</a>
            </p>
          )}
        </div>
        <a className="button primary desktop-only" href="#scan">
          <Camera size={18} />{_t("m_9f0fbc9c")}</a>
      </div>
      <QuickSearch className="page-search" />
      <HomeSpotlight />
      <section>
        <div className="section-heading">
          <h2>{_t("m_2bc1d7af")}</h2>
          <a href="#collection">{_t("m_7ca3f06b")}</a>
        </div>
        <Resource state={recent}>
          {(d) =>
            d.items.length ? (
              <div className="vehicle-grid horizontal-mobile">
                {d.items.slice(0, 4).map((i) => (
                  <VehicleCard
                    key={i.id}
                    item={i}
                    open={open}
                    pickList={chooseList}
                  />
                ))}
              </div>
            ) : (
              <Empty
                action={
                  <a className="button primary" href="#catalog">{_t("m_2a1d2548")}</a>
                }
              />
            )
          }
        </Resource>
      </section>
      <AdSlot placement="home" items={recent.data?.items?.length ?? 0} />
      <section className="scan-banner">
        <div>
          <h2>{_t("m_ff082d87")}</h2>
          <p>{_t("m_e68af2da")}</p>
          <a className="button primary" href="#scan">
            <Camera size={18} />{_t("m_f471463a")}</a>
        </div>
        <div className="scan-banner-arts">
          <ScanArtwork
            type="Carded"
            className="scan-banner-art"
            sizes="(max-width: 639px) 45vw, 260px"
          />
          <ScanArtwork
            type="Loose"
            className="scan-banner-art"
            sizes="(max-width: 639px) 45vw, 260px"
          />
        </div>
      </section>
      <CollectionSeries title={_t("m_7226117f")} />
      <WishlistPreview />
      <section>
        <div className="section-heading">
          <div>
            <h2>{_t("m_5f418d25")}</h2>
          </div>
          <a href="#catalog">{_t("m_16e83ef7")}</a>
        </div>
        <p className="muted">{_t("m_9564a689")}</p>
        <Resource state={discover}>
          {(d) => (
            <div className="vehicle-grid horizontal-mobile">
              {d.items.map((i) => (
                <VehicleCard
                  key={i.variant_id}
                  item={i}
                  open={open}
                  collect={collect}
                  pickList={chooseList}
                />
              ))}
            </div>
          )}
        </Resource>
      </section>
      <HomeCommunity />
    </>
  );
}
export function Kpi({
  label,
  value,
  href = "#stats",
  hint = _t("m_24e26f87"),
  info,
}) {
  useHCTranslation(["common"]);

  const card = (
    <a
      className="kpi"
      href={href}
      aria-describedby={info ? "kpi-info-home-" + info : undefined}
    >
      <span>{_ui(label)}</span>
      <strong>
        {value === undefined ? "—" : Number(value).toLocaleString(getCulture())}
      </strong>
      <small>{_ui(hint)}</small>
    </a>
  );
  if (!info) return card;
  return (
    <div className="kpi-wrap">
      {card}
      <button
        type="button"
        className="info-tip"
        aria-label={_t("m_707930dd", {p0: label})}
      >{_t("m_ec0c35c4")}<span role="tooltip" id={"kpi-info-home-" + info}>
          {_ui(KPI_INFO[info])}
        </span>
      </button>
    </div>
  );
}
function WishlistPreview() {
  useHCTranslation(["common"]);

  const { lists, revision, open, collect, chooseList } = useApp();
  const list = lists.find?.((l) => l.kind === "wishlist");
  const state = useResource(
    list ? `/lists/${list.id}/items` : "/lists",
    revision,
  );
  return (
    <section>
      <div className="section-heading">
        <h2>{_t("m_ab741b4f")}</h2>
        <a href={list ? "#lists/" + list.id : "#lists"}>{_t("m_ca7ce8d3")}</a>
      </div>
      {state.data?.items?.length ? (
        <div className="vehicle-grid horizontal-mobile">
          {state.data.items.slice(0, 4).map((i) => (
            <VehicleCard
              key={i.variant_id}
              item={i}
              open={open}
              collect={collect}
              pickList={chooseList}
            />
          ))}
        </div>
      ) : (
        <p className="soft-empty">{_t("m_54f3be1b")}</p>
      )}
    </section>
  );
}
function Notifications() {
  useHCTranslation(["common"]);

  const { revision, act, open } = useApp();
  const state = useResource("/notifications", revision);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{_t("m_341083b0")}</h1>
        </div>
      </div>
      <CommunityNotices />
      <Resource state={state}>
        {(d) =>
          d.length ? (
            <div className="stack">
              {d.map((n) => (
                <article className="panel" key={n.id}>
                  <small>
                    {new Date(n.created_at).toLocaleString(getCulture())}
                  </small>
                  <p>{n.message}</p>
                  <div className="actions">
                    {n.variant_id && (
                      <button onClick={() => open(n)}>{_t("m_44862288")}</button>
                    )}
                    {n.request_id && <a href="#requests">{_t("m_ac12a964")}</a>}
                    {!n.read_at && (
                      <button
                        onClick={() =>
                          act(() =>
                            request(`/notifications/${n.id}/read`, {}, "PUT"),
                          )
                        }
                      >{_t("m_311c1e11")}</button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title={_t("m_661b7ec3")}
              text={_t("m_77a112b9")}
            />
          )
        }
      </Resource>
    </>
  );
}
