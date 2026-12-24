import { isPublicRoute, toRoute } from "@/lib/links";
import { pending } from "@/lib/pending";

/** Every incoming link passes here before navigation. */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    // The sign-in answer belongs to the open browser session, not to a screen.
    if (/^hotcollect:\/\/\/?auth\b/i.test(path)) return null;
    // The development client starts the app with its own address.
    if (/expo-development-client/.test(path)) return "/";
    const route = toRoute(path);
    pending.route = pending.signedIn || isPublicRoute(route) || route === "/" ? null : route;
    // A signed-out app cannot open the target yet; the sign-in screen leads there.
    return pending.route && !initial ? "/welcome" : route;
  } catch {
    return "/";
  }
}
