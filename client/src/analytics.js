import { getCulture, getPreferredLanguage } from "./locale-state.js";
// The only file that talks to Google Analytics. Screens never send anything themselves: page views come from the
// address, most events from the API calls below.
import { allows, useConsent } from "./consent.js";
import { siteConfig, subscribeSite } from "./site.js";

// Every event with the only parameters it may carry. An unknown event or parameter is dropped, so a name, an e-mail,
// a search text or a photo cannot slip in. Google's own names are used where they exist.
export const EVENTS = {
  language_changed: ["language"],
  page_view: ["page_location", "page_title", "page_referrer"],
  sign_up: ["method"],
  login: ["method"],
  search: ["results"],
  view_item: ["item_id"],
  add_to_collection: [],
  remove_from_collection: [],
  add_to_wishlist: [],
  photo_scan_started: ["scan_type"],
  photo_scan_completed: ["scan_type", "matched"],
  photo_scan_failed: ["scan_type", "status"],
  vehicle_identified: ["scan_type"],
  scan_credit_used: ["scan_type"],
  hotpoint_spent: ["reason"],
  premium_subscription_started: [],
};
export function clean(name, params = {}) {
  const allowed = EVENTS[name];
  if (!allowed) return null;
  const kept = {};
  for (const key of allowed) {
    const value = params[key];
    if (typeof value === "number" || typeof value === "boolean")
      kept[key] = value;
    else if (typeof value === "string" && value && !value.includes("@"))
      kept[key] = value.slice(0, 300);
  }
  return kept;
}

// Page names by route. Anything after the route (ids, usernames, search texts) is never sent.
const PAGES = {
  home: "Ana sayfa",
  catalog: "Katalog",
  vehicle: "Araç detayı",
  collection: "Koleksiyon",
  series: "Seri",
  lists: "Listeler",
  scan: "Araç tara",
  scans: "Taramalarım",
  stats: "İstatistikler",
  requests: "Doğrulama talepleri",
  community: "Topluluk",
  "garage-settings": "Garaj ayarları",
  notifications: "Bildirimler",
  profile: "Ayarlar",
  help: "Yardım",
  pro: "Fiyatlandırma",
  privacy: "Gizlilik politikası",
  cookies: "Çerez politikası",
  terms: "Kullanım koşulları",
  kvkk: "KVKK",
  "cookie-preferences": "Çerez tercihleri",
};
// Null: not measured. That is the admin panel (internal work), a section link of the landing page and an unknown address.
export function pageOf(pathname, hash) {
  const open = pathname.match(/^\/(tr|en)(?:\/|$)([a-z-]*)/);
  // Pages for everyone: the address is only a car, a year or a guide. A collector's page would name a person.
  if (open && open[2] !== "app")
    return open[2] === "collectors"
      ? { path: `/${open[1]}/collectors`, title: "Açık koleksiyon" }
      : {
          path: pathname,
          title: typeof document === "undefined" ? pathname : document.title,
        };
  const shared = pathname.match(/^\/(u|garaj)\//);
  if (shared)
    return {
      path: shared[1] === "u" ? "/u" : "/garaj",
      title: shared[1] === "u" ? "Açık profil" : "Açık garaj",
    };
  const base = (hash.replace(/^#/, "") || "home").split(/[/?]/)[0];
  if (/^(admin|community-moderation)/.test(base)) return null;
  return Object.hasOwn(PAGES, base)
    ? { path: base === "home" ? "/" : "/" + base, title: PAGES[base] }
    : null;
}

let started = null,
  lastPage = null;
const gtag = function () {
  window.dataLayer.push(arguments);
};
function active() {
  const { analytics, consentVersion } = siteConfig();
  return analytics && allows("analytics", consentVersion) ? analytics : null;
}
function start(settings) {
  if (started) return started === settings.measurementId;
  started = settings.measurementId;
  window.dataLayer ||= [];
  // Consent Mode v2: everything denied first, then only what the visitor allowed.
  gtag("consent", "default", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  gtag("consent", "update", { analytics_storage: "granted" });
  gtag("js", new Date());
  gtag("config", settings.measurementId, {
    // Page views are sent below, once per page.
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    // The test and the live address share a parent domain; their cookies must not.
    cookie_domain:
      location.hostname === "localhost" ? "none" : location.hostname,
    ...(settings.debug ? { debug_mode: true } : {}),
  });
  const s = document.createElement("script");
  s.async = true;
  s.nonce = document.querySelector('meta[property="csp-nonce"]')?.nonce || "";
  s.src =
    "https://www.googletagmanager.com/gtag/js?id=" +
    encodeURIComponent(settings.measurementId);
  // Blocked or offline: the app goes on, the queue is simply never read.
  s.onerror = () => {};
  document.head.append(s);
  return true;
}
export function track(name, params) {
  try {
    const settings = active();
    const kept = settings && clean(name, params);
    if (!kept || (name !== "page_view" && !settings.events)) return false;
    if (!start(settings)) return false;
    gtag("event", name, { ...kept, app_language: getCulture(), ...(getPreferredLanguage()?{preferred_language:getPreferredLanguage()}:{}) });
    return true;
  } catch {
    // Measuring must never break what is measured.
    return false;
  }
}
// Called on every address change and when consent or settings arrive; the same page is only sent once.
export function trackPage() {
  const page = pageOf(location.pathname, location.hash);
  if (!page || !active()) return;
  const key = location.pathname + (location.hash || "#home").split("?")[0];
  if (key === lastPage) return;
  const first = lastPage === null;
  lastPage = key;
  const campaign = first
    ? [...new URLSearchParams(location.search)].filter(([k]) =>
        /^utm_(source|medium|campaign)$/.test(k),
      )
    : [];
  const view = {
    page_location:
      location.origin +
      page.path +
      (campaign.length ? "?" + new URLSearchParams(campaign) : ""),
    page_title: page.title,
  };
  if (first && document.referrer) {
    try {
      view.page_referrer = new URL(document.referrer).origin + "/";
    } catch {
      // An unreadable referrer is left out.
    }
  }
  if (!start(active())) return;
  // Also applies to later events; otherwise Google would read the full address itself.
  gtag("set", {
    page_location: view.page_location,
    page_title: view.page_title,
    page_referrer: view.page_referrer || location.origin + "/",
  });
  track("page_view", view);
}
export function useAnalytics(useEffect) {
  const chosen = useConsent();
  useEffect(() => {
    trackPage();
    addEventListener("hashchange", trackPage);
    const stop = subscribeSite(trackPage);
    return () => {
      removeEventListener("hashchange", trackPage);
      stop();
    };
  }, [chosen]);
}

let searchTimer;
const scanType = (body) => (body?.scanType === "Carded" ? "carded" : "loose");
// What an API call means as an event. `failed` is the error of a refused call.
export function trackRequest(path, method, body, data, failed) {
  if (!active()) return;
  const route = path.split("?")[0];
  if (route === "/recognitions" && method === "POST") {
    const scan_type = scanType(body);
    if (failed) {
      if (failed.name !== "AbortError")
        track("photo_scan_failed", { scan_type, status: failed.status || 0 });
      return;
    }
    const matched = Boolean(data?.result?.matches?.length);
    track("photo_scan_completed", { scan_type, matched });
    if (matched) track("vehicle_identified", { scan_type });
    if (!data?.cached && !data?.result?.ai?.isMock) {
      if (body?.useHotPoint) track("hotpoint_spent", { reason: "scan" });
      else track("scan_credit_used", { scan_type });
    }
    return;
  }
  if (failed) return;
  if (route === "/collection" && method === "POST") track("add_to_collection");
  else if (
    /^\/(collection|instances)\/[^/]+$/.test(route) &&
    method === "DELETE"
  )
    track("remove_from_collection");
  else if (/^\/catalog\/[0-9a-f-]{36}$/.test(route) && method === "GET")
    track("view_item", { item_id: route.slice(9) });
  else if (route === "/hot-points/convert")
    track("hotpoint_spent", { reason: "convert" });
  else if (route === "/catalog" && method === "GET") {
    if (!new URLSearchParams(path.split("?")[1]).get("q")) return;
    // The field searches while typing; only the text the user stopped at counts, and the text itself is not sent.
    clearTimeout(searchTimer);
    searchTimer = setTimeout(
      () => track("search", { results: Number(data?.total) || 0 }),
      1500,
    );
  }
}
// Sent once per browser session, for pages that can be reloaded.
export function trackOnce(name, params) {
  if (!active()) return;
  try {
    const key = "hotcollect-sent-" + name;
    if (sessionStorage.getItem(key)) return;
    if (track(name, params)) sessionStorage.setItem(key, "1");
  } catch {
    // Without session storage the event is left out rather than repeated.
  }
}
