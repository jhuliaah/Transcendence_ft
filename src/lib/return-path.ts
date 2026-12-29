const BASE = 'http://internal.invalid';

/**
 * Where to send someone after signing in. The value comes from the address bar, so only a path
 * inside this app is accepted; anything else goes to the home page.
 */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value?.startsWith('/')) return '/';

  try {
    const url = new URL(value, BASE);
    const path = url.pathname + url.search;

    // "//host" would be read by the browser as another site.
    return url.origin === BASE && !path.startsWith('//') ? path : '/';
  } catch {
    return '/';
  }
}

/** The query that carries the return path from one sign-in page to the next. */
export function returnQuery(path: string): '' | `?next=${string}` {
  return path === '/' ? '' : `?next=${encodeURIComponent(path)}`;
}
