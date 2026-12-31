import { act, render } from "@testing-library/react-native";
import React, {Suspense} from "react";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider } from "@/lib/state";

export type Call = { path: string; method: string; body: any; headers: Record<string, string> };
type Reply = unknown | ((call: Call) => unknown);
/** A small fake backend: the longest matching "METHOD /path" prefix answers. `{ status, error }` makes a failure. */
export function fakeBackend(routes: Record<string, Reply>) {
  const calls: Call[] = [];
  (globalThis as any).fetch = jest.fn(async (url: string, init: any) => {
    const call = { path: url.replace(/^https?:\/\/[^/]+/, "").replace("/api/v1", ""), method: init.method, body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers };
    calls.push(call);
    const key = Object.keys(routes).filter((k) => `${call.method} ${call.path}`.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    let data: any = key ? routes[key] : {};
    if (typeof data === "function") data = await data(call);
    const status = data?.error ? (data.status ?? 400) : 200;
    return { ok: status < 400, status, json: async () => data };
  });
  return { calls, sent: (method: string, path: string) => calls.filter((c) => c.method === method && c.path.startsWith(path)) };
}
export const member = { authenticated: true, publicId: "me", name: "Test", accountStatus: "Active", google: true, permissions: [] as string[] };
export const base = { "GET /session": member, "GET /lists": [], "GET /community/mine": { username: "test", generated: false }, "GET /hot-points": { total: 0 } };
const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
export async function show(ui: React.ReactElement) {
  const view = render(<SafeAreaProvider initialMetrics={metrics}><AppProvider><Suspense fallback={null}>{ui}</Suspense></AppProvider></SafeAreaProvider>);
  await act(async () => void (await new Promise((done) => setTimeout(done, 20))));
  return view;
}
