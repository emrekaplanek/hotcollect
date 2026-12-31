import { getCulture } from "./locale-core";
import { t as _t } from "./locale-core";
import { API_URL } from "./config";

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
    this.name = "ApiError";
  }
}
export type Row = Record<string, any>;

let token: string | null = null;
let onExpired: (() => void) | null = null;
export const setToken = (value: string | null) => void (token = value);
export const hasToken = () => token !== null;
export const onSessionExpired = (handler: (() => void) | null) => void (onExpired = handler);
// Image requests carry the same session as API calls.
export const authHeaders = (): Record<string, string> => (token ? { Authorization: `Bearer ${token}` } : {});
export const apiImage = (path: string) => ({ uri: `${API_URL}/api/v1${path}`, headers: authHeaders() });

const READ_TIMEOUT = 20_000;
const WRITE_TIMEOUT = 75_000;
const RETRY_DELAYS = [400, 1200];
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
export const isAbort = (e: unknown) => e instanceof Error && e.name === "AbortError";
const abortError = () => Object.assign(new Error(_t("m_c6ffe0f9")), { name: "AbortError" });

async function once(url: string, init: RequestInit, timeout: number, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) throw abortError();
  signal?.addEventListener("abort", cancel);
  const timer = setTimeout(cancel, timeout);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch {
    if (signal?.aborted) throw abortError();
    throw new ApiError(
      controller.signal.aborted
        ? _t("m_7bd1e6e3")
        : _t("m_1c57b5e3"),
      0,
    );
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}

/** Calls the backend. Only GET requests are retried: a repeated write could save something twice. */
export async function call<T = any>(url: string, body?: unknown, method?: string, signal?: AbortSignal): Promise<T> {
  const verb = method ?? (body === undefined ? "GET" : "POST");
  const read = verb === "GET";
  const sent = token;
  const init: RequestInit = {
    method: verb,
    credentials: "omit",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-HotCollect": "1", "Accept-Language": getCulture(), "X-HotCollect-Locale": getCulture(), ...authHeaders() },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  for (let attempt = 0; ; attempt++) {
    const last = !read || attempt >= RETRY_DELAYS.length;
    let response: Response;
    try {
      response = await once(API_URL + url, init, read ? READ_TIMEOUT : WRITE_TIMEOUT, signal);
    } catch (e) {
      if (isAbort(e) || last) throw e;
      await wait(RETRY_DELAYS[attempt]);
      continue;
    }
    if (!last && [502, 503, 504].includes(response.status)) {
      await wait(RETRY_DELAYS[attempt]);
      continue;
    }
    if (response.status === 204) return null as T;
    const data = await response.json().catch(() => ({}));
    if (response.ok) return data as T;
    // Only the session that made the request may be ended by its answer.
    if (response.status === 401 && sent && sent === token) onExpired?.();
    throw new ApiError(
      data.error ||
        (response.status === 401
          ? _t("m_056a3b09")
          : response.status === 429
            ? _t("m_0a63dab3")
            : _t("m_ce89a581")),
      response.status,
      data.code,
    );
  }
}
export const request = <T = any>(path: string, body?: unknown, method?: string, signal?: AbortSignal) =>
  call<T>("/api/v1" + path, body, method, signal);

export const query = (values: Record<string, unknown>) =>
  Object.entries(values)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
