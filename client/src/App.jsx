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
import Logo from "./Logo";
import CookieConsent from "./CookieConsent";
import Legal, { LEGAL, LegalLinks } from "./screens/Legal";
import AdSlot from "./AdSlot";
import { siteConfig, subscribeSite } from "./site";
import { useConsent } from "./consent";
import { trackOnce, track, useAnalytics } from "./analytics";
import ScanArtwork from "./ScanArtwork";
import { KPI_INFO } from "./kpiInfo";
import GettingStarted from "./screens/GettingStarted";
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
const AdminSeo = lazy(() => import("./screens/AdminSeo"));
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
  const points = useResource("/hot-points", revision);
  const total = Number(points.data?.total) || 0;
  if (!total) return null;
  const label = `${total.toLocaleString("tr-TR")} Hot Point`;
  return (
    <a
      className="hot-points-badge"
      href="#profile"
      aria-label={label + " kazandın"}
      title={label}
    >
      <GoldWheel />
      <strong>{total.toLocaleString("tr-TR")}</strong>
    </a>
  );
}
function GoldWheel() {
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
  const links = mobile
    ? [nav.find(([id]) => id === "lists"), ...nav.slice(6)]
    : nav.slice(6);
  if (admin) links.push(["admin", "Admin Paneli", Shield]);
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
        <span>Diğer</span>
        {!mobile && <ChevronDown size={18} aria-hidden="true" />}
      </summary>
      {/* Safari does not focus tapped links; a focusable panel keeps onBlur from closing the menu before the tap lands. */}
      <div tabIndex={-1}>
        {[
          ["pro", pro ? "Pro üyeliğim" : "Pro'ya yükselt", Crown],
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
            {label}
          </a>
        ))}
      </div>
    </details>
  );
}
// Finds a vehicle from any screen; the catalog has its own, live search field.
function QuickSearch({ className = "" }) {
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
        aria-label="Araç arama"
        placeholder="Model, marka veya ürün kodu"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <button type="submit" disabled={!q.trim()}>
        Ara
      </button>
    </form>
  );
}
export default function App() {
  return (
    <>
      <AppScreens />
      <ConsentLayer />
      <LoadingOverlay />
    </>
  );
}
function ConsentLayer() {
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
      setToast("En fazla 4 çeşidi karşılaştırabilirsin. Önce birini çıkar.");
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
      setSession(await request("/session"));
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
    const media = matchMedia("(prefers-color-scheme: dark)");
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
        "Almak İstediklerim listesi bulunamadı. Listelerim ekranını yenile.",
      );
    if (
      await act(
        () =>
          request(`/lists/${list.id}/items`, { variantId: item.variant_id }),
        "İstek listene eklendi.",
      )
    )
      track("add_to_wishlist");
  }
  const open = (item) => go("vehicle/" + item.variant_id);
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
        <button onClick={() => location.reload()}>Yeniden dene</button>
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
  const publicMatch = location.pathname.match(/^\/(garaj|u)\/([^/]+)\/?$/);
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
              <a className="back-link" href="/">
                ← HotCollect
              </a>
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
              <a className="back-link" href="#home">
                ← HotCollect ana sayfa
              </a>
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
        <a className="skip" href="#main">
          İçeriğe geç
        </a>
        <aside className="sidebar">
          <a href="#home" className="brand" aria-label="HotCollect ana sayfa">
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
                {label}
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
              aria-label="HotCollect ana sayfa"
            >
              <Logo alt="" />
            </a>

            {base !== "catalog" && <QuickSearch className="topbar-search" />}
            <div className="top-actions">
              <button
                className="icon-button"
                aria-label="Temayı değiştir"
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
              ) : base === "admin-seo" ? (
                <AdminSeo />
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
                  title="Bu sayfa bulunamadı."
                  text="Ana sayfaya dönerek devam edebilirsin."
                  action={
                    <a className="button primary" href="#home">
                      Ana Sayfa
                    </a>
                  }
                />
              )}
            </Suspense>
          </main>
          <footer className="app-footer">
            <Logo className="logo-footer" />
            <a href="#pro">Fiyatlandırma</a>
            <a href="#help">Yardım ve Gizlilik</a>
            <LegalLinks />
          </footer>
        </div>
        <nav className="bottom-nav" aria-label="Mobil navigasyon">
          {[
            ["home", "Ana Sayfa", Home],
            ["catalog", "Katalog", Library],
            ["scan", "Araç Tara", Camera],
            ["collection", "Koleksiyonum", Car],
            ["community", "Topluluk", Users],
          ].map(([id, label, Icon]) => (
            <a
              aria-label={label}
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
              <small>{label}</small>
            </a>
          ))}
        </nav>
        <Toast text={toast} close={() => setToast("")} />
        {comparisonIds.length > 0 && (
          <aside
            className="comparison-tray"
            aria-label="Karşılaştırma seçimleri"
          >
            <span role="status">{comparisonIds.length}/4 çeşit seçildi</span>
            <button
              className="primary"
              disabled={comparisonIds.length < 2}
              onClick={() => setComparing(true)}
            >
              Karşılaştır
            </button>
            <button
              onClick={() => {
                setComparisonIds([]);
                setComparing(false);
              }}
            >
              Seçimi temizle
            </button>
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
                ? "Yeni Fiziksel Kopya"
                : "Koleksiyonuma Ekle"
            }
            close={() => setCollecting(null)}
          >
            <p className="modal-subtitle">
              {collecting.catalog?.title || "Araç"}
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
          <Modal title="Listeme Ekle" close={() => setListPicker(null)}>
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
                          "Listeye eklendi.",
                        )
                      ) {
                        if (l.kind === "wishlist") track("add_to_wishlist");
                        setListPicker(null);
                      }
                    }}
                  >
                    {l.name}
                    <span>{l.count} araç</span>
                  </button>
                ))}
              <a
                className="button"
                href="#lists"
                onClick={() => setListPicker(null)}
              >
                + Yeni Liste Oluştur
              </a>
            </div>
          </Modal>
        )}
      </div>
    </Context.Provider>
  );
}
function Toast({ text, close }) {
  if (!text) return null;
  return (
    <div className="toast" role="status">
      {text}
      <button
        className="icon-button"
        onClick={close}
        aria-label="Bildirimi kapat"
      >
        ×
      </button>
    </div>
  );
}
function HomePage() {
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
          <h1>Ana Sayfa</h1>
          {t?.physical_count > 0 && (
            <p>
              Koleksiyonunda {Number(t.physical_count).toLocaleString("tr-TR")}{" "}
              araç
              {t.variant_count > 0 &&
                `, ${Number(t.variant_count).toLocaleString("tr-TR")} farklı çeşit`}{" "}
              var. <a href="#stats">İstatistiklerini gör</a>
            </p>
          )}
        </div>
        <a className="button primary desktop-only" href="#scan">
          <Camera size={18} />
          Araç Tara
        </a>
      </div>
      <QuickSearch className="page-search" />
      <GettingStarted count={t?.physical_count} />
      <HomeSpotlight />
      <section>
        <div className="section-heading">
          <h2>Garajına son eklenenler</h2>
          <a href="#collection">Tüm koleksiyonun</a>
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
                  <a className="button primary" href="#catalog">
                    İlk Aracını Ekle
                  </a>
                }
              />
            )
          }
        </Resource>
      </section>
      <AdSlot placement="home" items={recent.data?.items?.length ?? 0} />
      <section className="scan-banner">
        <div>
          <h2>Fotoğrafla araç ara</h2>
          <p>Kartonetli veya kartonetsiz. Bir fotoğrafla başla.</p>
          <a className="button primary" href="#scan">
            <Camera size={18} /> Aracını Tara
          </a>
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
      <CollectionSeries title="Seri vitrinin" />
      <WishlistPreview />
      <section>
        <div className="section-heading">
          <div>
            <h2>Katalogdan araç ekle</h2>
          </div>
          <a href="#catalog">Tüm katalog</a>
        </div>
        <p className="muted">
          Tüm katalogdan rastgele seçilir; sayfayı her açtığında değişir.
        </p>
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
  hint = "Koleksiyonun ↗",
  info,
}) {
  const card = (
    <a
      className="kpi"
      href={href}
      aria-describedby={info ? "kpi-info-home-" + info : undefined}
    >
      <span>{label}</span>
      <strong>
        {value === undefined ? "—" : Number(value).toLocaleString("tr-TR")}
      </strong>
      <small>{hint}</small>
    </a>
  );
  if (!info) return card;
  return (
    <div className="kpi-wrap">
      {card}
      <button
        type="button"
        className="info-tip"
        aria-label={label + " hakkında bilgi"}
      >
        i
        <span role="tooltip" id={"kpi-info-home-" + info}>
          {KPI_INFO[info]}
        </span>
      </button>
    </div>
  );
}
function WishlistPreview() {
  const { lists, revision, open, collect, chooseList } = useApp();
  const list = lists.find?.((l) => l.kind === "wishlist");
  const state = useResource(
    list ? `/lists/${list.id}/items` : "/lists",
    revision,
  );
  return (
    <section>
      <div className="section-heading">
        <h2>İstek listen</h2>
        <a href={list ? "#lists/" + list.id : "#lists"}>Tüm istek listen</a>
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
        <p className="soft-empty">
          Katalogdaki + simgesiyle araçları listelerine ekle.
        </p>
      )}
    </section>
  );
}
function Notifications() {
  const { revision, act, open } = useApp();
  const state = useResource("/notifications", revision);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Bildirimler</h1>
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
                    {new Date(n.created_at).toLocaleString("tr-TR")}
                  </small>
                  <p>{n.message}</p>
                  <div className="actions">
                    {n.variant_id && (
                      <button onClick={() => open(n)}>Aracı Gör</button>
                    )}
                    {n.request_id && <a href="#requests">Talebe Git</a>}
                    {!n.read_at && (
                      <button
                        onClick={() =>
                          act(() =>
                            request(`/notifications/${n.id}/read`, {}, "PUT"),
                          )
                        }
                      >
                        Okundu İşaretle
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="Henüz bildirim yok."
              text="Doğrulama taleplerinle ilgili gelişmeler burada görünecek."
            />
          )
        }
      </Resource>
    </>
  );
}
