import { ApiError, onSessionExpired, request, setToken } from "@/lib/api";
import { apple, readCallback, signInWithApple, signInWithGoogle } from "@/lib/auth";
import { addCollectionWithGarages, addToGarages } from "@/lib/collect";
import { catalogParams, collectionChips, collectionStat, pickCollection } from "@/lib/filters";
import { isPublicRoute, toRoute } from "@/lib/links";
import { defaultInstance, parsePrice } from "@/lib/tools";
import { pickPhoto } from "@/lib/photo";
import * as ImagePicker from "expo-image-picker";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { fakeBackend } from "./helpers";

jest.mock("expo-secure-store", () => ({ AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1, setItemAsync: jest.fn(async () => undefined), getItemAsync: jest.fn(async () => null), deleteItemAsync: jest.fn(async () => undefined) }));
const mockApple = { native: true, signIn: jest.fn() };
jest.mock("expo", () => {
  const actual = jest.requireActual("expo");
  return { ...actual, requireOptionalNativeModule: (name: string) => (name === "ExpoAppleAuthentication" ? (mockApple.native ? {} : null) : actual.requireOptionalNativeModule(name)) };
});
jest.mock("expo-apple-authentication", () => ({ AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 }, signInAsync: (options: unknown) => mockApple.signIn(options) }));
jest.mock("expo-image-picker", () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock("expo-web-browser", () => ({ openAuthSessionAsync: jest.fn() }));
jest.mock("expo-crypto", () => ({ CryptoDigestAlgorithm: { SHA256: "SHA-256" }, CryptoEncoding: { BASE64: "base64" }, getRandomBytes: (n: number) => new Uint8Array(n).fill(7), digestStringAsync: jest.fn(async () => "a+b/c=") }));
const id = "11111111-2222-3333-4444-555555555555";
beforeEach(() => (setToken(null), onSessionExpired(null), jest.clearAllMocks()));

describe("api", () => {
  test("a read is retried, a write is sent only once", async () => {
    const api = fakeBackend({ "GET /lists": { error: "x", status: 503 }, "POST /lists": { error: "x", status: 503 } });
    await expect(request("/lists")).rejects.toBeInstanceOf(ApiError);
    await expect(request("/lists", { name: "a" })).rejects.toBeInstanceOf(ApiError);
    expect(api.sent("GET", "/lists")).toHaveLength(3);
    expect(api.sent("POST", "/lists")).toHaveLength(1);
    expect(api.sent("POST", "/lists")[0].headers["X-HotCollect"]).toBe("1");
  });
  test("only a session that was sent can expire", async () => {
    fakeBackend({ "GET /lists": { error: "x", status: 401 } });
    const expired = jest.fn();
    onSessionExpired(expired);
    await expect(request("/lists")).rejects.toMatchObject({ status: 401 });
    expect(expired).not.toHaveBeenCalled();
    setToken("t");
    await expect(request("/lists")).rejects.toMatchObject({ status: 401 });
    expect(expired).toHaveBeenCalledTimes(1);
  });
});
describe("apple sign-in", () => {
  test("the code goes to the server with the raw nonce; Apple sees only its hash", async () => {
    const api = fakeBackend({ "POST /auth/mobile/apple": { token: "session" } });
    mockApple.signIn.mockResolvedValue({ user: "ignored", identityToken: "ignored", authorizationCode: "one", fullName: { givenName: "Ada", familyName: null } });
    expect(await signInWithApple()).toBe(true);
    expect(mockApple.signIn.mock.calls[0][0].nonce).toBe("a+b/c=");
    expect(api.calls[0].body).toEqual({ code: "one", nonce: expect.stringMatching(/^[\w-]{43}$/), name: "Ada" });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("hotcollect.session", "session", expect.anything());
  });
  test("cancelling signs nobody in, and a build without the module says so", async () => {
    const api = fakeBackend({});
    mockApple.signIn.mockRejectedValue(Object.assign(new Error("x"), { code: "ERR_REQUEST_CANCELED" }));
    expect(await signInWithApple()).toBe(false);
    mockApple.native = false;
    expect(apple()).toBeNull();
    await expect(signInWithApple()).rejects.toThrow("kullanılamıyor");
    mockApple.native = true;
    expect(api.calls).toHaveLength(0);
  });
});
describe("google sign-in", () => {
  const open = WebBrowser.openAuthSessionAsync as jest.Mock;
  const state = "H".repeat(32);
  test("a closed browser signs nobody in", async () => {
    const api = fakeBackend({});
    open.mockResolvedValue({ type: "cancel" });
    expect(await signInWithGoogle()).toBe(false);
    expect(api.calls).toHaveLength(0);
  });
  test("the one-time code is exchanged with the verifier and the token goes to secure storage", async () => {
    const api = fakeBackend({ "POST /auth/mobile/token": { token: "session" } });
    open.mockResolvedValue({ type: "success", url: `hotcollect://auth?code=one&state=${state}` });
    expect(await signInWithGoogle()).toBe(true);
    expect(open.mock.calls[0][0]).toContain("/auth/mobile?state=" + state + "&code_challenge=a-b_c");
    expect(api.calls[0].body).toEqual({ code: "one", verifier: expect.stringMatching(/^[\w-]{64}$/) });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith("hotcollect.session", "session", expect.anything());
  });
  test("a callback of another sign-in is refused before any exchange", async () => {
    const api = fakeBackend({});
    open.mockResolvedValue({ type: "success", url: "hotcollect://auth?code=one&state=other" });
    await expect(signInWithGoogle()).rejects.toThrow("Giriş doğrulanamadı");
    expect(api.calls).toHaveLength(0);
    expect(() => readCallback(`hotcollect://auth?error=google&state=${state}`, state)).toThrow("tamamlanamadı");
  });
});
describe("collection", () => {
  test("a failed garage share never creates the copy again", async () => {
    let broken = true;
    const api = fakeBackend({ "POST /collection": { id: "1" }, "POST /community/spaces/b": () => (broken ? { error: "x", status: 500 } : {}) });
    const result = await addCollectionWithGarages({ variantId: "v", instance: defaultInstance, addCopy: false }, ["a", "b"]);
    expect(result.failed).toEqual(["b"]);
    broken = false;
    expect(await addToGarages("v", result.failed)).toEqual([]);
    expect(api.sent("POST", "/collection")).toHaveLength(1);
    expect(api.sent("POST", "/community/spaces/a")).toHaveLength(1);
  });
  test("an unknown price stays unknown", () => {
    expect(parsePrice("")).toBeNull();
    expect(parsePrice("12,50")).toBe(12.5);
  });
});
describe("filters", () => {
  test("a statistic opens as one chip and leaves completely", () => {
    const f = collectionStat("seriesScope", "HW Art Cars", { scopeYear: 2024, scopeSegment: null });
    expect(f).toMatchObject({ stat: "seriesScope", scopeYear: "2024" });
    const chips = collectionChips({ ...f, brand: "Hot Wheels" });
    const stat = chips.find((c) => c.id !== "brand")!;
    expect(stat.without).toEqual({ brand: "Hot Wheels" });
  });
  test("a collection value that contains the separator is kept whole", () => {
    expect(collectionChips(pickCollection({ series: "A|B" })).map((c) => c.label)).toEqual(["A|B"]);
  });
  test("the plain catalog asks for pictures, a search does not", () => {
    const view = { filters: {}, term: "", sort: "random", seed: "s", page: 1, pageSize: 30 };
    expect(catalogParams(view)).toMatchObject({ withImage: true, seed: "s" });
    expect(catalogParams({ ...view, term: "camaro" })).not.toHaveProperty("withImage");
  });
});
describe("links", () => {
  test.each([
    ["https://example.com/u/ali", "/u/ali"],
    [`/garaj/${id}`, `/garaj/${id}`],
    [`/u/ali?list=${id}`, `/u/ali?list=${id}`],
    [`#vehicle/${id}`, `/vehicle/${id}`],
    [`hotcollect://vehicle/${id}`, `/vehicle/${id}`],
    [`#community?topic=${id}`, `/topic/${id}`],
    ["#community-moderation", "/admin/moderation"],
    ["#vehicle/../../x", "/catalog"],
    ["https://evil.test/unknown", "/"],
  ])("%s", (from, to) => expect(toRoute(from)).toBe(to));
  test("only shared pages open without an account", () => {
    expect(["/u/ali", `/garaj/${id}`, `/topic/${id}`, "/help"].every(isPublicRoute)).toBe(true);
    expect(["/collection", `/vehicle/${id}`, "/admin", "/settings"].some(isPublicRoute)).toBe(false);
  });
});

test("a link opened while signed out is kept until sign-in and used once", () => {
  const { redirectSystemPath } = require("@/app/+native-intent") as typeof import("@/app/+native-intent");
  const { pending, takePending } = require("@/lib/pending") as typeof import("@/lib/pending");
  pending.signedIn = false;
  expect(redirectSystemPath({ path: "hotcollect://admin-users", initial: false })).toBe("/welcome");
  expect(takePending("/welcome")).toBe("/admin/users");
  expect(takePending("/welcome")).toBeNull();
  // On a cold start the router opens the screen itself, so it is not opened twice.
  expect(redirectSystemPath({ path: "hotcollect://admin-users", initial: true })).toBe("/admin/users");
  expect(takePending("/admin/users")).toBeNull();
  // The sign-in answer never replaces the stored target.
  redirectSystemPath({ path: "hotcollect://lists", initial: false });
  expect(redirectSystemPath({ path: "hotcollect://auth?code=x&state=y", initial: false })).toBeNull();
  expect(pending.route).toBe("/lists");
  pending.route = null;
});
test("a store build allows no plain HTTP, no backup and no development link", () => {
  const load = (env: Record<string, string>) => {
    const before = { ...process.env };
    Object.assign(process.env, env);
    try {
      let config: any;
      jest.isolateModules(() => void (config = require("../app.config").default));
      return config;
    } finally {
      process.env = before;
    }
  };
  const store = load({ APP_ENV: "production", EXPO_PUBLIC_API_URL: "https://api.example.com" });
  expect(store.ios.infoPlist.NSAppTransportSecurity).toEqual({ NSAllowsArbitraryLoads: false, NSAllowsLocalNetworking: false });
  expect(store.plugins).toContainEqual(["expo-dev-client", { addGeneratedScheme: false }]);
  expect(store.android.allowBackup).toBe(false);
  expect(store.android.blockedPermissions).toContain("android.permission.SYSTEM_ALERT_WINDOW");
  expect(() => load({ APP_ENV: "production", EXPO_PUBLIC_API_URL: "http://api.example.com" })).toThrow("https://");
});
test("a photo the system cannot open gives a clear message instead of a technical one", async () => {
  (ImagePicker.launchImageLibraryAsync as jest.Mock).mockRejectedValue(new Error("Call to function 'ExponentImagePicker…' has been rejected."));
  await expect(pickPhoto()).rejects.toThrow("Fotoğraf açılamadı.");
});

test("every admin screen has a title in the navigator", () => {
  const { readdirSync, readFileSync } = jest.requireActual<typeof import("fs")>("fs");
  const layout = readFileSync("src/app/_layout.tsx", "utf8");
  const screens = (readdirSync("src/app/admin", { recursive: true }) as string[]).filter((f) => f.endsWith(".tsx")).map((f) => "admin/" + f.replace(/\.tsx$/, ""));
  expect(screens).toContain("admin/missing/[id]");
  expect(screens.filter((name) => !layout.includes(`name="${name}"`))).toEqual([]);
});
