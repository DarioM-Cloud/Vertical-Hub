// Shared by the proxy, the session route and server components.
// `__session` is the only cookie name Firebase Hosting forwards, so the name keeps working if hosting changes.
export const SESSION_COOKIE = '__session';

// Five days, the length agreed in docs/design.md §5.1.
export const SESSION_MAX_AGE_SECONDS = 5 * 24 * 60 * 60;

// The ID token must come from a sign-in in the last five minutes.
export const RECENT_SIGN_IN_SECONDS = 5 * 60;

export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: SESSION_MAX_AGE_SECONDS,
};

/**
 * Accepts only paths on this site ("/perfil?id=1"). The value is parsed the way the browser will parse it,
 * so tricks such as "//evil.com", "/\evil.com" or a tab inside "/<tab>/evil.com" fall back to "/".
 */
export function safeNextPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return '/';

  const base = 'http://same-site.invalid';
  try {
    const url = new URL(value, base);
    return url.origin === base ? `${url.pathname}${url.search}${url.hash}` : '/';
  } catch {
    return '/';
  }
}
