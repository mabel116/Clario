import { describe, expect, it } from 'vitest';
import {
  STALE_SYNC_THRESHOLD_MS,
  formatAbsoluteSyncTime,
  formatRelativeSyncTime,
  isSyncStale,
} from '../src/lib/sync/format';

describe('Sync Timestamp Formatter Utilities', () => {
  // Local fixed reference: Dec 30, 2026 at 14:00:00
  const now = new Date(2026, 11, 30, 14, 0, 0);
  const nowMs = now.getTime();

  describe('isSyncStale', () => {
    it('treats null as stale', () => {
      expect(isSyncStale(null, nowMs)).toBe(true);
    });

    it('treats 59 minutes ago as fresh', () => {
      const fiftyNineMinAgo = new Date(nowMs - 59 * 60 * 1000);
      expect(isSyncStale(fiftyNineMinAgo, nowMs)).toBe(false);
    });

    it('treats 60 minutes ago (threshold) and older as stale', () => {
      const sixtyMinAgo = new Date(nowMs - STALE_SYNC_THRESHOLD_MS);
      const older = new Date(nowMs - 2 * STALE_SYNC_THRESHOLD_MS);
      expect(isSyncStale(sixtyMinAgo, nowMs)).toBe(true);
      expect(isSyncStale(older, nowMs)).toBe(true);
    });
  });

  describe('formatRelativeSyncTime', () => {
    it('returns Never for null', () => {
      expect(formatRelativeSyncTime(null, nowMs)).toBe('Never');
    });

    it('clamps negative clock skew to Just now', () => {
      const future = new Date(nowMs + 30_000);
      expect(formatRelativeSyncTime(future, nowMs)).toBe('Just now');
    });

    it('formats sub-5s, seconds, minutes, hours, and days cleanly', () => {
      expect(formatRelativeSyncTime(new Date(nowMs - 4 * 1000), nowMs)).toBe('Just now');
      expect(formatRelativeSyncTime(new Date(nowMs - 45 * 1000), nowMs)).toBe('45s ago');
      expect(formatRelativeSyncTime(new Date(nowMs - 12 * 60 * 1000), nowMs)).toBe('12m ago');
      expect(formatRelativeSyncTime(new Date(nowMs - 3 * 60 * 60 * 1000), nowMs)).toBe('3h ago');
      expect(formatRelativeSyncTime(new Date(nowMs - 2 * 24 * 60 * 60 * 1000), nowMs)).toBe('2d ago');
    });

    it('formats 11046m ago (~7.67 days) as short day-month instead of huge minute count', () => {
      const oldSync = new Date(nowMs - 11046 * 60 * 1000); // Dec 22, 2026 at 21:54
      expect(formatRelativeSyncTime(oldSync, nowMs)).toBe('22 Dec');
    });

    it('includes year for prior calendar years', () => {
      const priorYear = new Date(2025, 11, 22, 21, 56, 0);
      expect(formatRelativeSyncTime(priorYear, nowMs)).toBe('22 Dec, 2025');
    });
  });

  describe('formatAbsoluteSyncTime', () => {
    it('returns Not yet synced for null', () => {
      expect(formatAbsoluteSyncTime(null, nowMs)).toBe('Not yet synced');
    });

    it('formats same day as Today at <time>', () => {
      const todayMorning = new Date(2026, 11, 30, 9, 5, 0);
      expect(formatAbsoluteSyncTime(todayMorning, nowMs)).toBe('Today at 9:05 AM');
    });

    it('formats previous day as Yesterday at <time>', () => {
      const yesterdayEvening = new Date(2026, 11, 29, 21, 56, 0);
      expect(formatAbsoluteSyncTime(yesterdayEvening, nowMs)).toBe('Yesterday at 9:56 PM');
    });

    it('formats earlier same-year date without year', () => {
      const dec22 = new Date(2026, 11, 22, 21, 56, 0);
      expect(formatAbsoluteSyncTime(dec22, nowMs)).toBe('22 Dec at 9:56 PM');
    });

    it('formats prior-year date with year', () => {
      const priorYear = new Date(2025, 11, 22, 21, 56, 0);
      expect(formatAbsoluteSyncTime(priorYear, nowMs)).toBe('22 Dec, 2025 at 9:56 PM');
    });
  });
});
