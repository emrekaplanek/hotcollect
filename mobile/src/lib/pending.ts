/** The place a visitor wanted to open. It is used once, right after sign-in. */
export const pending: { route: string | null; signedIn: boolean } = { route: null, signedIn: false };
/** Takes the stored target. Null when there is none, or when the router has already opened it on a cold start. */
export const takePending = (pathname: string) => {
  const route = pending.route;
  pending.route = null;
  return route && route.split("?")[0] !== pathname ? route : null;
};
