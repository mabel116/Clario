import { describe, it, expect, beforeEach } from 'vitest';
import {
  setQueryCacheUser,
  clearQueryCache,
  readQueryCache,
  writeQueryCache,
} from '../src/lib/data/hooks';

describe('Per-user in-memory query cache', () => {
  beforeEach(() => {
    clearQueryCache();
  });

  it('caches and reads entries accurately for the active user', () => {
    setQueryCacheUser('user-a');
    const clients = [{ id: 'c1', name: 'Acme Studio' }];
    writeQueryCache('clients', clients);

    expect(readQueryCache('clients')).toEqual(clients);
  });

  it('wipes entries when switching users to prevent cross-user leakage', () => {
    setQueryCacheUser('user-a');
    writeQueryCache('clients', [{ id: 'c1', name: 'Alice Client' }]);
    writeQueryCache('payments:all', [{ id: 'p1', amount_minor: 5000 }]);

    setQueryCacheUser('user-b');
    expect(readQueryCache('clients')).toBeUndefined();
    expect(readQueryCache('payments:all')).toBeUndefined();

    writeQueryCache('clients', [{ id: 'c2', name: 'Bob Client' }]);
    expect(readQueryCache('clients')).toEqual([{ id: 'c2', name: 'Bob Client' }]);
  });

  it('retains entries when setQueryCacheUser is called with the same userId', () => {
    setQueryCacheUser('user-a');
    writeQueryCache('invoices', [{ id: 'inv-1' }]);

    setQueryCacheUser('user-a');
    expect(readQueryCache('invoices')).toEqual([{ id: 'inv-1' }]);
  });

  it('wipes all entries on clearQueryCache and ignores reads/writes when signed out', () => {
    setQueryCacheUser('user-a');
    writeQueryCache('clients', [{ id: 'c1' }]);
    expect(readQueryCache('clients')).toEqual([{ id: 'c1' }]);

    clearQueryCache();
    expect(readQueryCache('clients')).toBeUndefined();

    // Writes while signed out (activeCacheUserId === null) must be ignored
    writeQueryCache('clients', [{ id: 'ghost' }]);
    expect(readQueryCache('clients')).toBeUndefined();

    // Even after a user signs back in, nothing written while signed out may appear
    setQueryCacheUser('user-a');
    expect(readQueryCache('clients')).toBeUndefined();
  });

  it('keeps distinct entity keys completely isolated', () => {
    setQueryCacheUser('user-a');
    writeQueryCache('invoice:1', { id: '1', invoice_number: 'INV-001' });
    writeQueryCache('invoice:2', { id: '2', invoice_number: 'INV-002' });

    expect(readQueryCache('invoice:1')).toEqual({ id: '1', invoice_number: 'INV-001' });
    expect(readQueryCache('invoice:2')).toEqual({ id: '2', invoice_number: 'INV-002' });
    expect(readQueryCache('invoice:3')).toBeUndefined();
  });

  it('treats empty or undefined cache keys as no-ops', () => {
    setQueryCacheUser('user-a');
    writeQueryCache(undefined, { secret: true });
    writeQueryCache('', { secret: true });

    expect(readQueryCache(undefined)).toBeUndefined();
    expect(readQueryCache('')).toBeUndefined();
  });
});
