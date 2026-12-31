/** Turns web addresses (paths, hash routes, notification targets) into app routes. */
const PAGES: Record<string, string> = {
  home: "/",
  catalog: "/catalog",
  scan: "/scan",
  collection: "/collection",
  lists: "/lists",
  stats: "/stats",
  scans: "/scans",
  requests: "/requests",
  notifications: "/notifications",
  profile: "/settings",
  "garage-settings": "/garage-settings",
  help: "/help",
  pro: "/pro",
  admin: "/admin",
  "admin-review": "/admin/review",
  "admin-problems": "/admin/problems",
  "admin-missing": "/admin/missing",
  "admin-scans": "/admin/scans",
  "admin-users": "/admin/users",
  "admin-plans": "/admin/plans",
  "admin-ads": "/admin/ads",
  "admin-analytics": "/admin/analytics",
  "admin-site": "/admin/site",
  "admin-seo": "/admin/seo",
  "admin-scan-rules": "/admin/scan-rules",
  "admin-diagnostics": "/admin/diagnostics",
  "admin-admins": "/admin/admins",
  "community-moderation": "/admin/moderation",
};
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NAME = /^[^/\\?#\s]{1,60}$/;
export const isId = (value: unknown): value is string => typeof value === "string" && ID.test(value);

const parse = (text: string) => {
  const out: Record<string, string> = {};
  for (const part of text.split("&")) {
    if (!part) continue;
    const [k, ...v] = part.split("=");
    try {
      out[decodeURIComponent(k)] = decodeURIComponent(v.join("=").replace(/\+/g, " "));
    } catch {
      // A malformed value is ignored instead of breaking the link.
    }
  }
  return out;
};
export const parseQuery = parse;

/** `f` holds the whole filter query, so a new link always replaces the previous filters. */
export const catalogRoute = (filters: string) => `/catalog?f=${encodeURIComponent(filters)}&k=${Date.now()}`;
export const collectionRoute = (filters: string) => `/collection?f=${encodeURIComponent(filters)}&k=${Date.now()}`;

export function toRoute(address: string | null | undefined): string {
  if (!address) return "/community";
  const local = address.replace(/^hotcollect:\/\/\/?/i, "/").replace(/^https?:\/\/[^/?#]+/i, "") || "/";
  const [beforeHash, hash = ""] = local.split("#");
  const [path, search = ""] = beforeHash.split("?");
  const place = path.match(/^\/(u|garaj)\/([^/]+)\/?$/);
  if (place) {
    let name = place[2];
    try {
      name = decodeURIComponent(name);
    } catch {}
    if (!NAME.test(name)) return "/";
    const list = parse(search).list;
    return `/${place[1]}/${encodeURIComponent(name)}` + (isId(list) ? `?list=${list}` : "");
  }
  // App-scheme links use the hash names as paths: hotcollect://vehicle/{id}
  const [target, params = ""] = hash ? hash.split("?") : [path.replace(/^\//, ""), search];
  const [page, id] = target.split("/");
  const values = parse(params);
  if (page === "vehicle") return isId(id) ? `/vehicle/${id}` : "/catalog";
  if (page === "admin-missing" && isId(id)) return `/admin/missing/${id}`;
  if (page === "topic") return isId(id) ? `/topic/${id}` : "/community?tab=topics";
  if (page === "lists" && id) return isId(id) ? `/lists/${id}` : "/lists";
  if (page === "community") {
    if (isId(values.topic)) return `/topic/${values.topic}`;
    return ["feed", "following", "explore", "topics"].includes(values.tab) ? `/community?tab=${values.tab}` : "/community";
  }
  if (page === "series" && values.name)
    return "/series?" + ["name", "year", "segment"].filter((k) => values[k] !== undefined).map((k) => `${k}=${encodeURIComponent(values[k])}`).join("&");
  // The home-screen widget: hotcollect://scan?type=carded&from=widget
  const scan = page === "scan" ? { carded: "Carded", loose: "Loose" }[values.type] : undefined;
  if (scan) return `/scan?type=${scan}&k=${Date.now()}` + (values.from === "widget" ? "&from=widget" : "");
  if (page === "catalog" && params) return catalogRoute(params);
  if (page === "collection" && params) return collectionRoute(params);
  return PAGES[page] ?? "/";
}
/** Routes a visitor may open without signing in. */
export const isPublicRoute = (route: string) => /^\/(u|garaj|topic)\/|^\/(help|explore)\b/.test(route);
