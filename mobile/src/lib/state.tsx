import { synchronizeLocale } from "./i18n";
import { t as _t } from "./locale-core";
import { useLocale as useHCTranslation } from "./i18n";
import { Image } from "expo-image";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, AppState, useColorScheme } from "react-native";
import { type Colors, palettes, resolveTheme, type ThemeChoice } from "@/ui/theme";
import { ApiError, hasToken, isAbort, onSessionExpired, request, type Row } from "./api";
import type { Ads } from "./ads";
import { forgetSession, restoreSession, signInWithApple, signInWithGoogle } from "./auth";
import { pending } from "./pending";
import { usePreference } from "./storage";

export type Session = {
  authenticated: boolean;
  locale?:string|null;
  localeVersion?:number;
  name?: string | null;
  email?: string | null;
  picture?: string | null;
  admin?: boolean;
  owner?: boolean;
  moderator?: boolean;
  permissions?: string[];
  publicId?: string;
  accountStatus?: string;
  mock?: boolean;
  google?: boolean;
  /** Additive; an older server does not send it, so the button stays hidden. */
  apple?: boolean;
  plan?: "Pro" | "Standard";
  /** Null for Pro members and when ads are off. */
  ads?: Ads | null;
  /** Photo analysis runs on Google's free service, which needs a wider permission. */
  aiTrial?: boolean;
};
export const DELETE_PHRASE = "HESABIMI SİL";
/** Menu visibility only. The backend checks the current permission on every request. */
export const can = (session: Session | null, permission: string) =>
  Boolean(session?.owner || session?.permissions?.includes(permission));

type App = {
  session: Session | null;
  sessionError: string;
  loadSession: () => Promise<void>;
  signedIn: boolean;
  signIn: (provider?: "google" | "apple") => Promise<boolean>;
  signingIn: boolean;
  signOut: () => Promise<void>;
  /** Ends the local side after the server has erased the account. */
  deleteAccount: () => Promise<boolean>;
  mine: Row | null;
  mineState: ResourceState<Row>;
  lists: Row[];
  /** Plan, AI scans left and subscription; null until loaded. */
  membership: Row | null;
  pro: boolean;
  revision: number;
  refresh: () => void;
  busy: boolean;
  act: <T>(fn: () => Promise<T>, message?: string) => Promise<T | true | false>;
  toast: string;
  notify: (text: string) => void;
  wish: (item: Row) => Promise<void>;
  collecting: Row | null;
  collect: (item: Row | null) => void;
  picking: Row | null;
  chooseList: (item: Row | null) => void;
  comparisonIds: string[];
  toggleComparison: (id: string) => void;
  clearComparison: () => void;
  theme: ThemeChoice;
  setTheme: (value: ThemeChoice) => void;
  dark: boolean;
  colors: Colors;
};
export const AppContext = createContext<App | null>(null);
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error(_t("m_56f5228e"));
  return value;
}
export const useColors = () => useApp().colors;

export type ResourceState<T> = { data: T | null; loading: boolean; error: string | null };
/** Loads one address; a refresh keeps the current content on screen. A null path loads nothing. */
export function useResource<T = any>(path: string | null, revision = 0): ResourceState<T> {
  const [state, setState] = useState<ResourceState<T> & { path: string | null }>({ path, data: null, loading: !!path, error: null });
  useEffect(() => {
    if (!path) return setState({ path, data: null, loading: false, error: null });
    const controller = new AbortController();
    setState((old) => (old.path === path && old.data !== null ? { ...old, loading: true, error: null } : { path, data: null, loading: true, error: null }));
    request<T>(path, undefined, undefined, controller.signal)
      .then((data) => !controller.signal.aborted && setState({ path, data, loading: false, error: null }))
      .catch((e: Error) => {
        // Content already on screen stays there when only the refresh failed.
        if (!isAbort(e)) setState((old) => ({ path, data: e instanceof ApiError && e.status === 0 ? old.data : null, loading: false, error: e.message }));
      });
    return () => controller.abort();
  }, [path, revision]);
  // The first render after an address change must not show the previous content.
  return state.path === path ? state : { data: null, loading: !!path, error: null };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  useHCTranslation(["common"]);

  const [session, setSession] = useState<Session | null>(null);
  const [sessionError, setSessionError] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [toast, setToast] = useState("");
  const [collecting, collect] = useState<Row | null>(null);
  const [picking, chooseList] = useState<Row | null>(null);
  const [comparisonIds, setComparisonIds] = useState<string[]>([]);
  const [theme, setTheme] = usePreference<ThemeChoice>("hotcollect-theme", "system");
  const scheme = resolveTheme(theme, useColorScheme() as "light" | "dark" | null);
  // A ref locks at once; state alone would let a fast second tap through.
  const lock = useRef(false);

  const refresh = useCallback(() => setRevision((v) => v + 1), []);
  const notify = useCallback((text: string) => {
    setToast(text);
    if (text) AccessibilityInfo.announceForAccessibility(text);
  }, []);
  const loadSession = useCallback(async () => {
    try {
      const next=await request<Session>("/session");
      setSession(next);
      await synchronizeLocale(next);
      setSessionError("");
    } catch (e) {
      setSessionError((e as Error).message);
    }
  }, []);
  const dropAccount = useCallback(() => {
    collect(null);
    chooseList(null);
    setComparisonIds([]);
    // Private photos of one account must not remain for the next one.
    void Image.clearMemoryCache();
    void Image.clearDiskCache();
  }, []);

  useEffect(() => {
    onSessionExpired(() => {
      pending.route = "expired";
      void forgetSession().then(() => {
        dropAccount();
        setSession((old) => ({ authenticated: false, google: true, mock: old?.mock }));
        notify(_t("m_302ce154"));
        void loadSession();
      });
    });
    restoreSession()
      .catch(() => undefined)
      .then(loadSession);
    return () => onSessionExpired(null);
  }, [dropAccount, loadSession, notify]);
  useEffect(() => {
    // Roles and account status may change while the app is in the background.
    let left = 0;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "background") left = Date.now();
      else if (state === "active" && left && Date.now() - left > 60_000) {
        left = 0;
        void loadSession();
        refresh();
      }
    });
    return () => sub.remove();
  }, [loadSession, refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const act = useCallback<App["act"]>(async (fn, message) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    try {
      const result = await fn();
      refresh();
      if (message) notify(message);
      return result ?? true;
    } catch (e) {
      notify((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }, [notify, refresh]);

  const signedIn = Boolean(session?.authenticated && (!session.accountStatus || session.accountStatus === "Active"));
  const listState = useResource<Row[]>(signedIn ? "/lists" : null, revision);
  const mineState = useResource<Row>(signedIn ? "/community/mine" : null, revision);
  const lists = listState.data ?? [];
  const membership = useResource<Row>(signedIn ? "/membership" : null, revision).data;
  const pro = signedIn && (membership?.plan ?? session?.plan) === "Pro";

  const value: App = useMemo(
    () => ({
      session, sessionError, loadSession, signedIn, signingIn,
      signIn: async (provider = "google") => {
        if (lock.current) return false;
        lock.current = true;
        setSigningIn(true);
        try {
          if (!(await (provider === "apple" ? signInWithApple() : signInWithGoogle()))) {
            notify(_t("m_572df774"));
            return false;
          }
          dropAccount();
          await loadSession();
          refresh();
          return true;
        } catch (e) {
          notify((e as Error).message);
          return false;
        } finally {
          lock.current = false;
          setSigningIn(false);
        }
      },
      signOut: async () => {
        await act(async () => {
          // The server ends the session first, so a copied token stops working too.
          if (hasToken()) await request("/logout", {});
          await forgetSession();
          pending.route = null;
          dropAccount();
          await loadSession();
        });
      },
      deleteAccount: async () => Boolean(await act(async () => {
        await request("/account/delete", { confirmation: DELETE_PHRASE });
        await forgetSession();
        pending.route = null;
        dropAccount();
        await loadSession();
      }, _t("m_5980e51e"))),
      mine: mineState.data, mineState, lists, membership, pro, revision, refresh, busy, act, toast, notify,
      wish: async (item) => {
        const list = lists.find((l) => l.kind === "wishlist");
        if (!list) return notify(_t("m_286d99f2"));
        await act(() => request(`/lists/${list.id}/items`, { variantId: item.variant_id }), _t("m_3f348c4c"));
      },
      collecting, collect, picking, chooseList, comparisonIds,
      toggleComparison: (id) => {
        if (comparisonIds.includes(id)) setComparisonIds(comparisonIds.filter((x) => x !== id));
        else if (comparisonIds.length >= 4) notify(_t("m_f6f982aa"));
        else setComparisonIds([...comparisonIds, id]);
      },
      clearComparison: () => setComparisonIds([]),
      theme, setTheme, dark: scheme === "dark", colors: palettes[scheme],
    }),
    [session, sessionError, signedIn, signingIn, mineState, lists, membership, pro, revision, busy, toast, collecting, picking, comparisonIds, theme, scheme, act, dropAccount, loadSession, notify, refresh, setTheme],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

/** Opens Google sign-in and then continues at the given route (or stays on the current public screen). */
export function useSignInTo() {
  const { signIn } = useApp();
  return async (route: string | null = null) => {
    pending.route = route;
    if (!(await signIn())) pending.route = null;
  };
}
