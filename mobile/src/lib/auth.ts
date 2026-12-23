import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";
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
  await keep(token);
  return true;
}
async function keep(token: string) {
  await SecureStore.setItemAsync(KEY, token, options);
  setToken(token);
}

/** Null on Android and in builds made without the module; importing it there would stop the app. */
export const apple = (): typeof import("expo-apple-authentication") | null =>
  Platform.OS === "ios" && requireOptionalNativeModule("ExpoAppleAuthentication") ? require("expo-apple-authentication") : null;

/** Sign in with Apple. The server exchanges the one-time code itself; the app never decides who the person is. */
export async function signInWithApple(): Promise<boolean> {
  const module = apple();
  if (!module) throw new Error("Apple ile giriş bu cihazda kullanılamıyor.");
  const nonce = random(43);
  let credential;
  try {
    credential = await module.signInAsync({
      requestedScopes: [module.AppleAuthenticationScope.FULL_NAME, module.AppleAuthenticationScope.EMAIL],
      nonce: await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce),
    });
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return false;
    throw new Error("Apple girişi tamamlanamadı. Tekrar deneyebilirsin.");
  }
  if (!credential.authorizationCode) throw new Error("Apple girişi tamamlanamadı. Tekrar deneyebilirsin.");
  const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(" ");
  const { token } = await call<{ token: string }>("/auth/mobile/apple", { code: credential.authorizationCode, nonce, name });
  await keep(token);
  return true;
}
