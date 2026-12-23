import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { call, setToken } from "./api";
import { API_URL } from "./config";

const KEY = "hotcollect.session";
const INSTALLED = "hotcollect-installed";
export const CALLBACK = "hotcollect://auth";
const options = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

const base64url = (value: string) => value.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const random = (length: number) => Array.from(Crypto.getRandomBytes(length), (b) => alphabet[b & 63]).join("");

export async function restoreSession() {
  // The iOS keychain outlives the app; a fresh install must not resume an old session.
  if (!(await AsyncStorage.getItem(INSTALLED))) {
    await SecureStore.deleteItemAsync(KEY, options);
    await AsyncStorage.setItem(INSTALLED, "1");
  }
  setToken(await SecureStore.getItemAsync(KEY, options));
}
export async function forgetSession() {
  setToken(null);
  await SecureStore.deleteItemAsync(KEY, options);
}

/** Reads the one-time code; a callback that does not belong to this sign-in is refused. */
export function readCallback(url: string, state: string): string {
  const params = Object.fromEntries(
    (url.split("?")[1] ?? "").split("#")[0].split("&").map((p) => p.split("=").map(decodeURIComponent)),
  );
  if (params.state !== state) throw new Error("Giriş doğrulanamadı. Tekrar dene.");
  if (params.error || !params.code) throw new Error("Google girişi tamamlanamadı. Tekrar deneyebilirsin.");
  return params.code;
}

/** Google sign-in in the system browser. Returns false when the person closes it. */
export async function signInWithGoogle(): Promise<boolean> {
  const state = random(32);
  const verifier = random(64);
  const challenge = base64url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, { encoding: Crypto.CryptoEncoding.BASE64 }),
  );
  const result = await WebBrowser.openAuthSessionAsync(
    `${API_URL}/auth/mobile?state=${state}&code_challenge=${challenge}`,
    CALLBACK,
  );
  if (result.type !== "success") return false;
  const code = readCallback(result.url, state);
  const { token } = await call<{ token: string }>("/auth/mobile/token", { code, verifier });
  await SecureStore.setItemAsync(KEY, token, options);
  setToken(token);
  return true;
}
