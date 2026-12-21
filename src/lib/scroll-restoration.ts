/**
 * SSR-safe sessionStorage helpers for saving and restoring list scroll positions
 * inside `#clario-main-scroll` across detail/edit navigation.
 */

const STORAGE_PREFIX = 'clario:list-scroll:';
const MAX_AGE_MS = 10 * 60 * 1000; // 10 minutes
const EPHEMERAL_PARAMS = ['paymentId', 'id'];

interface StoredScrollEntry {
  scrollTop: number;
  ts: number;
}

function getStorageKey(listKey: string): string {
  return `${STORAGE_PREFIX}${listKey}`;
}

/**
 * Builds a normalized list key from pathname and query params,
 * excluding ephemeral drawer params (`paymentId`, `id`) and omitting `page=1`.
 */
export function buildListScrollKey(
  pathname: string,
  searchParams: URLSearchParams | string
): string {
  const rawQuery =
    typeof searchParams === 'string'
      ? searchParams.startsWith('?')
        ? searchParams.slice(1)
        : searchParams
      : searchParams.toString();

  const sp = new URLSearchParams(rawQuery);
  for (const param of EPHEMERAL_PARAMS) {
    sp.delete(param);
  }
  const page = sp.get('page');
  if (!page || page === '1') {
    sp.delete('page');
  }
  sp.sort();
  const qs = sp.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Persists a positive scroll offset for the given listKey. Removes the entry if scrollTop <= 0.
 */
export function saveListScroll(listKey: string, scrollTop: number): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getStorageKey(listKey);
    if (!Number.isFinite(scrollTop) || scrollTop <= 0) {
      window.sessionStorage.removeItem(key);
      return;
    }
    const payload: StoredScrollEntry = {
      scrollTop: Math.round(scrollTop),
      ts: Date.now(),
    };
    window.sessionStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Ignore storage quota/privacy mode errors
  }
}

/**
 * Reads a saved scroll position without clearing it (so React StrictMode double-effects
 * and fast SQLite re-emissions don't prematurely discard the target offset).
 * Automatically ignores entries older than 10 minutes.
 */
export function peekListScroll(listKey: string): number | null {
  if (typeof window === 'undefined') return null;
  try {
    const key = getStorageKey(listKey);
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredScrollEntry>;
    if (
      typeof parsed.scrollTop !== 'number' ||
      typeof parsed.ts !== 'number' ||
      !Number.isFinite(parsed.scrollTop) ||
      parsed.scrollTop <= 0
    ) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    if (Date.now() - parsed.ts > MAX_AGE_MS) {
      window.sessionStorage.removeItem(key);
      return null;
    }
    return parsed.scrollTop;
  } catch {
    return null;
  }
}

/**
 * Clears any saved scroll position for the given listKey.
 */
export function clearListScroll(listKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(getStorageKey(listKey));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Captures the current `#clario-main-scroll` scrollTop right before outbound navigation.
 */
export function captureMainScroll(listKey: string): void {
  if (typeof document === 'undefined') return;
  const el = document.getElementById('clario-main-scroll');
  saveListScroll(listKey, el ? el.scrollTop : 0);
}
