import { useEffect, useState, useMemo } from 'react';
import { LiveQuery } from './types';
import { ClientRepo } from './client';
import { ClientLinkRepo } from './client-link';
import { InvoiceRepo } from './invoice';
import { PaymentRepo } from './payment';
import { DashboardRepo } from './dashboard';
import { ProfileRepo } from './profile';
import { ClientLinkRow, PaymentEventRow, ProfileRow } from '../sync/schema';
import { ClientSummary, ClientDetail, InvoiceSummary, InvoiceDetail, PaymentWithContext, CurrencyTotal, CurrencyOutstanding } from './types';
import { getDashboardSnapshot, saveDashboardSnapshot, clearDashboardSnapshot, DashboardSnapshot } from './snapshot';
import { getAuthSession } from '../auth/client';
import { db } from '../sync/db';

// ============================================================================
// Per-User In-Memory Query Cache
// Eliminates blank voids and repeat-visit skeleton flashes during in-app
// navigation while keeping strict user isolation and live SQLite reconciliation.
// ============================================================================
let activeCacheUserId: string | null = null;
const queryCache = new Map<string, unknown>();

/**
 * Bind the in-memory query cache to the currently authenticated user.
 * Clears all cached entries whenever the active user changes or becomes null.
 */
export function setQueryCacheUser(userId: string | null): void {
  const normalized = userId && userId.trim() ? userId.trim() : null;
  if (normalized !== activeCacheUserId) {
    queryCache.clear();
    activeCacheUserId = normalized;
  }
}

/**
 * Wipe all in-memory cached query results and detach the active user.
 */
export function clearQueryCache(): void {
  queryCache.clear();
  activeCacheUserId = null;
}

function normalizeCacheId(id?: string | null): string {
  const clean = (id || '').trim().split('?')[0].split('#')[0];
  return clean && clean !== '_shell_' ? clean : '';
}

export function readQueryCache<T>(cacheKey?: string): T | undefined {
  if (!cacheKey || !activeCacheUserId) return undefined;
  return queryCache.has(cacheKey) ? (queryCache.get(cacheKey) as T) : undefined;
}

export function writeQueryCache<T>(cacheKey: string | undefined, value: T): void {
  if (!cacheKey || !activeCacheUserId) return;
  queryCache.set(cacheKey, value);
}

// Generic LiveQuery React subscriber hook
function useLiveQuery<T>(
  liveQuery: LiveQuery<T> | null | undefined,
  name?: string,
  cacheKey?: string
): { data: T | undefined; isLoading: boolean } {
  const getInitialValue = (
    query: LiveQuery<T> | null | undefined,
    key?: string
  ): T | undefined => {
    if (!query) return undefined;
    const liveVal = query.getValue();
    if (liveVal !== undefined) return liveVal;
    return readQueryCache<T>(key);
  };

  const [data, setData] = useState<T | undefined>(() => getInitialValue(liveQuery, cacheKey));
  const [isLoading, setIsLoading] = useState<boolean>(() => {
    if (!liveQuery) return false;
    return getInitialValue(liveQuery, cacheKey) === undefined;
  });
  const [prevQuery, setPrevQuery] = useState(liveQuery);
  const [prevCacheKey, setPrevCacheKey] = useState(cacheKey);

  // Synchronize state immediately on liveQuery instance or cacheKey changes
  // so switching /invoices/A -> /invoices/B never displays A's cached data.
  if (prevQuery !== liveQuery || prevCacheKey !== cacheKey) {
    setPrevQuery(liveQuery);
    setPrevCacheKey(cacheKey);
    const initialVal = getInitialValue(liveQuery, cacheKey);
    setData(initialVal);
    setIsLoading(liveQuery ? initialVal === undefined : false);
  }

  useEffect(() => {
    if (!liveQuery) {
      return;
    }
    let active = true;
    const label = name ? `[HOOK: ${name}]` : '[HOOK]';
    console.log(`🔌 ${label} Subscribing`);
    const unsubscribe = liveQuery.subscribe((newData) => {
      if (!active) return;
      console.log(`🔔 ${label} Data received by hook. Setting isLoading -> false`);
      writeQueryCache(cacheKey, newData);
      setData(newData);
      setIsLoading(false);
    });
    return () => {
      active = false;
      console.log(`🔌 ${label} Unsubscribing`);
      unsubscribe();
    };
  }, [liveQuery, name, cacheKey]);

  return { data, isLoading };
}

export function useClients(): { data: ClientSummary[] | undefined; isLoading: boolean } {
  const query = useMemo(() => ClientRepo.list(), []);
  return useLiveQuery(query, 'useClients', 'clients');
}

export function useClient(id?: string | null): { data: ClientDetail | null | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(id);
  const query = useMemo(() => (cleanId ? ClientRepo.get(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `client:${cleanId}` : undefined;
  return useLiveQuery(query, 'useClient', cacheKey);
}

export function useClientLinks(clientId?: string | null): { data: ClientLinkRow[] | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(clientId);
  const query = useMemo(() => (cleanId ? ClientLinkRepo.listForClient(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `clientLinks:${cleanId}` : undefined;
  return useLiveQuery(query, 'useClientLinks', cacheKey);
}

export function useInvoice(id?: string | null): { data: InvoiceDetail | null | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(id);
  const query = useMemo(() => (cleanId ? InvoiceRepo.get(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `invoice:${cleanId}` : undefined;
  return useLiveQuery(query, 'useInvoice', cacheKey);
}

export function useCanEditFinancials(invoiceId?: string | null): { data: boolean | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(invoiceId);
  const query = useMemo(() => (cleanId ? InvoiceRepo.canEditFinancials(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `canEditFinancials:${cleanId}` : undefined;
  return useLiveQuery(query, 'useCanEditFinancials', cacheKey);
}

export function useInvoicesForClient(clientId?: string | null): { data: InvoiceSummary[] | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(clientId);
  const query = useMemo(() => (cleanId ? InvoiceRepo.listForClient(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `invoices:client:${cleanId}` : undefined;
  return useLiveQuery(query, 'useInvoicesForClient', cacheKey);
}

export function usePaymentsForInvoice(invoiceId?: string | null): { data: PaymentEventRow[] | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(invoiceId);
  const query = useMemo(() => (cleanId ? PaymentRepo.listForInvoice(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `payments:invoice:${cleanId}` : undefined;
  return useLiveQuery(query, 'usePaymentsForInvoice', cacheKey);
}

export function usePaymentsForClient(clientId?: string | null): { data: PaymentEventRow[] | undefined; isLoading: boolean } {
  const cleanId = normalizeCacheId(clientId);
  const query = useMemo(() => (cleanId ? PaymentRepo.listForClient(cleanId) : null), [cleanId]);
  const cacheKey = cleanId ? `payments:client:${cleanId}` : undefined;
  return useLiveQuery(query, 'usePaymentsForClient', cacheKey);
}

export function useAllPayments(): { data: PaymentWithContext[] | undefined; isLoading: boolean } {
  const query = useMemo(() => PaymentRepo.listAll(), []);
  return useLiveQuery(query, 'useAllPayments', 'payments:all');
}

export function useProfile(): { data: ProfileRow | null | undefined; isLoading: boolean } {
  const query = useMemo(() => ProfileRepo.get(), []);
  return useLiveQuery(query, 'useProfile', 'profile');
}

export function useDashboard(periodDays = 30, defaultCurrency = 'USD'): {
  data: {
    outstanding: CurrencyOutstanding[];
    earnings: CurrencyTotal[];
    recentPayments: PaymentWithContext[];
    invoices: InvoiceSummary[];
    defaultCurrency: string;
  } | undefined;
  isLoading: boolean;
  isCached: boolean;
  cachedAt?: number;
} {
  const [cachedSnapshot, setCachedSnapshot] = useState<DashboardSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    getAuthSession().then((session) => {
      const userId = session?.user?.id;
      if (userId && active) {
        getDashboardSnapshot(userId, periodDays).then((snap) => {
          if (active && snap) {
            setCachedSnapshot(snap);
          }
        });
      }
    });
    return () => {
      active = false;
    };
  }, [periodDays]);

  const outstandingQuery = useMemo(() => DashboardRepo.outstandingByCurrency(defaultCurrency), [defaultCurrency]);
  const earningsQuery = useMemo(() => DashboardRepo.earningsByCurrency(periodDays, defaultCurrency), [periodDays, defaultCurrency]);
  const recentPaymentsQuery = useMemo(() => DashboardRepo.recentPayments(10), []);
  const invoicesQuery = useMemo(() => InvoiceRepo.listAll(), []);

  const outstanding = useLiveQuery(outstandingQuery, 'Dashboard.outstanding');
  const earnings = useLiveQuery(earningsQuery, 'Dashboard.earnings');
  const recentPayments = useLiveQuery(recentPaymentsQuery, 'Dashboard.recentPayments');
  const invoices = useLiveQuery(invoicesQuery, 'Dashboard.invoices', 'invoices');

  const isLiveLoading = outstanding.isLoading || earnings.isLoading || recentPayments.isLoading || invoices.isLoading;

  const liveData = useMemo(() => {
    if (isLiveLoading) return undefined;
    return {
      outstanding: outstanding.data || [],
      earnings: earnings.data || [],
      recentPayments: recentPayments.data || [],
      invoices: invoices.data || [],
      defaultCurrency: defaultCurrency.toUpperCase()
    };
  }, [isLiveLoading, outstanding.data, earnings.data, recentPayments.data, invoices.data, defaultCurrency]);

  // Persist snapshot on live update only when account has real business data; clear if empty
  useEffect(() => {
    if (liveData) {
      getAuthSession().then((session) => {
        const userId = session?.user?.id;
        if (userId) {
          const hasData =
            liveData.invoices.length > 0 ||
            liveData.outstanding.some((o) => o.amountMinor > 0) ||
            liveData.earnings.length > 0 ||
            liveData.recentPayments.length > 0;

          if (hasData) {
            const effectiveTime = db?.currentStatus?.lastSyncedAt
              ? db.currentStatus.lastSyncedAt.getTime()
              : Date.now();
            const snapshotData: DashboardSnapshot = {
              userId,
              periodDays,
              timestamp: effectiveTime,
              defaultCurrency: liveData.defaultCurrency,
              outstanding: liveData.outstanding,
              earnings: liveData.earnings,
              recentPayments: liveData.recentPayments,
              invoices: liveData.invoices,
              needsAttentionCount: liveData.invoices.filter((inv) => inv.displayStatus === 'overdue' && inv.balanceDueMinor > 0).length,
              currencies: Array.from(
                new Set([
                  ...liveData.outstanding.filter((o) => o.amountMinor > 0).map((o) => o.currency.toUpperCase()),
                  ...liveData.earnings.map((e) => e.currency.toUpperCase()),
                  ...liveData.recentPayments.map((p) => p.currency.toUpperCase())
                ])
              )
            };
            saveDashboardSnapshot(snapshotData);
            setCachedSnapshot(snapshotData);
          } else {
            clearDashboardSnapshot(userId);
            setCachedSnapshot(null);
          }
        }
      });
    }
  }, [liveData, periodDays]);

  const isCached = isLiveLoading && cachedSnapshot !== null;
  const isLoading = isLiveLoading && cachedSnapshot === null;

  const data = liveData ?? (cachedSnapshot ? {
    outstanding: cachedSnapshot.outstanding,
    earnings: cachedSnapshot.earnings,
    recentPayments: cachedSnapshot.recentPayments,
    invoices: cachedSnapshot.invoices || [],
    defaultCurrency: cachedSnapshot.defaultCurrency || defaultCurrency.toUpperCase()
  } : undefined);

  const effectiveCachedAt = db?.currentStatus?.lastSyncedAt
    ? db.currentStatus.lastSyncedAt.getTime()
    : cachedSnapshot?.timestamp;

  return {
    data,
    isLoading,
    isCached,
    cachedAt: effectiveCachedAt
  };
}

export function useInvoices(enabled: boolean = true): { data: InvoiceSummary[] | undefined; isLoading: boolean } {
  const query = useMemo(() => (enabled ? InvoiceRepo.listAll() : null), [enabled]);
  return useLiveQuery(query, 'useInvoices (listAll)', enabled ? 'invoices' : undefined);
}

