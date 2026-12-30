'use client';

import React, { useEffect, useState } from 'react';
import { useSyncStatus } from '../lib/sync/hooks';
import {
  formatAbsoluteSyncTime,
  formatRelativeSyncTime,
  isSyncStale,
} from '../lib/sync/format';
import { cn } from '../lib/utils';

export function SyncIndicator({ className }: { className?: string } = {}) {
  const { connected, lastSyncedAt, pendingUploads } = useSyncStatus();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const refreshNow = () => setNowMs(Date.now());
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshNow();
      }
    };

    refreshNow();
    const interval = window.setInterval(refreshNow, 15000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', refreshNow);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', refreshNow);
    };
  }, [lastSyncedAt]);

  const stale = isSyncStale(lastSyncedAt, nowMs);
  const showSubline = !connected || stale;
  const sublineText = !lastSyncedAt
    ? 'Not synced yet'
    : `Last synced ${formatRelativeSyncTime(lastSyncedAt, nowMs)}`;
  const tooltipText = lastSyncedAt
    ? `Last synced ${formatAbsoluteSyncTime(lastSyncedAt, nowMs)}`
    : 'Not synced yet';

  return (
    <div
      title={tooltipText}
      className={cn('flex items-center gap-2 text-left', className)}
    >
      <span
        className={cn(
          'h-2 w-2 rounded-full shrink-0',
          connected ? 'bg-emerald-500' : 'bg-amber-500'
        )}
      />
      <div className="flex flex-col">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-gray-700 dark:text-zinc-300">
            {connected ? 'Connected' : 'Offline'}
          </span>
          {pendingUploads > 0 && (
            <span className="text-[11px] text-amber-500 dark:text-amber-400 font-medium tabular-nums">
              ({pendingUploads} queued)
            </span>
          )}
        </div>
        {showSubline && (
          <span className="text-[11px] text-gray-500 dark:text-zinc-400 tabular-nums">
            {sublineText}
          </span>
        )}
      </div>
    </div>
  );
}

