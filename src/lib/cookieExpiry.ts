// True when the cookie's expiry has passed. No expiry (session cookie) or an
// unreadable date never counts as expired. Kept apart from cookieJar.ts so the
// data layer can use it without an import cycle.
export function isCookieExpired(expiresAt?: string | null): boolean {
  if (!expiresAt) return false;
  const t = new Date(expiresAt).getTime();
  if (Number.isNaN(t)) return false;
  return t < Date.now();
}
