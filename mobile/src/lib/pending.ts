/** The place a visitor wanted to open. It is used once, right after sign-in. */
export const pending: { route: string | null; signedIn: boolean } = { route: null, signedIn: false };
export const takePending = () => {
  const route = pending.route;
  pending.route = null;
  return route;
};
