import { describe, it, expect } from 'vitest';
import {
  resolveInvoiceBackLink,
  resolveEditInvoiceBackLink,
  resolveInvoicesListNavigation,
  buildClientDrawerInvoiceHref,
  resolveActiveNav,
  resolveRouteParam
} from '../src/lib/navigation';

describe('Contextual Breadcrumb Navigation & Drawer Retention', () => {
  describe('resolveInvoiceBackLink', () => {
    it('restores client drawer with client name when from starts with /clients?id=', () => {
      const result = resolveInvoiceBackLink('/clients?id=client-abc-123', 'Acme Studios');
      expect(result).toEqual({
        backLinkHref: '/clients?id=client-abc-123',
        backLinkLabel: '← Back to Acme Studios'
      });
    });

    it('restores client drawer with fallback label when client name is unavailable', () => {
      const result = resolveInvoiceBackLink('/clients?id=client-abc-123', null);
      expect(result).toEqual({
        backLinkHref: '/clients?id=client-abc-123',
        backLinkLabel: '← Back to Client'
      });
    });

    it('returns to clients list when from is /clients without id', () => {
      const result = resolveInvoiceBackLink('/clients', 'Acme Studios');
      expect(result).toEqual({
        backLinkHref: '/clients',
        backLinkLabel: '← Back to Clients'
      });
    });

    it('generates dynamic currency and status label when from has both currency and outstanding status', () => {
      const result = resolveInvoiceBackLink('/invoices?status=outstanding&currency=USD');
      expect(result).toEqual({
        backLinkHref: '/invoices?status=outstanding&currency=USD',
        backLinkLabel: '← Back to USD Outstanding Invoices'
      });
    });

    it('generates dynamic currency label when from has only currency', () => {
      const result = resolveInvoiceBackLink('/invoices?currency=EUR');
      expect(result).toEqual({
        backLinkHref: '/invoices?currency=EUR',
        backLinkLabel: '← Back to EUR Invoices'
      });
    });

    it('generates dynamic status label when from has only outstanding status', () => {
      const result = resolveInvoiceBackLink('/invoices?status=outstanding');
      expect(result).toEqual({
        backLinkHref: '/invoices?status=outstanding',
        backLinkLabel: '← Back to Outstanding Invoices'
      });
    });

    it('returns to plain invoices list when from is /invoices without filters', () => {
      const result = resolveInvoiceBackLink('/invoices');
      expect(result).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
    });

    it('returns to dashboard when from is /', () => {
      const result = resolveInvoiceBackLink('/');
      expect(result).toEqual({
        backLinkHref: '/',
        backLinkLabel: '← Back to Dashboard'
      });
    });

    it('returns to payments when from starts with /payments', () => {
      const result = resolveInvoiceBackLink('/payments', 'Client Name');
      expect(result).toEqual({
        backLinkHref: '/payments',
        backLinkLabel: '← Back to Payments'
      });
    });

    it('returns to payment details drawer when from targets /payments with paymentId', () => {
      const result = resolveInvoiceBackLink('/payments?paymentId=pmt-123&page=2');
      expect(result).toEqual({
        backLinkHref: '/payments?paymentId=pmt-123&page=2',
        backLinkLabel: '← Back to Payment Details'
      });
    });

    it('rejects external and protocol-relative from URLs safely', () => {
      expect(resolveInvoiceBackLink('https://evil.com/payments')).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
      expect(resolveInvoiceBackLink('//evil.com/clients')).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
    });

    it('falls back to /invoices when from is null, undefined, or cold boot direct link', () => {
      expect(resolveInvoiceBackLink(null)).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
      expect(resolveInvoiceBackLink(undefined)).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
      expect(resolveInvoiceBackLink('')).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
      expect(resolveInvoiceBackLink('/settings')).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
    });

    it('handles percent-encoded from parameter safely', () => {
      expect(resolveInvoiceBackLink(encodeURIComponent('/clients?id=client-abc-123'), 'Acme Studios')).toEqual({
        backLinkHref: '/clients?id=client-abc-123',
        backLinkLabel: '← Back to Acme Studios'
      });
    });

    it('falls back to client drawer when fromParam is absent but clientId is provided', () => {
      expect(resolveInvoiceBackLink(null, 'Acme Studios', 'client-xyz-789')).toEqual({
        backLinkHref: '/clients?id=client-xyz-789',
        backLinkLabel: '← Back to Acme Studios'
      });
      expect(resolveInvoiceBackLink(undefined, null, 'client-xyz-789')).toEqual({
        backLinkHref: '/clients?id=client-xyz-789',
        backLinkLabel: '← Back to Client'
      });
    });
  });

  describe('resolveInvoicesListNavigation', () => {
    it('omits back button and uses /invoices when navigating directly without filter query params', () => {
      const { hasFilterParams, currentPathWithQuery } = resolveInvoicesListNavigation('', null, null);
      expect(hasFilterParams).toBe(false);
      expect(currentPathWithQuery).toBe('/invoices');
    });

    it('renders back button and preserves query when currency filter is present', () => {
      const { hasFilterParams, currentPathWithQuery } = resolveInvoicesListNavigation('currency=EUR', 'EUR', null);
      expect(hasFilterParams).toBe(true);
      expect(currentPathWithQuery).toBe('/invoices?currency=EUR');
    });

    it('renders back button and preserves query when status filter is present', () => {
      const { hasFilterParams, currentPathWithQuery } = resolveInvoicesListNavigation('status=outstanding', null, 'outstanding');
      expect(hasFilterParams).toBe(true);
      expect(currentPathWithQuery).toBe('/invoices?status=outstanding');
    });

    it('renders back button and preserves multi-filter queries', () => {
      const qs = 'status=outstanding&currency=GBP';
      const { hasFilterParams, currentPathWithQuery } = resolveInvoicesListNavigation(qs, 'GBP', 'outstanding');
      expect(hasFilterParams).toBe(true);
      expect(currentPathWithQuery).toBe('/invoices?status=outstanding&currency=GBP');
    });
  });

  describe('buildClientDrawerInvoiceHref', () => {
    it('encodes the client drawer return path in the invoice URL', () => {
      const href = buildClientDrawerInvoiceHref('inv-999', 'client-777');
      expect(href).toBe('/invoices/inv-999?from=%2Fclients%3Fid%3Dclient-777');

      // Verify that decoding the from parameter yields the exact drawer path
      const url = new URL(`http://localhost${href}`);
      const fromParam = url.searchParams.get('from');
      expect(fromParam).toBe('/clients?id=client-777');

      // Verify that resolveInvoiceBackLink with this decoded param restores the drawer
      const backLink = resolveInvoiceBackLink(fromParam, 'Globex Corp');
      expect(backLink).toEqual({
        backLinkHref: '/clients?id=client-777',
        backLinkLabel: '← Back to Globex Corp'
      });
    });
  });

  describe('resolveActiveNav (Context-Aware Sidebar Selection)', () => {
    it('returns dashboard for root route', () => {
      expect(resolveActiveNav('/', '')).toBe('dashboard');
    });

    it('returns settings for /settings and subroutes', () => {
      expect(resolveActiveNav('/settings', '')).toBe('settings');
      expect(resolveActiveNav('/settings/profile', '')).toBe('settings');
    });

    it('returns clients for /clients and subroutes', () => {
      expect(resolveActiveNav('/clients', '')).toBe('clients');
      expect(resolveActiveNav('/clients', 'id=client-123')).toBe('clients');
      expect(resolveActiveNav('/clients/new', '')).toBe('clients');
    });

    it('returns payments for /payments and subroutes', () => {
      expect(resolveActiveNav('/payments', '')).toBe('payments');
      expect(resolveActiveNav('/payments/history', '')).toBe('payments');
    });

    it('returns invoices for /invoices when no filter query params are present', () => {
      expect(resolveActiveNav('/invoices', '')).toBe('invoices');
    });

    it('returns dashboard for /invoices when arriving via currency drill-down', () => {
      expect(resolveActiveNav('/invoices', 'currency=USD')).toBe('dashboard');
    });

    it('returns dashboard for /invoices when arriving via status drill-down', () => {
      expect(resolveActiveNav('/invoices', 'status=outstanding')).toBe('dashboard');
    });

    it('returns dashboard for /invoices when arriving via combined drill-down (?status=outstanding&currency=USD)', () => {
      expect(resolveActiveNav('/invoices', 'status=outstanding&currency=USD')).toBe('dashboard');
    });

    it('returns clients when viewing invoice detail originating from clients drawer', () => {
      const sp = 'from=%2Fclients%3Fid%3Dclient-123';
      expect(resolveActiveNav('/invoices/inv-123', sp)).toBe('clients');
    });

    it('returns dashboard when viewing invoice detail originating from dashboard (from=/)', () => {
      const sp = 'from=%2F';
      expect(resolveActiveNav('/invoices/inv-123', sp)).toBe('dashboard');
    });

    it('returns dashboard when viewing invoice detail originating from dashboard drill-down', () => {
      const sp = 'from=%2Finvoices%3Fstatus%3Doutstanding%26currency%3DUSD';
      expect(resolveActiveNav('/invoices/inv-123', sp)).toBe('dashboard');
    });

    it('returns invoices when viewing invoice detail originating from general invoices list', () => {
      const sp = 'from=%2Finvoices';
      expect(resolveActiveNav('/invoices/inv-123', sp)).toBe('invoices');
    });

    it('returns payments when viewing invoice detail originating from payments', () => {
      const sp = 'from=%2Fpayments';
      expect(resolveActiveNav('/invoices/inv-123', sp)).toBe('payments');
    });

    it('returns payments when viewing invoice detail originating from payment details drawer', () => {
      const sp = `from=${encodeURIComponent('/payments?paymentId=abc&page=2')}`;
      expect(resolveActiveNav('/invoices/inv-123', sp)).toBe('payments');
    });

    it('returns invoices when viewing invoice detail directly without from parameter (cold boot)', () => {
      expect(resolveActiveNav('/invoices/inv-123', '')).toBe('invoices');
    });
  });

  describe('resolveRouteParam (Offline Dynamic Route Shell Fallback)', () => {
    it('returns route param directly when it is a valid UUID', () => {
      const result = resolveRouteParam('client-uuid-123', 'clients');
      expect(result).toBe('client-uuid-123');
    });

    it('returns first element when route param is an array', () => {
      const result = resolveRouteParam(['client-uuid-456'], 'clients');
      expect(result).toBe('client-uuid-456');
    });

    it('falls back to window pathname when param is _shell_ for /clients/[id]/invoices/new', () => {
      const result = resolveRouteParam(
        '_shell_',
        'clients',
        '/clients/8b49f979-43c2-4a0b-9304-45371c61eb60/invoices/new'
      );
      expect(result).toBe('8b49f979-43c2-4a0b-9304-45371c61eb60');
    });

    it('falls back to window pathname when param is undefined for /clients/[id]/invoices/new', () => {
      const result = resolveRouteParam(
        undefined,
        'clients',
        '/clients/8b49f979-43c2-4a0b-9304-45371c61eb60/invoices/new'
      );
      expect(result).toBe('8b49f979-43c2-4a0b-9304-45371c61eb60');
    });

    it('falls back to window pathname when param is _shell_ for /invoices/[id]', () => {
      const result = resolveRouteParam(
        '_shell_',
        'invoices',
        '/invoices/4c264a4b-97e3-46cf-a7df-dfc23630f146'
      );
      expect(result).toBe('4c264a4b-97e3-46cf-a7df-dfc23630f146');
    });

    it('falls back to window pathname when param is _shell_ for /invoices/[id]/edit', () => {
      const result = resolveRouteParam(
        '_shell_',
        'invoices',
        '/invoices/4c264a4b-97e3-46cf-a7df-dfc23630f146/edit'
      );
      expect(result).toBe('4c264a4b-97e3-46cf-a7df-dfc23630f146');
    });

    it('ignores _shell_ in pathname if pathname is the pre-rendered shell itself', () => {
      const result = resolveRouteParam(
        '_shell_',
        'clients',
        '/clients/_shell_/invoices/new'
      );
      expect(result).toBe('_shell_');
    });

    it('returns empty string when param is empty and pathname does not contain the target segment', () => {
      const result = resolveRouteParam(undefined, 'clients', '/settings');
      expect(result).toBe('');
    });
  });

  describe('resolveEditInvoiceBackLink (Origin-Aware Edit Invoice Return)', () => {
    it('returns straight to /invoices list with query params when origin is list', () => {
      expect(
        resolveEditInvoiceBackLink({
          invoiceId: 'inv-1',
          fromParam: '/invoices?page=2&status=sent',
          origin: 'list'
        })
      ).toEqual({
        backLinkHref: '/invoices?page=2&status=sent',
        backLinkLabel: '← Back to Invoices'
      });
    });

    it('returns to /invoices/[id] forwarding safe fromParam when launched from Invoice Details', () => {
      expect(
        resolveEditInvoiceBackLink({
          invoiceId: 'inv-1',
          fromParam: '/clients?id=c1',
          origin: null
        })
      ).toEqual({
        backLinkHref: '/invoices/inv-1?from=%2Fclients%3Fid%3Dc1',
        backLinkLabel: '← Back to Invoice'
      });
    });

    it('falls back safely when fromParam is missing or external/protocol-relative', () => {
      expect(
        resolveEditInvoiceBackLink({
          invoiceId: 'inv-1',
          fromParam: 'https://evil.com/phish',
          origin: null
        })
      ).toEqual({
        backLinkHref: '/invoices/inv-1',
        backLinkLabel: '← Back to Invoice'
      });

      expect(
        resolveEditInvoiceBackLink({
          invoiceId: 'inv-1',
          fromParam: '//evil.com/invoices',
          origin: 'list'
        })
      ).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });

      expect(
        resolveEditInvoiceBackLink({
          invoiceId: 'inv-1',
          fromParam: null,
          origin: 'list'
        })
      ).toEqual({
        backLinkHref: '/invoices',
        backLinkLabel: '← Back to Invoices'
      });
    });
  });
});
