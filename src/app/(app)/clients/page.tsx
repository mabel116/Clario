'use client';

import React, { useState, useMemo, useCallback, useEffect, useRef, Suspense } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  useClients,
  useClient,
  useClientLinks,
  useProfile,
  useInvoices,
  useInvoicesForClient,
  usePaymentsForClient,
} from '../../../lib/data/hooks';
import { useDataReady, useEntityReady } from '../../../lib/data/readiness';
import { RecordPaymentModal } from '../../../components/RecordPaymentModal';
import { AddClientModal, SUPPORTED_CURRENCIES } from '../../../components/clients/AddClientModal';
import { ClientRepo } from '../../../lib/data/client';
import { ClientLinkRepo } from '../../../lib/data/client-link';
import { ClientSummary, ClientDetail, InvoiceSummary } from '../../../lib/data/types';
import { ClientLinkRow, PaymentEventRow } from '../../../lib/sync/schema';
import { Money } from '../../../components/ui/money';
import { FinishClientIllustration } from '../../../components/OnboardingIllustrations';
import { useToast } from '../../../components/Toast';
import { useModalScrollLock } from '../../../lib/modal-lock';
import {
  buildListScrollKey,
  captureMainScroll,
  peekListScroll,
  clearListScroll,
} from '../../../lib/scroll-restoration';
import { cn } from '../../../lib/utils';
import {
  Users,
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  X,
  FileText,
  MoreVertical,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  ArrowUpRight,
  Eye,
  DollarSign,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../../../components/ui/dropdown-menu';

type InvoiceVisualBadge = 'draft' | 'void' | 'paid' | 'overdue' | 'sent' | 'partially_paid' | 'unpaid';

function StatusBadge({ status }: { status: InvoiceVisualBadge }) {
  const configs: Record<InvoiceVisualBadge, { label: string; dot: string; pill: string }> = {
    draft: { label: 'Draft', dot: 'bg-gray-400 dark:bg-zinc-500', pill: 'bg-gray-100 text-gray-700 border-gray-200 dark:bg-zinc-800/60 dark:text-zinc-300 dark:border-zinc-700' },
    void: { label: 'Void', dot: 'bg-gray-400 dark:bg-zinc-500', pill: 'bg-gray-100 text-gray-600 border-gray-200 dark:bg-zinc-800/40 dark:text-zinc-400 dark:border-zinc-700/60' },
    paid: { label: 'Paid', dot: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20' },
    overdue: { label: 'Overdue', dot: 'bg-rose-500', pill: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/20' },
    sent: { label: 'Sent', dot: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20' },
    partially_paid: { label: 'Partially paid', dot: 'bg-blue-500', pill: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/10 dark:text-blue-400 dark:border-blue-500/20' },
    unpaid: { label: 'Unpaid', dot: 'bg-amber-500', pill: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20' },
  };
  const config = configs[status] || configs.unpaid;
  return (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] leading-[16px] font-medium border shrink-0', config.pill)}>
      <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', config.dot)} aria-hidden="true" />
      {config.label}
    </span>
  );
}

function getInitials(name: string): string {
  if (!name) return '??';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  try {
    const clean = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
    const parts = clean.split('-');
    if (parts.length === 3 && parts[0].length === 4) {
      const year = parts[0];
      const monthIdx = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      if (monthIdx >= 0 && monthIdx < 12 && !isNaN(day)) {
        return `${day} ${months[monthIdx]}, ${year}`;
      }
    }
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    const day = d.getDate();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${day} ${months[d.getMonth()]}, ${d.getFullYear()}`;
  } catch {
    return dateStr;
  }
}

function getPaginationPages(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, 'ellipsis', totalPages];
  }
  if (currentPage >= totalPages - 3) {
    return [1, 'ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }
  return [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages];
}

interface ClientCurrencyMetric {
  currency: string;
  totalInvoicedMinor: number;
  totalPaidMinor: number;
  outstandingMinor: number;
  lastInvoiceDate: string | null;
  invoiceCount: number;
}

export default function ClientsPage() {
  return (
    <Suspense fallback={<ClientsTableSkeleton />}>
      <ClientsDashboard />
    </Suspense>
  );
}

function ClientsDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { showToast } = useToast();
  const queryClientId = searchParams?.get('id') || searchParams?.get('clientId') || null;

  const isClosingRef = useRef(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(queryClientId);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'individual' | 'business'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'outstanding' | 'settled'>('all');

  // Client-side pagination state (hydrated from URL ?page=)
  const parsePageParam = (val: string | null): number => {
    const parsed = val ? parseInt(val, 10) : NaN;
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  };
  const [currentPage, setCurrentPage] = useState<number>(() => parsePageParam(searchParams.get('page')));
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);
  const didInitFilterResetRef = useRef(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [clientToEdit, setClientToEdit] = useState<ClientDetail | null>(null);
  const [clientToDelete, setClientToDelete] = useState<{ id: string; name: string } | null>(null);

  // Queries
  const { data: clients } = useClients();
  const { data: profile } = useProfile();
  const { data: allInvoices } = useInvoices();

  const defaultCurrency = profile?.default_currency || 'USD';

  // Readiness gate for master list (ADR 036 & ADR 037)
  // Wait for both clients and allInvoices before rendering financial columns so cards never flash $0.00 / Settled
  const hasClientsData = clients !== undefined && clients.length > 0;
  const isFinancialsReady = allInvoices !== undefined;
  const { isLoading: isClientsLoading } = useDataReady(hasClientsData, ClientRepo.isEmpty, 'clients');
  const isLoading = isClientsLoading || (hasClientsData && !isFinancialsReady);

  // 75ms Skeleton Deferral (ADR 036 Zero-CLS)
  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => {
    if (!isLoading) {
      setShowSkeleton(false);
      return;
    }
    const timer = setTimeout(() => {
      setShowSkeleton(true);
    }, 75);
    return () => clearTimeout(timer);
  }, [isLoading]);

  // Synchronize selection state if URL search params change externally
  useEffect(() => {
    if (isClosingRef.current) return; // Prevent resurrecting the drawer while closing
    if (queryClientId !== selectedClientId) {
      setSelectedClientId(queryClientId);
    }
  }, [queryClientId, selectedClientId]);

  const currentClientsListKey = useMemo(
    () => buildListScrollKey('/clients', currentPage > 1 ? `page=${currentPage}` : ''),
    [currentPage]
  );

  const pendingScrollRef = useRef<number | null>(null);
  const didCapturePendingRef = useRef(false);
  if (!didCapturePendingRef.current && typeof window !== 'undefined') {
    didCapturePendingRef.current = true;
    pendingScrollRef.current = peekListScroll(currentClientsListKey);
  }

  // Persist page in URL without wiping active ?id= drawer param
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (currentPage > 1) {
      params.set('page', String(currentPage));
    } else {
      params.delete('page');
    }
    const nextQuery = params.toString();
    const actualQuery = window.location.search.startsWith('?')
      ? window.location.search.slice(1)
      : window.location.search;
    if (nextQuery !== actualQuery) {
      window.history.replaceState(null, '', nextQuery ? `/clients?${nextQuery}` : '/clients');
    }
  }, [currentPage]);

  const handleCloseDrawer = useCallback(() => {
    isClosingRef.current = true;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      params.delete('id');
      const nextQuery = params.toString();
      window.history.replaceState(null, '', nextQuery ? `/clients?${nextQuery}` : '/clients');
    }
    setTimeout(() => {
      setSelectedClientId(null);
      isClosingRef.current = false;
    }, 200);
  }, []);

  // Synchronize selection state with URL query parameters (preserving ?page=)
  const handleSelectClient = useCallback(
    (id: string | null) => {
      if (id) {
        setSelectedClientId(id);
        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          params.set('id', id);
          window.history.replaceState(null, '', `/clients?${params.toString()}`);
        }
      } else {
        handleCloseDrawer();
      }
    },
    [handleCloseDrawer]
  );

  // Aggregated client financial metrics map by client and currency
  const clientFinancialMap = useMemo(() => {
    const map = new Map<string, {
      byCurrency: Map<string, ClientCurrencyMetric>;
      lastInvoiceDate: string | null;
    }>();

    if (!allInvoices) return map;

    for (const inv of allInvoices) {
      if (inv.displayStatus === 'void') continue;

      if (!map.has(inv.client_id)) {
        map.set(inv.client_id, {
          byCurrency: new Map(),
          lastInvoiceDate: null,
        });
      }

      const clientRec = map.get(inv.client_id)!;
      const curr = (inv.currency || 'USD').toUpperCase();

      if (!clientRec.byCurrency.has(curr)) {
        clientRec.byCurrency.set(curr, {
          currency: curr,
          totalInvoicedMinor: 0,
          totalPaidMinor: 0,
          outstandingMinor: 0,
          lastInvoiceDate: null,
          invoiceCount: 0,
        });
      }

      const currRec = clientRec.byCurrency.get(curr)!;
      currRec.totalInvoicedMinor += inv.total_minor;
      currRec.totalPaidMinor += inv.amountPaidMinor;
      currRec.invoiceCount += 1;

      if ((inv.displayStatus === 'sent' || inv.displayStatus === 'overdue') && inv.balanceDueMinor > 0) {
        currRec.outstandingMinor += inv.balanceDueMinor;
      }

      const invDate = inv.issue_date || null;
      if (invDate) {
        if (!currRec.lastInvoiceDate || invDate.localeCompare(currRec.lastInvoiceDate) > 0) {
          currRec.lastInvoiceDate = invDate;
        }
        if (!clientRec.lastInvoiceDate || invDate.localeCompare(clientRec.lastInvoiceDate) > 0) {
          clientRec.lastInvoiceDate = invDate;
        }
      }
    }

    return map;
  }, [allInvoices]);

  // Distinct currencies list across profile, clients, and invoices
  const distinctCurrencies = useMemo(() => {
    const set = new Set<string>();
    set.add(defaultCurrency.toUpperCase());
    if (clients) {
      clients.forEach((c) => {
        if (c.default_currency) set.add(c.default_currency.toUpperCase());
      });
    }
    if (allInvoices) {
      allInvoices.forEach((inv) => {
        if (inv.currency) set.add(inv.currency.toUpperCase());
      });
    }
    const list = Array.from(set);
    return list.sort((a, b) => {
      if (a === defaultCurrency.toUpperCase()) return -1;
      if (b === defaultCurrency.toUpperCase()) return 1;
      return a.localeCompare(b);
    });
  }, [clients, allInvoices, defaultCurrency]);

  // Client metrics resolver
  const getClientFinancialSummary = useCallback(
    (clientId: string, clientDefaultCurrency: string | null | undefined) => {
      const data = clientFinancialMap.get(clientId);
      const pref = (clientDefaultCurrency || defaultCurrency).toUpperCase();

      if (!data || data.byCurrency.size === 0) {
        return {
          currencies: [
            {
              currency: pref,
              totalInvoicedMinor: 0,
              totalPaidMinor: 0,
              outstandingMinor: 0,
              lastInvoiceDate: null,
              invoiceCount: 0,
            },
          ],
          debtCurrencies: [] as ClientCurrencyMetric[],
          invoicedCurrencies: [
            {
              currency: pref,
              totalInvoicedMinor: 0,
              totalPaidMinor: 0,
              outstandingMinor: 0,
              lastInvoiceDate: null,
              invoiceCount: 0,
            },
          ],
          lastInvoiceDate: null,
          hasDebt: false,
          primaryCurrency: pref,
        };
      }

      const currencyList = Array.from(data.byCurrency.values()).sort((a, b) => {
        if (a.currency === pref) return -1;
        if (b.currency === pref) return 1;
        return b.totalInvoicedMinor - a.totalInvoicedMinor;
      });

      const debtCurrencies = currencyList.filter((c) => c.outstandingMinor > 0);
      const invoicedCurrencies = currencyList.filter((c) => c.totalInvoicedMinor > 0);

      return {
        currencies: currencyList,
        debtCurrencies,
        invoicedCurrencies: invoicedCurrencies.length > 0 ? invoicedCurrencies : [currencyList[0]],
        lastInvoiceDate: data.lastInvoiceDate,
        hasDebt: debtCurrencies.length > 0,
        primaryCurrency: currencyList[0].currency,
      };
    },
    [clientFinancialMap, defaultCurrency]
  );

  // Filtered clients list
  const filteredClients = useMemo(() => {
    if (!clients) return [];

    const sorted = [...clients].sort((a, b) => a.name.localeCompare(b.name));

    return sorted.filter((c) => {
      // 1. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = c.name.toLowerCase().includes(q);
        const matchesCompany = Boolean(c.company && c.company.toLowerCase().includes(q));
        const emailUsername = c.email ? c.email.split('@')[0].toLowerCase() : '';
        const matchesEmail = Boolean(
          c.email && (q.includes('@') ? c.email.toLowerCase().includes(q) : emailUsername.includes(q))
        );
        const matchesPhone = Boolean(c.phone && c.phone.toLowerCase().includes(q));
        if (!matchesName && !matchesCompany && !matchesEmail && !matchesPhone) return false;
      }

      // 2. Type Filter
      const isBusiness = Boolean(c.company && c.company.trim().length > 0);
      if (typeFilter === 'individual' && isBusiness) return false;
      if (typeFilter === 'business' && !isBusiness) return false;

      // 3. Status Filter
      const summary = getClientFinancialSummary(c.id, c.default_currency);
      if (statusFilter === 'outstanding' && !summary.hasDebt) return false;
      if (statusFilter === 'settled' && summary.hasDebt) return false;


      return true;
    });
  }, [clients, searchQuery, typeFilter, statusFilter, getClientFinancialSummary]);

  // Reset page number on filter/search change (skip initial mount to preserve ?page=)
  useEffect(() => {
    if (!didInitFilterResetRef.current) {
      didInitFilterResetRef.current = true;
      return;
    }
    setCurrentPage(1);
  }, [searchQuery, typeFilter, statusFilter, rowsPerPage]);

  const totalPages = Math.ceil(filteredClients.length / rowsPerPage) || 1;
  const safePage = Math.min(currentPage, totalPages);
  const paginatedClients = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredClients.slice(start, start + rowsPerPage);
  }, [filteredClients, safePage, rowsPerPage]);

  // Restore saved `#clario-main-scroll` scrollTop once list rows render
  useEffect(() => {
    if (isLoading || paginatedClients.length === 0) return;
    const saved = pendingScrollRef.current;
    if (saved === null) return;
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) return;
      const el = document.getElementById('clario-main-scroll');
      if (el) {
        el.scrollTop = saved;
      }
      pendingScrollRef.current = null;
      clearListScroll(currentClientsListKey);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [isLoading, paginatedClients.length, currentClientsListKey]);

  // Filter Options & Labels
  const typeOptions: Array<{ id: 'all' | 'individual' | 'business'; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'individual', label: 'Individual' },
    { id: 'business', label: 'Business' },
  ];

  const statusOptions: Array<{ id: 'all' | 'outstanding' | 'settled'; label: string }> = [
    { id: 'all', label: 'All' },
    { id: 'outstanding', label: 'Outstanding' },
    { id: 'settled', label: 'Settled' },
  ];

  const selectedTypeLabel = typeOptions.find((o) => o.id === typeFilter)?.label || 'All';
  const selectedStatusLabel = statusOptions.find((o) => o.id === statusFilter)?.label || 'All';

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    typeFilter !== 'all' ||
    statusFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setStatusFilter('all');
    setCurrentPage(1);
  };

  const isTrueEmptyClients =
    !isLoading && (!clients || clients.length === 0) && !hasActiveFilters;

  const showClientsChrome =
    !isLoading && clients !== undefined && (clients.length > 0 || hasActiveFilters);

  return (
    <div className="space-y-6 font-sans text-left pb-12 relative">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-gray-900 dark:text-white">
            Clients
          </h1>
          <p className="text-[14px] leading-[20px] font-normal text-gray-500 dark:text-zinc-400 mt-1">
            Manage your client contacts and track their invoices and payments.
          </p>
        </div>
        {showClientsChrome && (
          <div>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 sm:px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-[13px] leading-none font-medium transition-colors tap-target cursor-pointer w-auto shrink-0"
            >
              <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
              <span>Add New Client</span>
            </button>
          </div>
        )}
      </div>

      {isLoading ? (
        showSkeleton ? (
          <ClientsTableSkeleton />
        ) : (
          <div className="min-h-[400px] opacity-0" aria-busy="true" />
        )
      ) : isTrueEmptyClients ? (
        <div className="py-12 sm:py-16 px-4 text-center flex flex-col items-center">
          <div className="w-[104px] h-[104px] sm:w-[116px] sm:h-[116px] flex items-center justify-center shrink-0">
            <FinishClientIllustration
              fadeSurface="canvas"
              className="w-full h-auto max-h-full"
            />
          </div>
          <h3 className="mt-4 text-[18px] leading-[26px] font-semibold tracking-[-0.02em] text-gray-900 dark:text-white">
            No clients yet
          </h3>
          <p className="mt-1.5 text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 max-w-[360px]">
            Add your first client to create invoices and track balances in one place.
          </p>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 sm:h-9 px-4 sm:px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-[13px] leading-none font-medium shadow-none transition-colors cursor-pointer"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>Add New Client</span>
          </button>
        </div>
      ) : (
        <>
          {/* Standalone Filter Bar (Matching Invoices 1:1) */}
          {showClientsChrome && (
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full lg:max-w-[380px]">
              <Search
                className="h-4 w-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by client name, email, company..."
                className="w-full h-10 sm:h-9 py-2 pl-10 pr-4 rounded-xl bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none text-[13px] leading-[18px] text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-zinc-500 outline-none focus:outline-none focus:border-gray-300 dark:focus:border-zinc-600 transition-all"
              />
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Type Pill */}
              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex items-center gap-1.5 px-3 py-2 sm:h-9 rounded-xl bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-[13px] leading-none transition-all outline-none focus:outline-none cursor-pointer">
                  <span className="text-[13px] leading-none font-medium text-gray-500 dark:text-zinc-400">
                    Type:{' '}
                    <span className="font-medium text-gray-900 dark:text-white">
                      {selectedTypeLabel}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-gray-500 dark:text-zinc-400" strokeWidth={2} />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={6}
                  collisionPadding={16}
                  className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 min-w-[160px] max-h-[260px] overflow-y-auto overscroll-contain z-30 shadow-none"
                >
                  {typeOptions.map((opt) => {
                    const isActive = typeFilter === opt.id;
                    return (
                      <DropdownMenuItem
                        key={opt.id}
                        onClick={() => setTypeFilter(opt.id)}
                        className={cn(
                          'flex items-center justify-between gap-3 w-full px-3.5 py-2.5 sm:py-2 rounded-lg text-[13px] leading-none whitespace-nowrap cursor-pointer transition-colors',
                          isActive
                            ? 'font-medium text-gray-900 dark:text-white bg-gray-50 dark:bg-[#222226]'
                            : 'font-normal text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#222226]'
                        )}
                      >
                        <span>{opt.label}</span>
                        {isActive && (
                          <Check className="h-[15px] w-[15px] text-gray-900 dark:text-white shrink-0" strokeWidth={2} />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Status Pill */}
              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex items-center gap-1.5 px-3 py-2 sm:h-9 rounded-xl bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-[13px] leading-none transition-all outline-none focus:outline-none cursor-pointer">
                  <span className="text-[13px] leading-none font-medium text-gray-500 dark:text-zinc-400">
                    Status:{' '}
                    <span className="font-medium text-gray-900 dark:text-white">
                      {selectedStatusLabel}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-gray-500 dark:text-zinc-400" strokeWidth={2} />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={6}
                  collisionPadding={16}
                  className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 min-w-[160px] max-h-[260px] overflow-y-auto overscroll-contain z-30 shadow-none"
                >
                  {statusOptions.map((opt) => {
                    const isActive = statusFilter === opt.id;
                    return (
                      <DropdownMenuItem
                        key={opt.id}
                        onClick={() => setStatusFilter(opt.id)}
                        className={cn(
                          'flex items-center justify-between gap-3 w-full px-3.5 py-2.5 sm:py-2 rounded-lg text-[13px] leading-none whitespace-nowrap cursor-pointer transition-colors',
                          isActive
                            ? 'font-medium text-gray-900 dark:text-white bg-gray-50 dark:bg-[#222226]'
                            : 'font-normal text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#222226]'
                        )}
                      >
                        <span>{opt.label}</span>
                        {isActive && (
                          <Check className="h-[15px] w-[15px] text-gray-900 dark:text-white shrink-0" strokeWidth={2} />
                        )}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>
          )}

          {filteredClients.length > 0 ? (
            <>
              {/* Desktop 6-Column Master Table (hidden sm:block) */}
              <div className="hidden sm:block rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden">
                <table className="w-full table-auto text-left border-collapse">
                  <thead className="bg-gray-50/80 dark:bg-[#121215] border-b border-gray-200 dark:border-[#27272a]">
                    <tr>
                      <th className="py-3 px-4 text-left">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Client
                        </span>
                      </th>
                      <th className="py-3 px-3.5 text-left">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Contact
                        </span>
                      </th>
                      <th className="py-3 px-3.5 text-left">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Last Invoice
                        </span>
                      </th>
                      <th className="py-3 px-3.5 text-left">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Total Invoiced
                        </span>
                      </th>
                      <th className="py-3 px-3.5 text-left">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Outstanding
                        </span>
                      </th>
                      <th className="py-3 px-4 text-right w-16">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Action
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#27272a] bg-white dark:bg-[#18181b]">
                    {paginatedClients.map((client) => {
                      const summary = getClientFinancialSummary(client.id, client.default_currency);
                      const isSelected = selectedClientId === client.id;
                      const displayName = client.company?.trim() || client.name;

                      return (
                        <tr
                          key={client.id}
                          onClick={() => handleSelectClient(client.id)}
                          className={cn(
                            'hover:bg-gray-50/60 dark:hover:bg-[#1c1c21]/40 transition-colors cursor-pointer',
                            isSelected && 'bg-blue-50/40 dark:bg-blue-900/10'
                          )}
                        >
                          {/* 1. Client: Single clean line (Personal for individuals, Business for businesses) */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-800 text-[12px] font-semibold text-gray-700 dark:text-zinc-300 flex items-center justify-center shrink-0 select-none">
                                {getInitials(client.name)}
                              </div>
                              <span
                                className="text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white truncate block max-w-[220px] sm:max-w-[260px]"
                                title={displayName}
                              >
                                {displayName}
                              </span>
                            </div>
                          </td>

                          {/* 2. Contact: Email Line 1, Phone Line 2 */}
                          <td className="py-3.5 px-3.5">
                            <span
                              className="text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white truncate block max-w-[220px] sm:max-w-[260px]"
                              title={client.email || ''}
                            >
                              {client.email || '—'}
                            </span>
                            {client.phone && (
                              <span
                                className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 truncate mt-0.5 block max-w-[220px] sm:max-w-[260px]"
                                title={client.phone}
                              >
                                {client.phone}
                              </span>
                            )}
                          </td>

                          {/* 3. Last Invoice Date */}
                          <td className="py-3.5 px-3.5 whitespace-nowrap">
                            <span className="text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white tabular-nums">
                              {summary.lastInvoiceDate ? formatDisplayDate(summary.lastInvoiceDate) : '—'}
                            </span>
                          </td>

                          {/* 4. Total Invoiced (Multi-Currency safe, strictly capped at 2 lines) */}
                          <td className="py-3.5 px-3.5 whitespace-nowrap text-left">
                            <Money
                              amountMinor={summary.invoicedCurrencies[0].totalInvoicedMinor}
                              currency={summary.invoicedCurrencies[0].currency}
                              variant="table"
                              tone="default"
                              className="text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white tabular-nums block"
                            />
                            {summary.invoicedCurrencies.length === 2 && (
                              <Money
                                amountMinor={summary.invoicedCurrencies[1].totalInvoicedMinor}
                                currency={summary.invoicedCurrencies[1].currency}
                                variant="table"
                                tone="default"
                                className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 tabular-nums block mt-0.5"
                              />
                            )}
                            {summary.invoicedCurrencies.length > 2 && (
                              <span className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 tabular-nums block mt-0.5">
                                +{summary.invoicedCurrencies.length - 1} more
                              </span>
                            )}
                          </td>

                          {/* 5. Outstanding (Multi-Currency safe, strictly capped at 2 lines) */}
                          <td className="py-3.5 px-3.5 whitespace-nowrap text-left">
                            {summary.debtCurrencies.length === 0 ? (
                              <span className="text-[14px] leading-[20px] font-normal text-gray-400 dark:text-zinc-500 tabular-nums block">
                                —
                              </span>
                            ) : summary.debtCurrencies.length === 1 ? (
                              <div className="flex items-center gap-1.5">
                                <Money
                                  amountMinor={summary.debtCurrencies[0].outstandingMinor}
                                  currency={summary.debtCurrencies[0].currency}
                                  variant="table"
                                  tone="default"
                                  className="text-[14px] leading-[20px] font-medium text-amber-600 dark:text-amber-400 tabular-nums block"
                                />
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                              </div>
                            ) : summary.debtCurrencies.length === 2 ? (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <Money
                                    amountMinor={summary.debtCurrencies[0].outstandingMinor}
                                    currency={summary.debtCurrencies[0].currency}
                                    variant="table"
                                    tone="default"
                                    className="text-[14px] leading-[20px] font-medium text-amber-600 dark:text-amber-400 tabular-nums block"
                                  />
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                                </div>
                                <div className="flex items-center gap-1.5 mt-0.5">
                                  <Money
                                    amountMinor={summary.debtCurrencies[1].outstandingMinor}
                                    currency={summary.debtCurrencies[1].currency}
                                    variant="table"
                                    tone="default"
                                    className="text-[12px] leading-[16px] font-normal text-amber-600 dark:text-amber-400 tabular-nums block"
                                  />
                                  <span className="w-1 h-1 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="flex items-center gap-1.5">
                                  <Money
                                    amountMinor={summary.debtCurrencies[0].outstandingMinor}
                                    currency={summary.debtCurrencies[0].currency}
                                    variant="table"
                                    tone="default"
                                    className="text-[14px] leading-[20px] font-medium text-amber-600 dark:text-amber-400 tabular-nums block"
                                  />
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                                </div>
                                <span className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 tabular-nums block mt-0.5">
                                  +{summary.debtCurrencies.length - 1} more
                                </span>
                              </>
                            )}
                          </td>

                          {/* 6. Action 3-Dot Dropdown */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-center" onClick={(e) => e.stopPropagation()}>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg mx-auto bg-transparent border-0 shadow-none text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#222226] transition-colors outline-none focus:outline-none focus-visible:outline-none cursor-pointer"
                                  aria-label={`Actions for client ${client.name}`}
                                >
                                  <MoreVertical className="h-4 w-4 shrink-0" strokeWidth={2} />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="min-w-[185px] rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none z-30"
                              >
                                <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                  <button
                                    type="button"
                                    onClick={() => handleSelectClient(client.id)}
                                    className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-gray-100 dark:hover:bg-[#222226]"
                                  >
                                    <Eye className="h-[15px] w-[15px] text-gray-800 dark:text-zinc-200 shrink-0" strokeWidth={2} />
                                    <span className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                      View client
                                    </span>
                                  </button>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                  <Link
                                    href={`/invoices/new?clientId=${client.id}&from=${encodeURIComponent('/clients')}`}
                                    prefetch={false}
                                    className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-gray-100 dark:hover:bg-[#222226]"
                                  >
                                    <Plus className="h-[15px] w-[15px] text-gray-800 dark:text-zinc-200 shrink-0" strokeWidth={2} />
                                    <span className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                      Create invoice
                                    </span>
                                  </Link>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setClientToEdit({
                                        id: client.id,
                                        user_id: '',
                                        name: client.name,
                                        email: client.email || null,
                                        phone: client.phone || null,
                                        company: client.company || null,
                                        notes: null,
                                        default_currency: client.default_currency || null,
                                        created_at: client.created_at,
                                        updated_at: client.created_at,
                                        outstandingBalances: [],
                                      });
                                    }}
                                    className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-gray-100 dark:hover:bg-[#222226]"
                                  >
                                    <Pencil className="h-[15px] w-[15px] text-gray-800 dark:text-zinc-200 shrink-0" strokeWidth={2} />
                                    <span className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                      Edit client
                                    </span>
                                  </button>
                                </DropdownMenuItem>
                                <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-rose-600 dark:text-rose-400">
                                  <button
                                    type="button"
                                    onClick={() => setClientToDelete({ id: client.id, name: client.name })}
                                    className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                  >
                                    <Trash2 className="h-[15px] w-[15px] text-rose-500 shrink-0" strokeWidth={2} />
                                    <span className="text-[13px] leading-none font-medium text-rose-600 dark:text-rose-400">
                                      Delete client
                                    </span>
                                  </button>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile 2-Row Stacked Cards (sm:hidden) */}
              <div className="sm:hidden space-y-3">
                {paginatedClients.map((client) => {
                  const summary = getClientFinancialSummary(client.id, client.default_currency);
                  const isSelected = selectedClientId === client.id;
                  const displayName = client.company?.trim() || client.name;

                  return (
                    <div
                      key={client.id}
                      onClick={() => handleSelectClient(client.id)}
                      className={cn(
                        'rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] px-3.5 py-3.5 text-left cursor-pointer transition-colors',
                        isSelected && 'border-blue-600 dark:border-blue-500'
                      )}
                    >
                      {/* Row 1: Avatar, Name, Status, and ⋮ Action Menu */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <div className="w-8 h-8 rounded-full bg-gray-100 dark:bg-zinc-800 text-[12px] font-semibold text-gray-700 dark:text-zinc-300 flex items-center justify-center shrink-0">
                            {getInitials(client.name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white block truncate">
                              {displayName}
                            </span>
                            <span className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 block truncate mt-0.5">
                              {client.email || client.phone || '—'}
                            </span>
                          </div>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                          onPointerDown={(e) => e.stopPropagation()}
                        >
                          {summary.hasDebt ? (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] leading-[16px] font-medium border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              Outstanding
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] leading-[16px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                              Settled
                            </span>
                          )}

                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button
                                type="button"
                                className="h-8 w-8 -mr-1 rounded-lg shrink-0 flex items-center justify-center bg-transparent border-0 shadow-none text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#222226] transition-colors outline-none focus:outline-none tap-target cursor-pointer"
                                aria-label={`Actions for client ${client.name}`}
                              >
                                <MoreVertical className="h-4 w-4 shrink-0" strokeWidth={2} />
                              </button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              sideOffset={6}
                              collisionPadding={16}
                              className="min-w-[185px] rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none z-30"
                            >
                              <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                <button
                                  type="button"
                                  onClick={() => handleSelectClient(client.id)}
                                  className="flex items-center gap-2.5 whitespace-nowrap min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-gray-100 dark:hover:bg-[#222226]"
                                >
                                  <Eye className="h-[15px] w-[15px] text-gray-800 dark:text-zinc-200 shrink-0" strokeWidth={2} />
                                  <span className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                    View client
                                  </span>
                                </button>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                <Link
                                  href={`/invoices/new?clientId=${client.id}&from=${encodeURIComponent('/clients')}`}
                                  prefetch={false}
                                  className="flex items-center gap-2.5 whitespace-nowrap min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-gray-100 dark:hover:bg-[#222226]"
                                >
                                  <Plus className="h-[15px] w-[15px] text-gray-800 dark:text-zinc-200 shrink-0" strokeWidth={2} />
                                  <span className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                    Create invoice
                                  </span>
                                </Link>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setClientToEdit({
                                      id: client.id,
                                      user_id: '',
                                      name: client.name,
                                      email: client.email || null,
                                      phone: client.phone || null,
                                      company: client.company || null,
                                      notes: null,
                                      default_currency: client.default_currency || null,
                                      created_at: client.created_at,
                                      updated_at: client.created_at,
                                      outstandingBalances: [],
                                    });
                                  }}
                                  className="flex items-center gap-2.5 whitespace-nowrap min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-gray-100 dark:hover:bg-[#222226]"
                                >
                                  <Pencil className="h-[15px] w-[15px] text-gray-800 dark:text-zinc-200 shrink-0" strokeWidth={2} />
                                  <span className="text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200">
                                    Edit client
                                  </span>
                                </button>
                              </DropdownMenuItem>
                              <DropdownMenuItem asChild className="text-[13px] leading-none font-medium text-rose-600 dark:text-rose-400">
                                <button
                                  type="button"
                                  onClick={() => setClientToDelete({ id: client.id, name: client.name })}
                                  className="flex items-center gap-2.5 whitespace-nowrap min-h-[44px] sm:min-h-0 py-2.5 sm:py-2 px-3.5 sm:px-3 rounded-lg w-full text-left no-underline cursor-pointer hover:bg-rose-50 dark:hover:bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                >
                                  <Trash2 className="h-[15px] w-[15px] text-rose-500 shrink-0" strokeWidth={2} />
                                  <span className="text-[13px] leading-none font-medium text-rose-600 dark:text-rose-400">
                                    Delete client
                                  </span>
                                </button>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>

                      {/* Row 2: Invoiced & Due */}
                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-gray-100 dark:border-[#27272a] text-[12px] leading-[16px] tabular-nums">
                        <span className="text-gray-500 dark:text-zinc-400">
                          Invoiced:{' '}
                          <strong className="text-gray-900 dark:text-white font-medium">
                            <Money
                              amountMinor={summary.invoicedCurrencies[0].totalInvoicedMinor}
                              currency={summary.invoicedCurrencies[0].currency}
                            />
                            {summary.invoicedCurrencies.length > 1 && ` (+${summary.invoicedCurrencies.length - 1})`}
                          </strong>
                        </span>
                        <span className="text-gray-500 dark:text-zinc-400">
                          Due:{' '}
                          <strong className={cn('font-medium', summary.hasDebt ? 'text-amber-600 dark:text-amber-400' : 'text-gray-900 dark:text-white')}>
                            {summary.debtCurrencies.length > 0 ? (
                              <Money
                                amountMinor={summary.debtCurrencies[0].outstandingMinor}
                                currency={summary.debtCurrencies[0].currency}
                              />
                            ) : (
                              '—'
                            )}
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Full-width Pagination Footer Bar (hidden md:flex) */}
              {filteredClients.length > 0 && (
                <>
                  <div className="hidden md:flex -mx-4 sm:-mx-6 lg:-mx-8 border-t border-gray-200 dark:border-[#27272a] pt-4 mt-6 px-4 sm:px-6 lg:px-8 items-center justify-between gap-4">
                  {/* Left: Show rows per page */}
                  <div className="flex items-center gap-2 text-[13px] text-gray-600 dark:text-zinc-400">
                    <span>Show</span>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="px-2.5 py-1.5 rounded-lg border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-900 dark:text-white inline-flex items-center gap-1.5 focus:outline-none transition-colors cursor-pointer">
                        <span>{rowsPerPage}</span>
                        <ChevronDown className="h-3 w-3 text-gray-400 dark:text-zinc-500" strokeWidth={2} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-[80px] p-1 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] shadow-none z-30">
                        {[10, 20, 50].map((num) => (
                          <DropdownMenuItem
                            key={num}
                            onClick={() => setRowsPerPage(num)}
                            className={cn(
                              'flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] leading-none cursor-pointer',
                              rowsPerPage === num
                                ? 'font-medium text-gray-900 dark:text-white bg-gray-50 dark:bg-[#222226]'
                                : 'font-normal text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#222226]'
                            )}
                          >
                            <span>{num}</span>
                            {rowsPerPage === num && <Check className="h-3.5 w-3.5 text-gray-900 dark:text-white shrink-0" strokeWidth={2} />}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <span>rows per page</span>
                  </div>

                  {/* Center: Page numbers */}
                  <div className="flex items-center gap-1">
                    {getPaginationPages(currentPage, totalPages).map((p, idx) => {
                      if (p === 'ellipsis') {
                        return (
                          <span
                            key={`ellipsis-${idx}`}
                            className="h-9 min-w-[36px] px-2.5 flex items-center justify-center text-[13px] text-gray-400 dark:text-zinc-500 select-none"
                          >
                            ...
                          </span>
                        );
                      }
                      const isActive = p === currentPage;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setCurrentPage(p)}
                          className={cn(
                            'h-9 min-w-[36px] px-2.5 rounded-lg text-[13px] tabular-nums transition-colors cursor-pointer',
                            isActive
                              ? 'border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] font-medium text-gray-900 dark:text-white'
                              : 'font-normal text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#18181b]'
                          )}
                          aria-current={isActive ? 'page' : undefined}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>

                  {/* Right: Previous & Next */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentPage <= 1}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>Previous</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                      disabled={currentPage >= totalPages}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                </div>

                  {/* Mobile Compact Single-Row Pagination Footer (flex md:hidden) */}
                  <div className="flex md:hidden items-center justify-between gap-3 border-t border-gray-200 dark:border-[#27272a] pt-4 mt-6 pb-[env(safe-area-inset-bottom)]">
                    <button
                      type="button"
                      onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                      disabled={safePage <= 1}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors tap-target cursor-pointer outline-none focus:outline-none"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>Previous</span>
                    </button>

                    <span className="text-[13px] font-medium text-gray-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                      Page {safePage} of {totalPages}
                    </span>

                    <button
                      type="button"
                      onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                      disabled={safePage >= totalPages}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors tap-target cursor-pointer outline-none focus:outline-none"
                    >
                      <span>Next</span>
                      <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                  </div>
                </>
              )}
            </>
          ) : (
            /* Clean Unboxed Empty Search State */
            <div className="border-0 bg-transparent p-12 text-center space-y-3">
              <Search className="h-8 w-8 text-gray-400 dark:text-zinc-500 mx-auto" strokeWidth={1.5} />
              <div className="space-y-1">
                <h3 className="text-[15px] font-semibold text-gray-900 dark:text-white">
                  No matching clients found
                </h3>
                <p className="text-[13px] text-gray-500 dark:text-zinc-400 max-w-sm mx-auto">
                  Your search or filter did not match any clients. Please try again.
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center justify-center h-9 px-3.5 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-[13px] font-medium text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer"
                >
                  Clear filters
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Slide-Over Client Details Drawer (Portaled with Backdrop & Exit Transition) */}
      {selectedClientId && (
        <ClientDetailsDrawer
          clientId={selectedClientId}
          onClose={handleCloseDrawer}
          onEdit={(detail) => setClientToEdit(detail)}
          onDelete={(id, name) => setClientToDelete({ id, name })}
        />
      )}

      {/* Shared Add Client Modal */}
      {showAddModal && (
        <AddClientModal
          defaultCurrency={defaultCurrency}
          onClose={() => setShowAddModal(false)}
          onCreated={(id) => {
            setShowAddModal(false);
            handleSelectClient(id);
            showToast('Client added successfully');
          }}
        />
      )}

      {/* Unified Edit Client Modal */}
      {clientToEdit && (
        <AddClientModal
          clientToEdit={clientToEdit}
          onClose={() => setClientToEdit(null)}
          onSuccess={() => {
            setClientToEdit(null);
            showToast('Client updated successfully');
          }}
        />
      )}

      {clientToDelete && (
        <DeleteClientModal
          client={clientToDelete}
          onClose={() => setClientToDelete(null)}
          onDeleted={() => {
            setClientToDelete(null);
            if (selectedClientId === clientToDelete.id) {
              handleSelectClient(null);
            }
            showToast('Client deleted successfully');
          }}
        />
      )}
    </div>
  );
}

// --------------------------------------------------------------------------
// Slide-Over Client Details Drawer (True Overlay & 3 Pinned Rows)
// --------------------------------------------------------------------------
function ClientDetailsDrawer({
  clientId,
  onClose,
  onEdit,
  onDelete,
}: {
  clientId: string;
  onClose: () => void;
  onEdit: (client: ClientDetail) => void;
  onDelete: (id: string, name: string) => void;
}) {
  const { showToast } = useToast();
  useModalScrollLock(true);
  const [isMounted, setIsMounted] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const handleClose = useCallback(() => {
    if (isClosing) return;
    setIsClosing(true);
    onClose();
  }, [isClosing, onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleClose]);

  const [activeTab, setActiveTab] = useState<'invoices' | 'payments' | 'links' | 'notes'>('invoices');
  const [isNotesSaving, setIsNotesSaving] = useState(false);
  const [notesDraft, setNotesDraft] = useState('');
  const [hasEditedNotes, setHasEditedNotes] = useState(false);

  // Link Modals
  const [showAddLink, setShowAddLink] = useState(false);
  const [linkToEdit, setLinkToEdit] = useState<ClientLinkRow | null>(null);
  const [linkToDelete, setLinkToDelete] = useState<ClientLinkRow | null>(null);

  // Record Payment Modal
  const [showRecordPayment, setShowRecordPayment] = useState(false);
  const [recordPaymentInvoiceId, setRecordPaymentInvoiceId] = useState<string | undefined>(undefined);

  // Live Queries
  const { data: rawClient, isLoading: isClientLoading } = useClient(clientId);
  const { data: rawInvoices, isLoading: isInvoicesLoading } = useInvoicesForClient(clientId);
  const { data: rawPayments, isLoading: isPaymentsLoading } = usePaymentsForClient(clientId);
  const { data: rawLinks, isLoading: isLinksLoading } = useClientLinks(clientId);
  const { data: profile } = useProfile();

  // Data Caching during exit transition
  const cachedClientRef = useRef(rawClient);
  if (rawClient) {
    cachedClientRef.current = rawClient;
  }
  const client = rawClient || cachedClientRef.current;

  const cachedInvoicesRef = useRef(rawInvoices);
  if (rawInvoices) {
    cachedInvoicesRef.current = rawInvoices;
  }
  const invoices = rawInvoices || cachedInvoicesRef.current;

  const cachedPaymentsRef = useRef(rawPayments);
  if (rawPayments) {
    cachedPaymentsRef.current = rawPayments;
  }
  const payments = rawPayments || cachedPaymentsRef.current;

  const cachedLinksRef = useRef(rawLinks);
  if (rawLinks) {
    cachedLinksRef.current = rawLinks;
  }
  const links = rawLinks || cachedLinksRef.current;

  // Readiness Gate (ADR 036, 038)
  const checkExists = useCallback(() => ClientRepo.exists(clientId), [clientId]);
  const hasClient = client !== null && client !== undefined;
  const { isLoading: isEntityLoading, isNotFound } = useEntityReady(hasClient, checkExists, clientId);

  // Sync notes draft on client load
  useEffect(() => {
    if (client && !hasEditedNotes) {
      setNotesDraft(client.notes || '');
    }
  }, [client, hasEditedNotes]);

  // Save notes handler
  const handleSaveNotes = async () => {
    try {
      setIsNotesSaving(true);
      await ClientRepo.update(clientId, { notes: notesDraft });
      setHasEditedNotes(false);
      showToast('Notes saved successfully');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save notes';
      showToast(msg, 'info');
    } finally {
      setIsNotesSaving(false);
    }
  };

  const clientAddress = useMemo(() => {
    if (!client?.notes) return '';
    const lines = client.notes.split('\n');
    const addressLine = lines.find((l) => l.startsWith('Address: '));
    if (addressLine) return addressLine.replace('Address: ', '').trim();
    return '';
  }, [client?.notes]);

  const clientDefaultCurrency = (client?.default_currency || profile?.default_currency || 'USD').toUpperCase();

  // Multi-currency metrics for drawer financial summary
  const { currencyMap, availableCurrencies, defaultActiveCurrency } = useMemo(() => {
    const map = new Map<string, { invoiced: number; paid: number; balance: number; lastDate: string | null }>();

    if (invoices) {
      for (const inv of invoices) {
        if (inv.displayStatus === 'void') continue;
        const curr = (inv.currency || clientDefaultCurrency).toUpperCase();
        if (!map.has(curr)) {
          map.set(curr, { invoiced: 0, paid: 0, balance: 0, lastDate: null });
        }
        const rec = map.get(curr)!;
        rec.invoiced += inv.total_minor;
        rec.paid += inv.amountPaidMinor;
        if (inv.balanceDueMinor > 0) {
          rec.balance += inv.balanceDueMinor;
        }
        if (inv.issue_date) {
          if (!rec.lastDate || inv.issue_date.localeCompare(rec.lastDate) > 0) {
            rec.lastDate = inv.issue_date;
          }
        }
      }
    }

    const list = Array.from(map.keys());
    if (list.length === 0) {
      list.push(clientDefaultCurrency);
      map.set(clientDefaultCurrency, { invoiced: 0, paid: 0, balance: 0, lastDate: null });
    }

    const initial = list.includes(clientDefaultCurrency) ? clientDefaultCurrency : list[0];
    return { currencyMap: map, availableCurrencies: list, defaultActiveCurrency: initial };
  }, [invoices, clientDefaultCurrency]);

  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const activeCurrency =
    selectedCurrency && availableCurrencies.includes(selectedCurrency)
      ? selectedCurrency
      : defaultActiveCurrency;

  const currentMetrics = currencyMap.get(activeCurrency) || {
    invoiced: 0,
    paid: 0,
    balance: 0,
    lastDate: null,
  };

  // Invoices lookup map for human-readable reversed payments
  const invoiceMap = useMemo(() => {
    const map: Record<string, InvoiceSummary> = {};
    if (invoices) {
      invoices.forEach((inv) => {
        map[inv.id] = inv;
      });
    }
    return map;
  }, [invoices]);

  const isDrawerLoading = !client && (isEntityLoading || isClientLoading);

  if (!isMounted) return null;

  return createPortal(
    <>
      <div
        onTouchMove={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault();
          }
        }}
        className="fixed inset-0 z-40 flex items-end sm:items-stretch sm:justify-end touch-none overscroll-none"
      >
        {/* Backdrop with Fade In / Out */}
        <div
          onClick={handleClose}
          onTouchMove={(e) => {
            if (e.target === e.currentTarget) {
              e.preventDefault();
            }
          }}
          className={cn(
            'absolute inset-0 bg-black/25 dark:bg-black/50 transition-opacity touch-none overscroll-none',
            isClosing
              ? 'animate-out fade-out duration-200 fill-mode-forwards'
              : 'animate-in fade-in duration-200'
          )}
          aria-hidden="true"
        />

        {/* Mobile 92dvh Rounded Sheet / Desktop Right Slide-Over Drawer */}
        <aside
          style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
          className={cn(
            'relative z-10 w-full h-[92dvh] rounded-t-2xl border-t border-gray-200 dark:border-[#27272a] sm:h-screen sm:w-[540px] md:w-[580px] sm:rounded-r-none sm:rounded-l-2xl sm:border-t-0 sm:border-l bg-white dark:bg-[#121215] shadow-none flex flex-col overflow-hidden touch-auto text-left font-sans',
            isClosing
              ? 'animate-out slide-out-to-bottom sm:slide-out-to-right duration-200 fill-mode-forwards'
              : 'animate-in slide-in-from-bottom sm:slide-in-from-right duration-200'
          )}
        >
          {/* Mobile Drag Handle (drag-to-dismiss strictly anchored to handle + Row 1 header) */}
          <div
            onTouchStart={(e) => {
              dragStartY.current = e.touches[0].clientY;
            }}
            onTouchMove={(e) => {
              if (dragStartY.current !== null) {
                const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
                setDragOffsetY(delta);
              }
            }}
            onTouchEnd={() => {
              if (dragOffsetY > 70) {
                handleClose();
              }
              setDragOffsetY(0);
              dragStartY.current = null;
            }}
            className="sm:hidden flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
          >
            <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-600" />
          </div>

          {/* Header Architecture: Full-Bleed Top Divider + Pinned Identity & Actions */}
          {/* Row 1: Client Details title + circular ✕ close button */}
          <div
            onTouchStart={(e) => {
              dragStartY.current = e.touches[0].clientY;
            }}
            onTouchMove={(e) => {
              if (dragStartY.current !== null) {
                const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
                setDragOffsetY(delta);
              }
            }}
            onTouchEnd={() => {
              if (dragOffsetY > 70) {
                handleClose();
              }
              setDragOffsetY(0);
              dragStartY.current = null;
            }}
            className="flex items-center justify-between px-5 pt-2.5 pb-3.5 sm:px-6 sm:py-4 border-b border-gray-100 dark:border-[#27272a] shrink-0"
          >
            <span className="text-[12px] font-medium text-gray-500 dark:text-zinc-400">Client Details</span>
            <button
              type="button"
              onClick={handleClose}
              className="w-7 h-7 inline-flex items-center justify-center rounded-lg bg-gray-100 hover:bg-gray-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-gray-600 dark:text-zinc-300 transition-colors cursor-pointer"
              aria-label="Close client details"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

        <div className="p-5 sm:p-6 border-b border-gray-100 dark:border-[#27272a] shrink-0 space-y-3.5">
          {/* Row 2: Client Name + subtitle (Email / Company) */}
          {isDrawerLoading ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-6 w-48 bg-gray-200 dark:bg-[#27272a] rounded" />
              <div className="h-4 w-32 bg-gray-200 dark:bg-[#27272a] rounded" />
            </div>
          ) : isNotFound && !client ? (
            <div className="text-[14px] text-amber-600 dark:text-amber-400 font-medium">Client not found</div>
          ) : client ? (
            <div>
              <h2 className="text-[18px] leading-[24px] font-semibold text-gray-900 dark:text-white tracking-tight">
                {client.name}
              </h2>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400 mt-0.5">
                {client.company ? `${client.company} • ` : ''}{client.email || 'No email registered'}
              </p>
            </div>
          ) : null}

          {/* Row 3: Action Buttons (+ Create Invoice, Edit, ⋮ 3-dots) */}
          {!isDrawerLoading && !isNotFound && client && (
            <div className="flex items-center gap-2 pt-0.5">
              <Link
                href={`/invoices/new?clientId=${client.id}&from=${encodeURIComponent('/clients')}`}
                prefetch={false}
                className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors no-underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Create Invoice</span>
              </Link>

              <button
                type="button"
                onClick={() => onEdit(client)}
                className="h-9 px-3.5 inline-flex items-center gap-2 rounded-xl bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-[13px] font-medium text-gray-700 dark:text-zinc-200 transition-all outline-none focus:outline-none cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Edit</span>
              </button>

              <div className="relative ml-auto">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="w-9 h-9 inline-flex items-center justify-center rounded-xl bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 transition-all outline-none focus:outline-none focus-visible:outline-none cursor-pointer"
                      aria-label="More actions"
                    >
                      <MoreVertical className="h-4 w-4 shrink-0" strokeWidth={2} />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-44 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1 shadow-none z-50"
                  >
                    <DropdownMenuItem
                      onClick={() => onDelete(client.id, client.name)}
                      className="w-full px-3 py-2 text-left text-[12px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete Client</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Body with Generous Safe-Area Bottom Padding */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain overscroll-x-none touch-pan-y px-5 sm:px-6 pt-5 pb-[max(2rem,calc(env(safe-area-inset-bottom)+1rem))] sm:pb-16 space-y-6">
          {isDrawerLoading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-32 bg-gray-100 dark:bg-[#18181b] rounded-2xl" />
              <div className="h-32 bg-gray-100 dark:bg-[#18181b] rounded-2xl" />
            </div>
          ) : isNotFound && !client ? (
            <div className="p-8 text-center space-y-3">
              <AlertTriangle className="h-8 w-8 text-amber-500 mx-auto" />
              <h4 className="text-[15px] font-semibold text-gray-900 dark:text-white">Client Not Found</h4>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400">
                This client record may have been deleted or has not synced to this device yet.
              </p>
            </div>
          ) : !client ? null : (
            <>
              {/* CLIENT INFO Block */}
              <div className="space-y-2.5">
                <h4 className="text-[11px] font-medium text-gray-400 dark:text-zinc-500 uppercase tracking-wider">
                  CLIENT INFO
                </h4>
                <div className="rounded-2xl border border-gray-200 dark:border-[#27272a] bg-[#F9FAFB] dark:bg-[#18181b] p-4 space-y-2 text-[13px] leading-[22px]">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Status:</span>
                    {currentMetrics.balance > 0 ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] leading-[16px] font-medium border bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                        Outstanding Balance
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] leading-[16px] font-medium border bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Settled
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Type:</span>
                    <span className="font-semibold text-gray-900 dark:text-white capitalize">
                      {client.company ? 'Business' : 'Individual'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Phone:</span>
                    {client.phone ? (
                      <a
                        href={`tel:${client.phone}`}
                        className="font-semibold text-gray-700 dark:text-zinc-300 hover:text-gray-950 dark:hover:text-white transition-colors no-underline cursor-pointer"
                      >
                        {client.phone}
                      </a>
                    ) : (
                      <span className="text-gray-400 dark:text-zinc-500">—</span>
                    )}
                  </div>

                  <div className="flex items-start justify-between gap-4">
                    <span className="text-gray-500 dark:text-zinc-400 shrink-0">Address:</span>
                    <span className="font-semibold text-gray-900 dark:text-white text-right whitespace-pre-line truncate max-w-[240px]">
                      {clientAddress || '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Added on:</span>
                    <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
                      {formatDisplayDate(client.created_at)}
                    </span>
                  </div>
                </div>
              </div>

              {/* FINANCIAL SUMMARY Block (Snapping currency switcher pill, no breakdown footer) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-[11px] font-medium text-gray-400 dark:text-zinc-500 uppercase tracking-wider">
                    FINANCIAL SUMMARY
                  </h4>
                  {availableCurrencies.length > 1 && (
                    <div className="inline-flex items-center rounded-lg border border-gray-200 dark:border-[#27272a] p-0.5 bg-gray-50 dark:bg-[#18181b]">
                      {availableCurrencies.map((curr) => (
                        <button
                          key={curr}
                          type="button"
                          onClick={() => setSelectedCurrency(curr)}
                          className={cn(
                            'px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer',
                            activeCurrency === curr
                              ? 'bg-white dark:bg-[#27272a] text-gray-900 dark:text-white shadow-xs'
                              : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
                          )}
                        >
                          {curr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-gray-200 dark:border-[#27272a] bg-[#F9FAFB] dark:bg-[#18181b] p-4 space-y-2 text-[13px] leading-[22px]">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Total Invoiced:</span>
                    <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
                      <Money amountMinor={currentMetrics.invoiced} currency={activeCurrency} />
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Total Paid:</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      <Money amountMinor={currentMetrics.paid} currency={activeCurrency} />
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-gray-200/60 dark:border-[#27272a] pt-2">
                    <span className="text-gray-500 dark:text-zinc-400">Balance Due:</span>
                    <span className={cn('tabular-nums font-semibold', currentMetrics.balance > 0 ? 'text-amber-600 dark:text-amber-400 font-bold' : 'text-gray-900 dark:text-white')}>
                      <Money amountMinor={currentMetrics.balance} currency={activeCurrency} />
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-gray-500 dark:text-zinc-400">Last Invoice Date:</span>
                    <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
                      {formatDisplayDate(currentMetrics.lastDate)}
                    </span>
                  </div>
                </div>
              </div>

              {/* The 4 Drawer Tabs */}
              <div className="space-y-4 pt-2">
                {/* Tab Navigation */}
                <div className="flex border-b border-gray-200 dark:border-[#27272a] gap-4 sm:gap-5 text-[13px] font-medium -mx-5 px-5 sm:-mx-6 sm:px-6 overflow-x-auto overscroll-x-contain">
                  {(['invoices', 'payments', 'links', 'notes'] as const).map((tab) => {
                    const isActive = activeTab === tab;
                    const labels: Record<string, string> = {
                      invoices: `Invoices (${invoices?.length || 0})`,
                      payments: `Payments (${payments?.length || 0})`,
                      links: `Links (${links?.length || 0})`,
                      notes: 'Notes',
                    };

                    return (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setActiveTab(tab)}
                        className={cn(
                          'pb-2.5 transition-colors relative cursor-pointer capitalize shrink-0 whitespace-nowrap',
                          isActive
                            ? 'text-blue-600 dark:text-blue-400 font-semibold'
                            : 'text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
                        )}
                      >
                        {labels[tab]}
                        {isActive && (
                          <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Tab 1: Invoices */}
                {activeTab === 'invoices' && (
                  <div className="space-y-3">
                    {!invoices || invoices.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-gray-200 dark:border-[#27272a] rounded-2xl space-y-2">
                        <FileText className="h-6 w-6 text-gray-400 mx-auto" />
                        <p className="text-[13px] text-gray-500 dark:text-zinc-400">
                          No invoices issued for this client yet.
                        </p>
                        <Link
                          href={`/invoices/new?clientId=${client.id}&from=${encodeURIComponent('/clients')}`}
                          prefetch={false}
                          className="text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                        >
                          <Plus className="h-3.5 w-3.5" /> Issue first invoice
                        </Link>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden">
                        <div className="divide-y divide-gray-100 dark:divide-[#27272a]">
                          {invoices.map((inv) => (
                            <Link
                              key={inv.id}
                              href={`/invoices/${inv.id}?from=${encodeURIComponent(`/clients?id=${client.id}`)}`}
                              prefetch={false}
                              onClick={() => {
                                if (typeof window !== 'undefined') {
                                  captureMainScroll(buildListScrollKey('/clients', window.location.search));
                                }
                              }}
                              className="p-3.5 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors no-underline block"
                            >
                              <div className="space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <span className="text-[13px] font-semibold text-gray-900 dark:text-white tabular-nums">
                                    {inv.invoice_number}
                                  </span>
                                  <StatusBadge status={inv.displayStatus} />
                                </div>
                                <div className="text-[11px] text-gray-400 dark:text-zinc-500 tabular-nums">
                                  Due: {formatDisplayDate(inv.due_date)}
                                </div>
                              </div>
                              <div className="text-right">
                                <span className="text-[13px] font-semibold text-gray-900 dark:text-white tabular-nums block">
                                  <Money amountMinor={inv.total_minor} currency={inv.currency} />
                                </span>
                                {inv.balanceDueMinor > 0 && (
                                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 tabular-nums block">
                                    Bal: <Money amountMinor={inv.balanceDueMinor} currency={inv.currency} />
                                  </span>
                                )}
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 2: Payments (Balanced 2-Line Rows) */}
                {activeTab === 'payments' && (
                  <div className="space-y-3">
                    {!payments || payments.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-gray-200 dark:border-[#27272a] rounded-2xl space-y-1">
                        <DollarSign className="h-6 w-6 text-gray-400 mx-auto" />
                        <p className="text-[13px] text-gray-500 dark:text-zinc-400">
                          No payments recorded for this client yet.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden divide-y divide-gray-100 dark:divide-[#27272a]">
                        {payments.map((p) => {
                          const isReversed = p.amount_minor < 0 || Boolean(p.reverses_id);
                          const inv = invoiceMap[p.invoice_id];
                          const invNumber = inv?.invoice_number || (p as any).invoice_number || 'INV-...';
                          const methodLabel = p.method
                            ? p.method.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
                            : 'Payment';

                          return (
                            <div key={p.id} className="p-3.5 flex items-center justify-between text-[13px] gap-3">
                              <div className="min-w-0 flex-1 space-y-0.5">
                                {/* Line 1: Date + Payment Method Pill */}
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
                                    {formatDisplayDate(p.occurred_at || p.created_at)}
                                  </span>
                                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400">
                                    {methodLabel}
                                  </span>
                                </div>
                                {/* Line 2: Subtitle */}
                                <p
                                  className={cn(
                                    'text-[12px] truncate max-w-[280px]',
                                    isReversed
                                      ? 'text-rose-500 dark:text-rose-400'
                                      : 'text-gray-500 dark:text-zinc-400'
                                  )}
                                >
                                  {isReversed
                                    ? `Payment reversed · ${invNumber}`
                                    : `Payment for ${invNumber}`}
                                </p>
                              </div>

                              {/* Right: Amount */}
                              <span
                                className={cn(
                                  'font-semibold tabular-nums shrink-0',
                                  isReversed
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-emerald-600 dark:text-emerald-400'
                                )}
                              >
                                {isReversed ? '-' : '+'}
                                <Money
                                  amountMinor={Math.abs(p.amount_minor)}
                                  currency={p.currency || activeCurrency}
                                />
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 3: Document Links */}
                {activeTab === 'links' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-medium text-gray-500 dark:text-zinc-400">
                        External Links
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddLink(true)}
                        className="text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Link
                      </button>
                    </div>

                    {!links || links.length === 0 ? (
                      <div className="p-6 text-center border border-dashed border-gray-200 dark:border-[#27272a] rounded-2xl space-y-1">
                        <ExternalLink className="h-6 w-6 text-gray-400 mx-auto" />
                        <p className="text-[13px] text-gray-500 dark:text-zinc-400">
                          No links added yet. Add links to contracts, drive folders, or project boards.
                        </p>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden divide-y divide-gray-100 dark:divide-[#27272a]">
                        {links.map((link) => {
                          let hostname = '';
                          try {
                            hostname = new URL(link.url).hostname.replace('www.', '');
                          } catch {
                            hostname = link.url;
                          }

                          return (
                            <div key={link.id} className="p-3.5 flex items-center justify-between gap-3 text-[13px]">
                              <div className="min-w-0">
                                <a
                                  href={link.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-medium text-gray-700 dark:text-zinc-300 hover:text-gray-950 dark:hover:text-white transition-colors flex items-center gap-1.5 no-underline truncate cursor-pointer"
                                >
                                  <span>{link.label}</span>
                                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                                </a>
                                <span className="text-[11px] text-gray-400 dark:text-zinc-500 block truncate">
                                  {hostname}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setLinkToEdit(link)}
                                  className="p-1.5 text-gray-400 hover:text-gray-700 dark:hover:text-zinc-300 rounded-lg hover:bg-gray-100 dark:hover:bg-[#222226] cursor-pointer"
                                  title="Edit link"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setLinkToDelete(link)}
                                  className="p-1.5 text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-gray-100 dark:hover:bg-[#222226] cursor-pointer"
                                  title="Delete link"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Tab 4: Notes */}
                {activeTab === 'notes' && (
                  <div className="space-y-3">
                    <label className="block text-[12px] font-medium text-gray-500 dark:text-zinc-400">
                      Private Notes & Custom Metadata
                    </label>
                    <textarea
                      rows={5}
                      value={notesDraft}
                      onChange={(e) => {
                        setNotesDraft(e.target.value);
                        setHasEditedNotes(true);
                      }}
                      placeholder="Add private client notes, tax registration numbers, address details..."
                      className="w-full p-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#18181b] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveNotes}
                        disabled={isNotesSaving}
                        className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {isNotesSaving ? 'Saving...' : 'Save Notes'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
        </aside>
      </div>

      {/* Nested Link Modals */}
      {showAddLink && (
        <AddLinkModal
          clientId={clientId}
          onClose={() => setShowAddLink(false)}
          onAdded={() => {
            setShowAddLink(false);
            showToast('Link added successfully');
          }}
        />
      )}

      {linkToEdit && (
        <EditLinkModal
          link={linkToEdit}
          onClose={() => setLinkToEdit(null)}
          onUpdated={() => {
            setLinkToEdit(null);
            showToast('Link updated successfully');
          }}
        />
      )}

      {linkToDelete && (
        <DeleteLinkModal
          link={linkToDelete}
          onClose={() => setLinkToDelete(null)}
          onDeleted={() => {
            setLinkToDelete(null);
            showToast('Link removed successfully');
          }}
        />
      )}

      {/* Record Payment Modal */}
      {showRecordPayment && (
        <RecordPaymentModal
          clientId={clientId}
          invoiceId={recordPaymentInvoiceId}
          onClose={() => {
            setShowRecordPayment(false);
            setRecordPaymentInvoiceId(undefined);
          }}
        />
      )}
    </>,
    document.body
  );
}

// --------------------------------------------------------------------------
function DeleteClientModal({
  client,
  onClose,
  onDeleted,
}: {
  client: { id: string; name: string };
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { showToast } = useToast();
  useModalScrollLock(true);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await ClientRepo.softDelete(client.id);
      onDeleted();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete client';
      showToast(msg, 'info');
    } finally {
      setIsDeleting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className="w-full sm:max-w-[420px] h-auto max-h-[85dvh] sm:h-auto rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 text-left font-sans"
      >
        {/* Mobile Drag Handle */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-600" />
        </div>

        {/* Pinned Header */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-6 py-4 border-b border-gray-100 dark:border-[#27272a] flex items-center justify-between gap-4 shrink-0"
        >
          <h3 className="text-[18px] leading-[24px] font-semibold text-gray-900 dark:text-white">
            Delete Client
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] text-gray-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4 text-gray-800 dark:text-zinc-200" strokeWidth={2.25} />
          </button>
        </div>

        <div className="overflow-y-auto min-h-0 overscroll-contain px-6 py-5 space-y-2.5">
          <p className="text-[14px] leading-[22px] text-gray-600 dark:text-zinc-300 text-pretty">
            <span className="font-semibold text-gray-900 dark:text-white">{client.name}</span> will be removed from your active client list.
          </p>
          <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400 text-pretty">
            Past invoices and payment history remain available in Invoices, Payments, and your reports.
          </p>
        </div>

        <div className="shrink-0 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-gray-50/60 dark:bg-[#121215] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 sm:h-9 w-full sm:w-auto px-4 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-200 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="h-11 sm:h-9 w-full sm:w-auto px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
          >
            {isDeleting ? 'Deleting...' : 'Delete Client'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function AddLinkModal({
  clientId,
  onClose,
  onAdded,
}: {
  clientId: string;
  onClose: () => void;
  onAdded: () => void;
}) {
  const { showToast } = useToast();
  useModalScrollLock(true);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !url.trim()) {
      showToast('Label and URL are required', 'info');
      return;
    }

    try {
      setIsSubmitting(true);
      await ClientLinkRepo.add(clientId, label.trim(), url.trim());
      onAdded();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add link';
      showToast(msg, 'info');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className="w-full sm:max-w-[460px] h-[85dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 text-left font-sans"
      >
        {/* Mobile Drag Handle */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700 mx-auto" />
        </div>

        {/* Pinned Header */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-5 pt-2 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4 border-b border-gray-100 dark:border-[#27272a] shrink-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[17px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                Add Document Link
              </h3>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400 mt-0.5">
                Attach a link or asset URL to this client.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] text-gray-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4 text-gray-800 dark:text-zinc-200" strokeWidth={2.25} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5 space-y-3.5">
            <div>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                Link Label
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Google Drive Assets, Figma Board..."
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                URL
              </label>
              <input
                type="url"
                required
                placeholder="https://..."
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 sm:h-10 w-full sm:w-auto px-4 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer inline-flex items-center justify-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 sm:h-10 w-full sm:w-auto px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center"
            >
              {isSubmitting ? 'Adding...' : 'Add Link'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function EditLinkModal({
  link,
  onClose,
  onUpdated,
}: {
  link: ClientLinkRow;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { showToast } = useToast();
  useModalScrollLock(true);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [label, setLabel] = useState(link.label);
  const [url, setUrl] = useState(link.url);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !url.trim()) {
      showToast('Label and URL are required', 'info');
      return;
    }

    try {
      setIsSubmitting(true);
      await ClientLinkRepo.update(link.id, { label: label.trim(), url: url.trim() });
      onUpdated();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update link';
      showToast(msg, 'info');
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className="w-full sm:max-w-[460px] h-[85dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 text-left font-sans"
      >
        {/* Mobile Drag Handle */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700 mx-auto" />
        </div>

        {/* Pinned Header */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-5 pt-2 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4 border-b border-gray-100 dark:border-[#27272a] shrink-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[17px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                Edit Document Link
              </h3>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400 mt-0.5">
                Update document link details.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] text-gray-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4 text-gray-800 dark:text-zinc-200" strokeWidth={2.25} />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5 space-y-3.5">
            <div>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                Link Label
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            <div>
              <label className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300 mb-1">
                URL
              </label>
              <input
                type="url"
                required
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
            </div>
          </div>

          <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="h-11 sm:h-10 w-full sm:w-auto px-4 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer inline-flex items-center justify-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 sm:h-10 w-full sm:w-auto px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center"
            >
              {isSubmitting ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

function DeleteLinkModal({
  link,
  onClose,
  onDeleted,
}: {
  link: ClientLinkRow;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { showToast } = useToast();
  useModalScrollLock(true);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await ClientLinkRepo.softDelete(link.id);
      onDeleted();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to delete link';
      showToast(msg, 'info');
    } finally {
      setIsDeleting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className="w-full sm:max-w-[460px] h-[85dvh] sm:h-auto sm:max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 text-left font-sans"
      >
        {/* Mobile Drag Handle */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700 mx-auto" />
        </div>

        {/* Pinned Header */}
        <div
          onTouchStart={(e) => {
            dragStartY.current = e.touches[0].clientY;
          }}
          onTouchMove={(e) => {
            if (dragStartY.current !== null) {
              const delta = Math.max(0, e.touches[0].clientY - dragStartY.current);
              setDragOffsetY(delta);
            }
          }}
          onTouchEnd={() => {
            if (dragOffsetY > 70) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-5 pt-2 pb-3.5 sm:px-6 sm:pt-5 sm:pb-4 border-b border-gray-100 dark:border-[#27272a] shrink-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-[17px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                Remove Document Link
              </h3>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400 mt-0.5">
                Remove this link from client profile.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] text-gray-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <X className="h-4 w-4 text-gray-800 dark:text-zinc-200" strokeWidth={2.25} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5 space-y-3">
          <p className="text-[13px] text-gray-600 dark:text-zinc-300 leading-relaxed">
            Are you sure you want to remove the link <strong className="text-gray-900 dark:text-white">{link.label}</strong>?
          </p>
        </div>

        <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="h-11 sm:h-10 w-full sm:w-auto px-4 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer inline-flex items-center justify-center"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isDeleting}
            className="h-11 sm:h-10 w-full sm:w-auto px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center"
          >
            {isDeleting ? 'Removing...' : 'Remove Link'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// --------------------------------------------------------------------------
// Skeleton Placeholder for Clients Master Table
// --------------------------------------------------------------------------
function ClientsTableSkeleton() {
  return (
    <div className="w-full space-y-3 animate-pulse text-left font-sans">
      <div className="rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#121215] overflow-hidden p-4 space-y-4">
        <div className="h-5 w-40 bg-gray-200 dark:bg-[#27272a] rounded" />
        <div className="space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-12 bg-gray-100 dark:bg-[#18181b] rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}
