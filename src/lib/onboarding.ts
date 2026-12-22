const ONBOARDING_KEY_PREFIX = 'clario_onboarding_done_';

/**
 * Returns true if the given user has already completed or skipped onboarding on this device.
 * SSR-safe and fails toward false on storage errors or missing userId.
 */
export function isOnboardingDone(userId: string | null | undefined): boolean {
  if (typeof window === 'undefined' || !userId || !userId.trim()) {
    return false;
  }
  try {
    return window.localStorage.getItem(`${ONBOARDING_KEY_PREFIX}${userId.trim()}`) === '1';
  } catch {
    return false;
  }
}

/**
 * Marks onboarding as completed or skipped for the given user on this device.
 * SSR-safe and ignores storage errors (e.g. private browsing quota restrictions).
 */
export function markOnboardingDone(userId: string | null | undefined): void {
  if (typeof window === 'undefined' || !userId || !userId.trim()) {
    return;
  }
  try {
    window.localStorage.setItem(`${ONBOARDING_KEY_PREFIX}${userId.trim()}`, '1');
  } catch {
    // Non-blocking
  }
}
