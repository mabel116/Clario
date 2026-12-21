/**
 * Navigation helpers for contextual breadcrumbs, drawer retention, and sidebar highlighting.
 */

export interface InvoiceBackLink {
  backLinkHref: string;
  backLinkLabel: string;
}

export type NavItem = 'dashboard' | 'invoices' | 'clients' | 'payments' | 'settings';

/**
 * Validates that a navigation path is a safe internal relative URL (rejects external & protocol-relative URLs).
 */
export function isSafeInternalPath(path: string | null | undefined): path is string {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//');
}

function decodeSafeFromParam(fromParam: string | null | undefined): string | null {
  if (!fromParam) return null;
  let cleanParam = fromParam.trim();
  try {
    if (cleanParam.includes('%')) {
      cleanParam = decodeURIComponent(cleanParam);
    }
  } catch {
    // Ignore decoding errors and validate raw param
  }
  return isSafeInternalPath(cleanParam) ? cleanParam : null;
}

/**
 * Resolves the destination URL and display label for the back button on `/invoices/[id]`.
 */
export function resolveInvoiceBackLink(
  fromParam: string | null | undefined,
  clientName?: string | null,
  clientId?: string | null
): InvoiceBackLink {
  const cleanParam = decodeSafeFromParam(fromParam);

  if (cleanParam) {
    if (cleanParam.startsWith('/clients?id=')) {
      return {
        backLinkHref: cleanParam,
        backLinkLabel: clientName ? `← Back to ${clientName}` : '← Back to Client'
      };
    }
    if (cleanParam.startsWith('/clients')) {
      return {
        backLinkHref: cleanParam,
        backLinkLabel: '← Back to Clients'
      };
    }
    if (cleanParam.startsWith('/payments')) {
      const qIndex = cleanParam.indexOf('?');
      if (qIndex !== -1) {
        const sp = new URLSearchParams(cleanParam.slice(qIndex + 1));
        if (sp.get('paymentId')?.trim()) {
          return {
            backLinkHref: cleanParam,
            backLinkLabel: '← Back to Payment Details'
          };
        }
      }
      return {
        backLinkHref: cleanParam,
        backLinkLabel: '← Back to Payments'
      };
    }
    if (cleanParam.startsWith('/invoices')) {
      const qIndex = cleanParam.indexOf('?');
      if (qIndex !== -1) {
        const query = cleanParam.slice(qIndex + 1);
        const sp = new URLSearchParams(query);
        const currency = sp.get('currency')?.trim().toUpperCase();
        const status = sp.get('status')?.trim().toLowerCase();

        if (status === 'outstanding' && currency) {
          return {
            backLinkHref: cleanParam,
            backLinkLabel: `← Back to ${currency} Outstanding Invoices`
          };
        }
        if (currency) {
          return {
            backLinkHref: cleanParam,
            backLinkLabel: `← Back to ${currency} Invoices`
          };
        }
        if (status === 'outstanding') {
          return {
            backLinkHref: cleanParam,
            backLinkLabel: '← Back to Outstanding Invoices'
          };
        }
      }
      return {
        backLinkHref: cleanParam,
        backLinkLabel: '← Back to Invoices'
      };
    }
    if (cleanParam === '/') {
      return {
        backLinkHref: '/',
        backLinkLabel: '← Back to Dashboard'
      };
    }
  }

  // Fallback: If fromParam is absent or unrecognized, check for associated clientId
  if (clientId) {
    return {
      backLinkHref: `/clients?id=${clientId}`,
      backLinkLabel: clientName ? `← Back to ${clientName}` : '← Back to Client'
    };
  }

  return {
    backLinkHref: '/invoices',
    backLinkLabel: '← Back to Invoices'
  };
}

/**
 * Resolves the destination URL and label for `< Back` and `Cancel` on `/invoices/[id]/edit`.
 * When launched from the `/invoices` list (`origin === 'list'`), returns straight to the list URL.
 * Otherwise returns to `/invoices/[id]`, forwarding a safe `fromParam` so upstream context stays intact.
 */
export function resolveEditInvoiceBackLink({
  invoiceId,
  fromParam,
  origin
}: {
  invoiceId: string;
  fromParam?: string | null;
  origin?: string | null;
}): InvoiceBackLink {
  const cleanFrom = decodeSafeFromParam(fromParam);

  if (origin === 'list') {
    const isInvoicesList =
      cleanFrom === '/invoices' || (cleanFrom !== null && cleanFrom.startsWith('/invoices?'));
    if (isInvoicesList && cleanFrom) {
      return {
        backLinkHref: cleanFrom,
        backLinkLabel: '← Back to Invoices'
      };
    }
    return {
      backLinkHref: '/invoices',
      backLinkLabel: '← Back to Invoices'
    };
  }

  if (cleanFrom) {
    return {
      backLinkHref: `/invoices/${invoiceId}?from=${encodeURIComponent(cleanFrom)}`,
      backLinkLabel: '← Back to Invoice'
    };
  }

  return {
    backLinkHref: `/invoices/${invoiceId}`,
    backLinkLabel: '← Back to Invoice'
  };
}

/**
 * Determines whether contextual back button should render and derives current path with query.
 */
export function resolveInvoicesListNavigation(
  queryString: string,
  targetCurrency?: string | null,
  targetStatus?: string | null
): {
  hasFilterParams: boolean;
  currentPathWithQuery: string;
} {
  const hasFilterParams = Boolean(targetCurrency || targetStatus);
  const currentPathWithQuery = queryString ? `/invoices?${queryString}` : '/invoices';
  return { hasFilterParams, currentPathWithQuery };
}

/**
 * Constructs invoice link from client drawer, preserving selected client state.
 */
export function buildClientDrawerInvoiceHref(invoiceId: string, selectedClientId: string): string {
  return `/invoices/${invoiceId}?from=${encodeURIComponent(`/clients?id=${selectedClientId}`)}`;
}

/**
 * Resolves which sidebar navigation item is active based on pathname and search params.
 */
export function resolveActiveNav(pathname: string, searchParamsString: string): NavItem {
  if (pathname === '/') return 'dashboard';
  if (pathname.startsWith('/settings')) return 'settings';
  if (pathname.startsWith('/clients')) return 'clients';
  if (pathname.startsWith('/payments')) return 'payments';

  const cleanQuery = searchParamsString.startsWith('?') ? searchParamsString.slice(1) : searchParamsString;
  const sp = new URLSearchParams(cleanQuery);

  if (pathname === '/invoices') {
    if (sp.has('currency') || sp.has('status')) {
      return 'dashboard';
    }
    return 'invoices';
  }

  if (pathname.startsWith('/invoices/')) {
    const from = sp.get('from') || '';
    if (from.startsWith('/payments')) {
      return 'payments';
    }
    if (from.startsWith('/clients')) {
      return 'clients';
    }
    if (from === '/' || from.includes('status=') || from.includes('currency=')) {
      return 'dashboard';
    }
    return 'invoices';
  }

  return 'dashboard';
}

/**
 * Resolves an entity ID from Next.js route params or falls back to currentPathname / window.location.pathname
 * when the page was loaded offline via a static shell (e.g. /clients/_shell_/invoices/new).
 */
export function resolveRouteParam(
  rawParam: string | string[] | undefined,
  segment: 'clients' | 'invoices',
  currentPathname?: string
): string {
  const paramVal = Array.isArray(rawParam) ? rawParam[0] : rawParam;
  if (paramVal && paramVal !== '_shell_') {
    return paramVal.split('?')[0].split('#')[0];
  }
  const pathname = currentPathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  if (pathname) {
    const parts = pathname.split('/').filter(Boolean);
    const idx = parts.indexOf(segment);
    if (idx !== -1 && parts[idx + 1] && parts[idx + 1] !== '_shell_') {
      return parts[idx + 1].split('?')[0].split('#')[0];
    }
  }
  return paramVal ? paramVal.split('?')[0].split('#')[0] : '';
}
