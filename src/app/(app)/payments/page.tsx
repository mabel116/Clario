'use client';

import React, { Suspense, useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAllPayments, useProfile } from '../../../lib/data/hooks';
import { PaymentRepo } from '../../../lib/data/payment';
import { useDataReady } from '../../../lib/data/readiness';
import { PaymentWithContext } from '../../../lib/data/types';
import { Money } from '../../../components/ui/money';
import { FinishPaymentIllustration } from '../../../components/OnboardingIllustrations';
import { StatusBadge } from '../../../components/ui/badge';
import { formatDateDisplay } from '../../../components/ui/DatePickerPopover';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '../../../components/ui/dropdown-menu';
import { useToast } from '../../../components/Toast';
import { RecordPaymentModal } from '../../../components/RecordPaymentModal';
import { useModalScrollLock } from '../../../lib/modal-lock';
import {
  buildListScrollKey,
  captureMainScroll,
  peekListScroll,
  clearListScroll,
} from '../../../lib/scroll-restoration';
import { cn } from '../../../lib/utils';
import {
  Plus,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  MoreVertical,
  Eye,
  ExternalLink,
  RotateCcw,
  CreditCard,
} from 'lucide-react';

type PaymentStatusFilter = 'all' | 'received' | 'reversed' | 'reversal';
type PaymentMethodFilter = 'all' | 'bank_transfer' | 'card' | 'cash' | 'mobile_money' | 'other';
type PaymentDateFilter = 'all' | 'today' | 'last_7_days' | 'last_30_days' | 'this_year';
type PaymentState = 'received' | 'reversed' | 'reversal';

const VALID_STATUS_FILTERS: PaymentStatusFilter[] = ['all', 'received', 'reversed', 'reversal'];
const VALID_METHOD_FILTERS: PaymentMethodFilter[] = ['all', 'bank_transfer', 'card', 'cash', 'mobile_money', 'other'];
const VALID_DATE_FILTERS: PaymentDateFilter[] = ['all', 'today', 'last_7_days', 'last_30_days', 'this_year'];

const STATUS_OPTIONS: Array<{ id: PaymentStatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'received', label: 'Received' },
  { id: 'reversed', label: 'Reversed' },
  { id: 'reversal', label: 'Reversal' },
];

const METHOD_OPTIONS: Array<{ id: PaymentMethodFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'bank_transfer', label: 'Bank Transfer' },
  { id: 'card', label: 'Card' },
  { id: 'cash', label: 'Cash' },
  { id: 'mobile_money', label: 'Mobile Money' },
  { id: 'other', label: 'Other' },
];

const DATE_OPTIONS: Array<{ id: PaymentDateFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'last_7_days', label: 'Last 7 Days' },
  { id: 'last_30_days', label: 'Last 30 Days' },
  { id: 'this_year', label: 'This Year' },
];

const SECONDARY_SURFACE_CLASS =
  'bg-white dark:bg-[#18181b] border border-[#F3F4F6] dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none hover:bg-gray-50/80 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 transition-all outline-none focus:outline-none cursor-pointer';

function normalizeMethodKey(method?: string | null): Exclude<PaymentMethodFilter, 'all'> {
  if (!method) return 'other';
  const m = method.toLowerCase().trim();
  if (m === 'bank_transfer' || m === 'bank transfer') return 'bank_transfer';
  if (m === 'card') return 'card';
  if (m === 'cash') return 'cash';
  if (m === 'mobile_money' || m === 'mobile money') return 'mobile_money';
  return 'other';
}

function formatMethodLabel(method?: string | null): string {
  if (!method) return 'Other';
  const m = method.toLowerCase().trim();
  if (m === 'bank_transfer' || m === 'bank transfer') return 'Bank Transfer';
  if (m === 'card') return 'Card';
  if (m === 'cash') return 'Cash';
  if (m === 'mobile_money' || m === 'mobile money') return 'Mobile Money';
  if (m === 'other') return 'Other';
  return method.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const AUTO_REVERSAL_UUID_REGEX =
  /^Reversal of payment [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function formatDisplayPaymentNote(note?: string | null): string {
  const trimmed = note?.trim();
  if (!trimmed || AUTO_REVERSAL_UUID_REGEX.test(trimmed)) {
    return '—';
  }
  return trimmed;
}

function getPaymentState(payment: PaymentWithContext, reversedIds: Set<string>): PaymentState {
  if (Boolean(payment.reverses_id) || payment.amount_minor < 0) return 'reversal';
  if (reversedIds.has(payment.id)) return 'reversed';
  return 'received';
}

function parseLocalDateOnly(dateStr?: string | null): Date | null {
  if (!dateStr) return null;
  const isoDate = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr;
  const parts = isoDate.split('-');
  if (parts.length !== 3) return null;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
  const d = new Date(year, month - 1, day);
  return isNaN(d.getTime()) ? null : d;
}

function matchesDateFilter(dateStr: string | null | undefined, filter: PaymentDateFilter): boolean {
  if (filter === 'all') return true;
  const target = parseLocalDateOnly(dateStr);
  if (!target) return false;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86400000);

  if (filter === 'today') return diffDays === 0;
  if (filter === 'last_7_days') return diffDays >= 0 && diffDays <= 7;
  if (filter === 'last_30_days') return diffDays >= 0 && diffDays <= 30;
  if (filter === 'this_year') return target.getFullYear() === today.getFullYear();
  return true;
}

function getPaginationPages(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  if (current <= 3 || current >= total - 2) {
    return [1, 2, 3, 'ellipsis', total - 2, total - 1, total];
  }
  return [1, 'ellipsis', current - 1, current, current + 1, 'ellipsis', total];
}

function PaymentsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse" aria-busy="true" aria-label="Loading payments ledger">
      {/* Filter bar skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="h-10 sm:h-9 w-full lg:max-w-[420px] rounded-xl bg-gray-100 dark:bg-[#18181b]" />
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="h-9 w-24 rounded-xl bg-gray-100 dark:bg-[#18181b]" />
          <div className="h-9 w-28 rounded-xl bg-gray-100 dark:bg-[#18181b]" />
          <div className="h-9 w-24 rounded-xl bg-gray-100 dark:bg-[#18181b]" />
        </div>
      </div>

      {/* Desktop table skeleton */}
      <div className="hidden md:block rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden">
        <div className="h-11 bg-gray-50/80 dark:bg-[#121215] border-b border-gray-200 dark:border-[#27272a]" />
        <div className="divide-y divide-gray-100 dark:divide-[#27272a]">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="px-4 py-4 flex items-center justify-between gap-4">
              <div className="h-4 w-24 rounded bg-gray-200/70 dark:bg-[#27272a]" />
              <div className="space-y-1.5 flex-1 max-w-[200px]">
                <div className="h-4 w-32 rounded bg-gray-200/70 dark:bg-[#27272a]" />
                <div className="h-3 w-40 rounded bg-gray-100 dark:bg-[#222226]" />
              </div>
              <div className="h-4 w-24 rounded bg-gray-100 dark:bg-[#222226]" />
              <div className="h-6 w-28 rounded-lg bg-gray-100 dark:bg-[#222226]" />
              <div className="h-4 w-20 rounded bg-gray-200/70 dark:bg-[#27272a]" />
              <div className="h-6 w-20 rounded-full bg-gray-100 dark:bg-[#222226]" />
              <div className="h-8 w-8 rounded-lg bg-gray-100 dark:bg-[#222226]" />
            </div>
          ))}
        </div>
      </div>

      {/* Mobile cards skeleton */}
      <div className="md:hidden space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-4 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="h-4 w-24 rounded bg-gray-200/70 dark:bg-[#27272a]" />
                <div className="h-3.5 w-32 rounded bg-gray-100 dark:bg-[#222226]" />
              </div>
              <div className="h-6 w-20 rounded-full bg-gray-100 dark:bg-[#222226]" />
            </div>
            <div className="pt-3 border-t border-gray-100 dark:border-[#27272a] flex items-center justify-between">
              <div className="h-4 w-36 rounded bg-gray-100 dark:bg-[#222226]" />
              <div className="h-5 w-20 rounded bg-gray-200/70 dark:bg-[#27272a]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface ReversePaymentModalProps {
  payment: PaymentWithContext;
  onClose: () => void;
  onReversed: () => void;
}

function ReversePaymentModal({ payment, onClose, onReversed }: ReversePaymentModalProps) {
  const { showToast } = useToast();
  const [isMounted, setIsMounted] = useState(false);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useModalScrollLock(true);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isSubmitting]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    try {
      setIsSubmitting(true);
      await PaymentRepo.reverse(payment.id, reason.trim() || undefined);
      showToast('Payment reversed', 'success');
      onReversed();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to reverse payment.';
      showToast(msg, 'info');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isMounted) return null;

  return createPortal(
    <div
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/50 dark:bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="reverse-payment-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className="w-full sm:max-w-[480px] h-auto max-h-[85dvh] sm:h-auto rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200 text-left font-sans"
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
            if (dragOffsetY > 70 && !isSubmitting) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden flex justify-center pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-600" />
        </div>

        {/* Full-Bleed Header Shelf */}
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
            if (dragOffsetY > 70 && !isSubmitting) {
              onClose();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-5 pt-3 pb-4 sm:px-6 sm:py-5 border-b border-gray-100 dark:border-[#27272a] flex items-start justify-between gap-4 shrink-0"
        >
          <div>
            <h3
              id="reverse-payment-title"
              className="text-[18px] leading-[24px] font-semibold text-gray-900 dark:text-white"
            >
              Reverse Payment
            </h3>
            <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-0.5">
              {payment.invoice_number || 'Payment'} · {payment.client_name || 'Unknown Client'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label="Close reverse payment dialog"
            className="h-8 w-8 rounded-lg bg-gray-100 hover:bg-gray-200/80 dark:bg-[#222226] dark:hover:bg-[#2a2a30] text-gray-600 dark:text-zinc-300 flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
          {/* Structured Body */}
          <div className="overflow-y-auto min-h-0 overscroll-contain px-5 py-5 sm:px-6 sm:py-6 space-y-5">
            {/* Group 1: Inset Summary + 1-Line Impact */}
            <div className="space-y-3">
              <div className="rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-100 dark:border-[#27272a] px-4 py-3.5 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-500 dark:text-zinc-400">Amount</span>
                  <Money
                    amountMinor={Math.abs(payment.amount_minor)}
                    currency={payment.currency}
                    variant="inline"
                    className="text-gray-900 dark:text-white font-semibold tabular-nums"
                  />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-500 dark:text-zinc-400">Date</span>
                  <span className="text-gray-700 dark:text-zinc-300 tabular-nums">
                    {formatDateDisplay(payment.occurred_at || payment.created_at) || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <span className="text-gray-500 dark:text-zinc-400">Method</span>
                  <span className="text-gray-700 dark:text-zinc-300">
                    {formatMethodLabel(payment.method)}
                  </span>
                </div>
              </div>

              <p className="text-[13px] leading-[20px] text-gray-600 dark:text-zinc-300">
                This adds{' '}
                <Money
                  amountMinor={Math.abs(payment.amount_minor)}
                  currency={payment.currency}
                  variant="inline"
                  className="font-semibold text-gray-900 dark:text-white tabular-nums"
                />{' '}
                back to the balance due on{' '}
                <span className="font-semibold text-gray-900 dark:text-white">
                  {payment.invoice_number || 'this invoice'}
                </span>
                .
              </p>
            </div>

            {/* Group 2: Soft-Fill Reason Input + Tucked Helper Caption */}
            <div className="space-y-2">
              <label
                htmlFor="reversal-reason-input"
                className="block text-[13px] font-medium text-gray-700 dark:text-zinc-200"
              >
                Reason (optional)
              </label>
              <input
                id="reversal-reason-input"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Duplicate entry or bounced transfer"
                className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white not-italic placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
              />
              <p className="pt-0.5 text-[12px] text-gray-500 dark:text-zinc-400">
                The original entry stays in your payment history.
              </p>
            </div>
          </div>

          {/* Tinted Footer Shelf */}
          <div className="shrink-0 px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4 bg-gray-50/60 dark:bg-[#121215] border-t border-gray-100 dark:border-[#27272a] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-11 sm:h-9 w-full sm:w-auto px-4 rounded-xl text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer outline-none focus:outline-none"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="h-11 sm:h-9 w-full sm:w-auto px-4 rounded-xl text-[13px] font-medium bg-rose-600 hover:bg-rose-700 text-white border border-transparent inline-flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer outline-none focus:outline-none"
            >
              {isSubmitting ? 'Reversing...' : 'Reverse Payment'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

interface PaymentDetailsDrawerProps {
  payment: PaymentWithContext | null;
  isOpen: boolean;
  isClosing: boolean;
  hasActiveModal: boolean;
  reversedIds: Set<string>;
  reversalByOriginalId: Map<string, PaymentWithContext>;
  paymentById: Map<string, PaymentWithContext>;
  paymentsReturnUrl: string;
  onBeforeNavigate: () => void;
  onClose: () => void;
  onSelectPayment: (paymentId: string) => void;
  onRequestReverse: (payment: PaymentWithContext) => void;
}

function PaymentDetailsDrawer({
  payment: rawPayment,
  isOpen,
  isClosing,
  hasActiveModal,
  reversedIds,
  reversalByOriginalId,
  paymentById,
  paymentsReturnUrl,
  onBeforeNavigate,
  onClose,
  onSelectPayment,
  onRequestReverse,
}: PaymentDetailsDrawerProps) {
  const [isMounted, setIsMounted] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  // Cache payment reference so drawer content never disappears during the 200ms slide-out
  const cachedPaymentRef = useRef<PaymentWithContext | null>(rawPayment);
  if (rawPayment) {
    cachedPaymentRef.current = rawPayment;
  }
  const payment = rawPayment || cachedPaymentRef.current;

  useModalScrollLock(isOpen);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen || isClosing) {
      setDragOffsetY(0);
      dragStartY.current = null;
    }
  }, [isOpen, isClosing]);

  useEffect(() => {
    if (!isOpen || hasActiveModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, hasActiveModal, onClose]);

  if (!isMounted || !isOpen || !payment) return null;

  const state = getPaymentState(payment, reversedIds);
  const isReversal = state === 'reversal';
  const isReversed = state === 'reversed';
  const isReversible = state === 'received';

  const offsettingReversal = isReversed ? reversalByOriginalId.get(payment.id) : undefined;
  const originalPayment = isReversal && payment.reverses_id ? paymentById.get(payment.reverses_id) : undefined;
  const invoiceHref = `/invoices/${payment.invoice_id}?from=${encodeURIComponent(paymentsReturnUrl)}`;

  return createPortal(
    <div
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-40 flex items-end sm:items-stretch sm:justify-end touch-none overscroll-none"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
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

      {/* Mobile Content-Hugging Bottom Sheet / Desktop Right Slide-Over Drawer */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-details-drawer-title"
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className={cn(
          'relative z-10 w-full h-auto max-h-[88dvh] rounded-t-2xl border-t border-gray-200 dark:border-[#27272a] sm:h-screen sm:max-h-none sm:w-[540px] md:w-[580px] sm:rounded-r-none sm:rounded-l-2xl sm:border-t-0 sm:border-l bg-white dark:bg-[#18181b] shadow-none flex flex-col overflow-hidden touch-auto text-left font-sans',
          isClosing
            ? 'animate-out slide-out-to-bottom sm:slide-out-to-right duration-200 fill-mode-forwards'
            : 'animate-in slide-in-from-bottom sm:slide-in-from-right duration-200'
        )}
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

        {/* Full-bleed Top Header Strip */}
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
          className="border-b border-gray-100 dark:border-[#27272a] px-5 pt-2.5 pb-3.5 sm:px-6 sm:py-4 flex items-center justify-between shrink-0"
        >
          <h2
            id="payment-details-drawer-title"
            className="text-[14px] leading-[20px] font-semibold text-gray-900 dark:text-white"
          >
            Payment Details
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment details"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg bg-gray-100/80 hover:bg-gray-200/80 dark:bg-[#222226] dark:hover:bg-[#2a2a30] text-gray-600 dark:text-zinc-300 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto overflow-x-hidden min-h-0 overscroll-contain overscroll-x-none touch-pan-y sm:flex-1 px-5 py-5 pb-[max(1.5rem,calc(env(safe-area-inset-bottom)+0.75rem))] sm:px-6 sm:py-6 sm:pb-12 space-y-6">
          {/* Hero Section: Metric Amount + Status Badge on left; Reverse Payment on right */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-2">
              <div
                className={cn(
                  'text-[28px] leading-[34px] font-semibold tracking-tight tabular-nums flex items-baseline',
                  isReversal ? 'text-rose-600 dark:text-rose-400' : 'text-gray-900 dark:text-white'
                )}
              >
                {isReversal && <span>-</span>}
                <Money
                  amountMinor={Math.abs(payment.amount_minor)}
                  currency={payment.currency}
                  variant="inline"
                  className={cn(
                    'text-[28px] leading-[34px] font-semibold tracking-tight tabular-nums',
                    isReversal ? 'text-rose-600 dark:text-rose-400' : 'text-gray-900 dark:text-white'
                  )}
                />
              </div>
              <div>
                <StatusBadge status={state} />
              </div>
            </div>

            {isReversible && (
              <button
                type="button"
                onClick={() => onRequestReverse(payment)}
                className="h-9 px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center gap-2 shrink-0 bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] text-gray-700 dark:text-zinc-200 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:hover:border-rose-500/30 dark:hover:bg-rose-500/10 dark:hover:text-rose-400 transition-colors outline-none focus:outline-none cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                <span>Reverse Payment</span>
              </button>
            )}
          </div>

          {/* Details Key-Value List */}
          <dl className="divide-y divide-gray-100 dark:divide-[#27272a] border-y border-gray-100 dark:border-[#27272a]">
            <div className="py-3.5 flex items-center justify-between gap-4">
              <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                Client
              </dt>
              <dd className="text-[13px] font-medium text-gray-900 dark:text-white text-right truncate">
                {payment.client_id ? (
                  <Link
                    href={`/clients?id=${payment.client_id}`}
                    prefetch={false}
                    onClick={onBeforeNavigate}
                    className="font-medium text-gray-700 dark:text-zinc-300 hover:text-gray-950 dark:hover:text-white transition-colors no-underline cursor-pointer"
                  >
                    {payment.client_name || 'Unknown Client'}
                  </Link>
                ) : (
                  <span>{payment.client_name || 'Unknown Client'}</span>
                )}
              </dd>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                Invoice
              </dt>
              <dd className="text-[13px] flex items-center justify-end gap-2.5 text-right">
                {payment.invoice_id && (
                  <Link
                    href={invoiceHref}
                    prefetch={false}
                    onClick={onBeforeNavigate}
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-2 font-medium hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                  >
                    View
                  </Link>
                )}
                <span className="font-medium text-gray-900 dark:text-white tabular-nums">
                  {payment.invoice_number || '—'}
                </span>
              </dd>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                Payment Date
              </dt>
              <dd className="text-[13px] font-medium text-gray-900 dark:text-white tabular-nums text-right">
                {formatDateDisplay(payment.occurred_at || payment.created_at) || '—'}
              </dd>
            </div>

            <div className="py-3.5 flex items-center justify-between gap-4">
              <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                Payment Method
              </dt>
              <dd className="text-[13px] font-medium text-gray-900 dark:text-white text-right">
                {formatMethodLabel(payment.method)}
              </dd>
            </div>

            {isReversed && offsettingReversal && (
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                  Reversed On
                </dt>
                <dd className="text-[13px] flex items-center justify-end gap-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectPayment(offsettingReversal.id)}
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-2 font-medium hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    View
                  </button>
                  <span className="font-medium text-gray-900 dark:text-white tabular-nums">
                    {formatDateDisplay(offsettingReversal.occurred_at || offsettingReversal.created_at) || '—'}
                  </span>
                </dd>
              </div>
            )}

            {isReversal && originalPayment && (
              <div className="py-3.5 flex items-center justify-between gap-4">
                <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                  Original Payment
                </dt>
                <dd className="text-[13px] flex items-center justify-end gap-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => onSelectPayment(originalPayment.id)}
                    className="text-blue-600 dark:text-blue-400 underline underline-offset-2 font-medium hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    View
                  </button>
                  <span className="font-medium text-gray-900 dark:text-white tabular-nums">
                    {formatDateDisplay(originalPayment.occurred_at || originalPayment.created_at) || '—'}
                  </span>
                </dd>
              </div>
            )}

            <div className="py-3.5 flex items-start justify-between gap-4">
              <dt className="text-[13px] font-normal text-gray-500 dark:text-zinc-400 shrink-0">
                Reference / Note
              </dt>
              <dd className="text-[13px] font-medium text-gray-900 dark:text-white text-right break-words max-w-[65%]">
                {formatDisplayPaymentNote(payment.note)}
              </dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>,
    document.body
  );
}

function PaymentsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const { data: payments } = useAllPayments();
  const { data: profile } = useProfile();

  const hasPaymentsData = payments !== undefined && payments.length > 0;
  const checkEmpty = useCallback(() => PaymentRepo.isEmpty(), []);
  const { isLoading, isConfirmedEmpty } = useDataReady(hasPaymentsData, checkEmpty, 'payments');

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

  // URL-synced search & filter states
  const parseStatusParam = (val: string | null): PaymentStatusFilter =>
    val && VALID_STATUS_FILTERS.includes(val as PaymentStatusFilter)
      ? (val as PaymentStatusFilter)
      : 'all';

  const parseMethodParam = (val: string | null): PaymentMethodFilter =>
    val && VALID_METHOD_FILTERS.includes(val as PaymentMethodFilter)
      ? (val as PaymentMethodFilter)
      : 'all';

  const parseDateParam = (val: string | null): PaymentDateFilter =>
    val && VALID_DATE_FILTERS.includes(val as PaymentDateFilter)
      ? (val as PaymentDateFilter)
      : 'all';

  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState<PaymentStatusFilter>(() =>
    parseStatusParam(searchParams.get('status'))
  );
  const [methodFilter, setMethodFilter] = useState<PaymentMethodFilter>(() =>
    parseMethodParam(searchParams.get('method'))
  );
  const [dateFilter, setDateFilter] = useState<PaymentDateFilter>(() =>
    parseDateParam(searchParams.get('date'))
  );
  const [currencyFilter, setCurrencyFilter] = useState<string>(() => {
    const raw = searchParams.get('currency');
    return raw ? raw.toUpperCase() : 'all';
  });

  // Pagination state (hydrated from URL ?page=)
  const parsePageParam = (val: string | null): number => {
    const parsed = val ? parseInt(val, 10) : NaN;
    return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
  };
  const [currentPage, setCurrentPage] = useState<number>(() => parsePageParam(searchParams.get('page')));
  const [rowsPerPage, setRowsPerPage] = useState<number>(10);

  // Drawer, Record Payment & Reversal modal state (hydrated from URL ?paymentId=)
  const [selectedPaymentId, setSelectedPaymentId] = useState<string | null>(() => {
    const raw = searchParams.get('paymentId');
    return raw && raw.trim() ? raw.trim() : null;
  });
  const [isDrawerClosing, setIsDrawerClosing] = useState(false);
  const isDrawerClosingRef = useRef(false);
  const [reversalTarget, setReversalTarget] = useState<PaymentWithContext | null>(null);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const drawerCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastFocusedElRef = useRef<HTMLElement | null>(null);
  const didInitFilterResetRef = useRef(false);

  // Clean up close timer on unmount
  useEffect(() => {
    return () => {
      if (drawerCloseTimerRef.current) {
        clearTimeout(drawerCloseTimerRef.current);
      }
    };
  }, []);

  // Reversal & lookup maps derived once in memory
  const { reversedPaymentIds, reversalByOriginalId, paymentById } = useMemo(() => {
    const reversedSet = new Set<string>();
    const revByOrig = new Map<string, PaymentWithContext>();
    const byId = new Map<string, PaymentWithContext>();
    if (payments) {
      for (const p of payments) {
        byId.set(p.id, p);
        if (p.reverses_id) {
          reversedSet.add(p.reverses_id);
          revByOrig.set(p.reverses_id, p);
        }
      }
    }
    return {
      reversedPaymentIds: reversedSet,
      reversalByOriginalId: revByOrig,
      paymentById: byId,
    };
  }, [payments]);

  // Distinct currencies present in real payment records (progressive disclosure)
  const distinctCurrencies = useMemo(() => {
    const defaultCurr = (profile?.default_currency || 'USD').toUpperCase();
    const set = new Set<string>();
    if (payments) {
      for (const p of payments) {
        if (p.currency) {
          set.add(p.currency.toUpperCase());
        }
      }
    }
    return Array.from(set).sort((a, b) => {
      if (a === defaultCurr) return -1;
      if (b === defaultCurr) return 1;
      return a.localeCompare(b);
    });
  }, [payments, profile?.default_currency]);

  const showCurrencyFilter = distinctCurrencies.length > 1;
  const effectiveCurrencyFilter =
    showCurrencyFilter && currencyFilter !== 'all' && distinctCurrencies.includes(currencyFilter)
      ? currencyFilter
      : 'all';

  // Sync URL query params cleanly without infinite loops or premature hydration stripping
  const searchParamsStr = searchParams.toString();
  const lastWrittenQueryRef = useRef<string | null>(searchParamsStr);

  useEffect(() => {
    if (lastWrittenQueryRef.current === searchParamsStr) {
      return;
    }
    lastWrittenQueryRef.current = searchParamsStr;
    setSearchQuery(searchParams.get('q') || '');
    setStatusFilter(parseStatusParam(searchParams.get('status')));
    setMethodFilter(parseMethodParam(searchParams.get('method')));
    setDateFilter(parseDateParam(searchParams.get('date')));
    const curr = searchParams.get('currency');
    setCurrencyFilter(curr ? curr.toUpperCase() : 'all');
    setCurrentPage(parsePageParam(searchParams.get('page')));
    if (!isDrawerClosingRef.current) {
      const pid = searchParams.get('paymentId');
      setSelectedPaymentId(pid && pid.trim() ? pid.trim() : null);
    }
  }, [searchParamsStr, searchParams]);

  const currentPaymentsQueryNoDrawer = useMemo(() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (methodFilter !== 'all') params.set('method', methodFilter);
    if (dateFilter !== 'all') params.set('date', dateFilter);
    if (showCurrencyFilter && effectiveCurrencyFilter !== 'all') {
      params.set('currency', effectiveCurrencyFilter);
    }
    if (currentPage > 1) params.set('page', String(currentPage));
    return params.toString();
  }, [
    searchQuery,
    statusFilter,
    methodFilter,
    dateFilter,
    showCurrencyFilter,
    effectiveCurrencyFilter,
    currentPage,
  ]);

  const currentPaymentsUrl = currentPaymentsQueryNoDrawer
    ? `/payments?${currentPaymentsQueryNoDrawer}`
    : '/payments';

  const currentPaymentsListKey = useMemo(
    () => buildListScrollKey('/payments', currentPaymentsQueryNoDrawer),
    [currentPaymentsQueryNoDrawer]
  );

  const pendingScrollRef = useRef<number | null>(null);
  const didCapturePendingRef = useRef(false);
  if (!didCapturePendingRef.current && typeof window !== 'undefined') {
    didCapturePendingRef.current = true;
    pendingScrollRef.current = peekListScroll(currentPaymentsListKey);
  }

  useEffect(() => {
    // Wait until local SQLite payments hydrate so deep-linked currency/page/paymentId params aren't stripped on frame 1
    if (payments === undefined) return;

    const params = new URLSearchParams(currentPaymentsQueryNoDrawer);
    if (selectedPaymentId && !isDrawerClosingRef.current) {
      params.set('paymentId', selectedPaymentId);
    }

    const nextQuery = params.toString();
    if (typeof window !== 'undefined') {
      const actualQuery = window.location.search.startsWith('?')
        ? window.location.search.slice(1)
        : window.location.search;
      if (nextQuery !== actualQuery) {
        lastWrittenQueryRef.current = nextQuery;
        window.history.replaceState(null, '', nextQuery ? `/payments?${nextQuery}` : '/payments');
      }
    }
  }, [payments, currentPaymentsQueryNoDrawer, selectedPaymentId]);

  // Gracefully close unknown/deleted deep-linked paymentId once payments hydrate
  useEffect(() => {
    if (payments === undefined || !selectedPaymentId || isDrawerClosingRef.current) return;
    if (!paymentById.has(selectedPaymentId)) {
      setSelectedPaymentId(null);
    }
  }, [payments, selectedPaymentId, paymentById]);

  // Reset pagination whenever filters or rowsPerPage change (skip initial mount to preserve ?page=)
  useEffect(() => {
    if (!didInitFilterResetRef.current) {
      didInitFilterResetRef.current = true;
      return;
    }
    setCurrentPage(1);
  }, [searchQuery, statusFilter, methodFilter, dateFilter, effectiveCurrencyFilter, rowsPerPage]);

  // Filtered payments (preserving PaymentRepo.listAll() default newest-first order)
  const filteredPayments = useMemo(() => {
    if (!payments) return [];
    const q = searchQuery.trim().toLowerCase();

    return payments.filter((p) => {
      const state = getPaymentState(p, reversedPaymentIds);

      if (statusFilter !== 'all' && state !== statusFilter) return false;
      if (methodFilter !== 'all' && normalizeMethodKey(p.method) !== methodFilter) return false;
      if (dateFilter !== 'all' && !matchesDateFilter(p.occurred_at || p.created_at, dateFilter)) return false;
      if (effectiveCurrencyFilter !== 'all' && (p.currency || '').toUpperCase() !== effectiveCurrencyFilter) {
        return false;
      }

      if (q) {
        const hayInvoice = (p.invoice_number || '').toLowerCase();
        const hayClient = (p.client_name || '').toLowerCase();
        const hayEmail = (p.client_email || '').toLowerCase();
        const hayCompany = (p.client_company || '').toLowerCase();
        const hayNote = (p.note || '').toLowerCase();
        if (
          !hayInvoice.includes(q) &&
          !hayClient.includes(q) &&
          !hayEmail.includes(q) &&
          !hayCompany.includes(q) &&
          !hayNote.includes(q)
        ) {
          return false;
        }
      }

      return true;
    });
  }, [
    payments,
    reversedPaymentIds,
    searchQuery,
    statusFilter,
    methodFilter,
    dateFilter,
    effectiveCurrencyFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredPayments.length / rowsPerPage));
  const safePage = Math.min(currentPage, totalPages);

  const paginatedPayments = useMemo(() => {
    const start = (safePage - 1) * rowsPerPage;
    return filteredPayments.slice(start, start + rowsPerPage);
  }, [filteredPayments, safePage, rowsPerPage]);

  // Restore saved `#clario-main-scroll` scrollTop once list rows render
  useEffect(() => {
    if (isLoading || paginatedPayments.length === 0) return;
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
      clearListScroll(currentPaymentsListKey);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [isLoading, paginatedPayments.length, currentPaymentsListKey]);

  const handleSaveListScroll = useCallback(() => {
    captureMainScroll(currentPaymentsListKey);
  }, [currentPaymentsListKey]);

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    statusFilter !== 'all' ||
    methodFilter !== 'all' ||
    dateFilter !== 'all' ||
    effectiveCurrencyFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setMethodFilter('all');
    setDateFilter('all');
    setCurrencyFilter('all');
    setCurrentPage(1);
  };

  const handleOpenDrawer = (paymentId: string) => {
    if (drawerCloseTimerRef.current) {
      clearTimeout(drawerCloseTimerRef.current);
      drawerCloseTimerRef.current = null;
    }
    if (!selectedPaymentId && typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      lastFocusedElRef.current = document.activeElement;
    }
    isDrawerClosingRef.current = false;
    setIsDrawerClosing(false);
    setSelectedPaymentId(paymentId);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(currentPaymentsQueryNoDrawer);
      params.set('paymentId', paymentId);
      const nextQuery = params.toString();
      lastWrittenQueryRef.current = nextQuery;
      window.history.replaceState(null, '', `/payments?${nextQuery}`);
    }
  };

  const handleCloseDrawer = useCallback(() => {
    if (isDrawerClosingRef.current) return;
    isDrawerClosingRef.current = true;
    setIsDrawerClosing(true);
    if (typeof window !== 'undefined') {
      const nextQuery = currentPaymentsQueryNoDrawer;
      lastWrittenQueryRef.current = nextQuery;
      window.history.replaceState(null, '', nextQuery ? `/payments?${nextQuery}` : '/payments');
    }
    drawerCloseTimerRef.current = setTimeout(() => {
      setSelectedPaymentId(null);
      setIsDrawerClosing(false);
      isDrawerClosingRef.current = false;
      drawerCloseTimerRef.current = null;
      if (lastFocusedElRef.current) {
        lastFocusedElRef.current.focus();
        lastFocusedElRef.current = null;
      }
    }, 200);
  }, [currentPaymentsQueryNoDrawer]);

  const handleRecordPaymentClick = () => {
    setShowRecordModal(true);
  };

  const selectedPayment = selectedPaymentId ? paymentById.get(selectedPaymentId) || null : null;

  const paymentsReturnUrl = useMemo(() => {
    if (!selectedPaymentId) return currentPaymentsUrl;
    const params = new URLSearchParams(currentPaymentsQueryNoDrawer);
    params.set('paymentId', selectedPaymentId);
    return `/payments?${params.toString()}`;
  }, [selectedPaymentId, currentPaymentsQueryNoDrawer, currentPaymentsUrl]);

  const selectedStatusLabel = STATUS_OPTIONS.find((o) => o.id === statusFilter)?.label || 'All';
  const selectedMethodLabel = METHOD_OPTIONS.find((o) => o.id === methodFilter)?.label || 'All';
  const selectedDateLabel = DATE_OPTIONS.find((o) => o.id === dateFilter)?.label || 'All';
  const selectedCurrencyLabel = effectiveCurrencyFilter === 'all' ? 'All' : effectiveCurrencyFilter;

  return (
    <div className="space-y-6 font-sans text-left pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-gray-900 dark:text-white">
            Payments
          </h1>
          <p className="text-[14px] leading-[20px] font-normal text-gray-500 dark:text-zinc-400 mt-1">
            Track every payment received across your invoices.
          </p>
        </div>

        <div>
          <button
            type="button"
            onClick={handleRecordPaymentClick}
            className="inline-flex items-center justify-center gap-2 h-10 sm:h-9 px-4 sm:px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-[13px] leading-none font-medium transition-colors tap-target cursor-pointer w-auto shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2} />
            <span>Record Payment</span>
          </button>
        </div>
      </div>

      {/* Main Content States */}
      {isLoading ? (
        showSkeleton ? (
          <PaymentsSkeleton />
        ) : (
          <div className="min-h-[400px] opacity-0" aria-busy="true" />
        )
      ) : isConfirmedEmpty === true && (!payments || payments.length === 0) && !hasActiveFilters ? (
        /* Open-Canvas Empty State */
        <div className="py-12 sm:py-16 px-4 text-center flex flex-col items-center">
          <div className="w-[104px] h-[104px] sm:w-[116px] sm:h-[116px] flex items-center justify-center shrink-0">
            <FinishPaymentIllustration
              fadeSurface="canvas"
              className="w-full h-auto max-h-full"
            />
          </div>
          <h3 className="mt-4 text-[18px] leading-[26px] font-semibold tracking-[-0.02em] text-gray-900 dark:text-white">
            No payments yet
          </h3>
          <p className="mt-1.5 text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 max-w-[360px]">
            Payments and reversals recorded against your invoices will appear here.
          </p>
          <Link
            href="/invoices"
            prefetch={false}
            className="mt-5 inline-flex items-center justify-center gap-2 min-h-[44px] sm:min-h-0 sm:h-9 px-4 sm:px-3.5 rounded-xl bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 text-[13px] leading-none font-medium shadow-none transition-colors no-underline"
          >
            <span>View Invoices</span>
          </Link>
        </div>
      ) : (
        <>
          {/* Search & Filter Shelf */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            {/* Search Input */}
            <div className="relative w-full lg:max-w-[420px]">
              <Search
                className="h-4 w-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={2}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by invoice #, client name..."
                aria-label="Search payments by invoice number, client name, email, or note"
                className="w-full h-10 sm:h-9 py-2 pl-10 pr-9 rounded-xl bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] shadow-[0_0_2px_0_rgba(10,13,18,0.05)] dark:shadow-none text-[13px] leading-[18px] text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-zinc-500 outline-none focus:outline-none focus:border-gray-300 dark:focus:border-zinc-600 transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Status Filter */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 sm:h-9 rounded-xl text-[13px] leading-none',
                    SECONDARY_SURFACE_CLASS
                  )}
                >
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
                  {STATUS_OPTIONS.map((opt) => {
                    const isActive = statusFilter === opt.id;
                    return (
                      <DropdownMenuItem
                        key={opt.id}
                        onClick={() => setStatusFilter(opt.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] leading-[18px] cursor-pointer transition-colors',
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

              {/* Method Filter */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 sm:h-9 rounded-xl text-[13px] leading-none',
                    SECONDARY_SURFACE_CLASS
                  )}
                >
                  <span className="text-[13px] leading-none font-medium text-gray-500 dark:text-zinc-400">
                    Method:{' '}
                    <span className="font-medium text-gray-900 dark:text-white">
                      {selectedMethodLabel}
                    </span>
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-gray-500 dark:text-zinc-400" strokeWidth={2} />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={6}
                  collisionPadding={16}
                  className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 min-w-[170px] max-h-[260px] overflow-y-auto overscroll-contain z-30 shadow-none"
                >
                  {METHOD_OPTIONS.map((opt) => {
                    const isActive = methodFilter === opt.id;
                    return (
                      <DropdownMenuItem
                        key={opt.id}
                        onClick={() => setMethodFilter(opt.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] leading-[18px] cursor-pointer transition-colors',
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

              {/* Date Filter */}
              <DropdownMenu>
                <DropdownMenuTrigger
                  className={cn(
                    'inline-flex items-center gap-1.5 px-3 py-2 sm:h-9 rounded-xl text-[13px] leading-none',
                    SECONDARY_SURFACE_CLASS
                  )}
                >
                  <span className="text-[13px] leading-none font-medium text-gray-500 dark:text-zinc-400">
                    Date:{' '}
                    <span className="font-medium text-gray-900 dark:text-white">
                      {selectedDateLabel}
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
                  {DATE_OPTIONS.map((opt) => {
                    const isActive = dateFilter === opt.id;
                    return (
                      <DropdownMenuItem
                        key={opt.id}
                        onClick={() => setDateFilter(opt.id)}
                        className={cn(
                          'flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] leading-[18px] cursor-pointer transition-colors',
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

              {/* Currency Filter — Progressive Disclosure (>1 currency only) */}
              {showCurrencyFilter && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    className={cn(
                      'inline-flex items-center gap-1.5 px-3 py-2 sm:h-9 rounded-xl text-[13px] leading-none',
                      SECONDARY_SURFACE_CLASS
                    )}
                  >
                    <span className="text-[13px] leading-none font-medium text-gray-500 dark:text-zinc-400">
                      Currency:{' '}
                      <span className="font-medium text-gray-900 dark:text-white">
                        {selectedCurrencyLabel}
                      </span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-gray-500 dark:text-zinc-400" strokeWidth={2} />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    sideOffset={6}
                    collisionPadding={16}
                    className="rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 min-w-[140px] max-h-[260px] overflow-y-auto overscroll-contain z-30 shadow-none"
                  >
                    {['all', ...distinctCurrencies].map((curr) => {
                      const isActive = effectiveCurrencyFilter === curr;
                      const label = curr === 'all' ? 'All' : curr;
                      return (
                        <DropdownMenuItem
                          key={curr}
                          onClick={() => setCurrencyFilter(curr)}
                          className={cn(
                            'flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[13px] leading-[18px] cursor-pointer transition-colors',
                            isActive
                              ? 'font-medium text-gray-900 dark:text-white bg-gray-50 dark:bg-[#222226]'
                              : 'font-normal text-gray-600 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white hover:bg-gray-50 dark:hover:bg-[#222226]'
                          )}
                        >
                          <span>{label}</span>
                          {isActive && (
                            <Check className="h-[15px] w-[15px] text-gray-900 dark:text-white shrink-0" strokeWidth={2} />
                          )}
                        </DropdownMenuItem>
                      );
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {filteredPayments.length > 0 ? (
            <>
              {/* Desktop Table (hidden md:block) */}
              <div className="hidden md:block rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden">
                <table className="w-full table-auto text-left border-collapse">
                  <thead className="bg-gray-50/80 dark:bg-[#121215] border-b border-gray-200 dark:border-[#27272a]">
                    <tr>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Invoice #
                        </span>
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Client
                        </span>
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Date
                        </span>
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Method
                        </span>
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Amount
                        </span>
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Status
                        </span>
                      </th>
                      <th className="py-3 px-4 text-center w-16 whitespace-nowrap">
                        <span className="text-[12px] leading-[16px] font-medium text-gray-400 dark:text-zinc-500">
                          Action
                        </span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-[#27272a] bg-white dark:bg-[#18181b]">
                    {paginatedPayments.map((p) => {
                      const state = getPaymentState(p, reversedPaymentIds);
                      const isReversal = state === 'reversal';
                      const isReversible = state === 'received';
                      const subtext = p.client_email || p.client_company || '';
                      const invoiceHref = `/invoices/${p.invoice_id}?from=${encodeURIComponent(currentPaymentsUrl)}`;

                      return (
                        <tr
                          key={p.id}
                          tabIndex={0}
                          onClick={() => handleOpenDrawer(p.id)}
                          onKeyDown={(e) => {
                            if (e.target !== e.currentTarget) return;
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleOpenDrawer(p.id);
                            }
                          }}
                          className="hover:bg-gray-50/80 dark:hover:bg-[#1c1c21] transition-colors cursor-pointer focus-visible:outline-none focus-visible:bg-gray-50 dark:focus-visible:bg-[#1c1c21]"
                        >
                          {/* 1. Invoice # */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white tabular-nums">
                              {p.invoice_number || '—'}
                            </span>
                          </td>

                          {/* 2. Client */}
                          <td className="max-w-[220px] lg:max-w-[260px] py-3.5 px-4">
                            <div
                              className="text-[13px] leading-[18px] font-medium text-gray-900 dark:text-white truncate"
                              title={p.client_name || 'Unknown Client'}
                            >
                              {p.client_name || 'Unknown Client'}
                            </div>
                            {subtext && (
                              <div
                                className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 truncate mt-0.5"
                                title={subtext}
                              >
                                {subtext}
                              </div>
                            )}
                          </td>

                          {/* 3. Date */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="text-[13px] leading-[18px] font-normal text-gray-600 dark:text-zinc-300 tabular-nums">
                              {formatDateDisplay(p.occurred_at || p.created_at) || '—'}
                            </span>
                          </td>

                          {/* 4. Method */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-gray-100/80 dark:bg-[#222226] text-[12px] font-medium text-gray-700 dark:text-zinc-300 whitespace-nowrap">
                              {formatMethodLabel(p.method)}
                            </span>
                          </td>

                          {/* 5. Amount (left-aligned, tabular) */}
                          <td className="py-3.5 px-4 whitespace-nowrap text-left">
                            <span
                              className={cn(
                                'inline-flex items-baseline justify-start tabular-nums text-[14px] leading-[20px] font-semibold',
                                isReversal
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : 'text-gray-900 dark:text-white'
                              )}
                            >
                              {isReversal && <span>-</span>}
                              <Money
                                amountMinor={Math.abs(p.amount_minor)}
                                currency={p.currency}
                                variant="inline"
                                className={cn(
                                  'text-[14px] leading-[20px] font-semibold tabular-nums',
                                  isReversal
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-gray-900 dark:text-white'
                                )}
                              />
                            </span>
                          </td>

                          {/* 6. Status */}
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusBadge status={state} />
                          </td>

                          {/* 7. Action (ghost 3-dot trigger) */}
                          <td
                            className="py-3.5 px-4 whitespace-nowrap text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                className="inline-flex items-center justify-center h-8 w-8 rounded-lg mx-auto bg-transparent border-0 shadow-none text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#222226] transition-colors outline-none focus:outline-none focus-visible:outline-none cursor-pointer"
                                aria-label={`Actions for payment on ${p.invoice_number}`}
                              >
                                <MoreVertical className="h-4 w-4 shrink-0" strokeWidth={2} />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                sideOffset={6}
                                collisionPadding={16}
                                className="min-w-[180px] rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none z-30"
                              >
                                <DropdownMenuItem
                                  onClick={() => handleOpenDrawer(p.id)}
                                  className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3 rounded-lg text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-[#222226] cursor-pointer"
                                >
                                  <Eye className="h-[15px] w-[15px] shrink-0" strokeWidth={2} />
                                  <span>View details</span>
                                </DropdownMenuItem>

                                {p.invoice_id && (
                                  <DropdownMenuItem asChild>
                                    <Link
                                      href={invoiceHref}
                                      prefetch={false}
                                      onClick={handleSaveListScroll}
                                      className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3 rounded-lg text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-[#222226] no-underline cursor-pointer"
                                    >
                                      <ExternalLink className="h-[15px] w-[15px] shrink-0" strokeWidth={2} />
                                      <span>View invoice</span>
                                    </Link>
                                  </DropdownMenuItem>
                                )}

                                {isReversible && (
                                  <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                      onClick={() => setReversalTarget(p)}
                                      className="flex items-center gap-2.5 whitespace-nowrap py-2.5 sm:py-2 px-3 rounded-lg text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-[#222226] cursor-pointer"
                                    >
                                      <RotateCcw className="h-[15px] w-[15px] shrink-0" strokeWidth={2} />
                                      <span>Reverse payment</span>
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards (md:hidden) */}
              <div className="md:hidden space-y-3">
                {paginatedPayments.map((p) => {
                  const state = getPaymentState(p, reversedPaymentIds);
                  const isReversal = state === 'reversal';
                  const isReversible = state === 'received';
                  const invoiceHref = `/invoices/${p.invoice_id}?from=${encodeURIComponent('/payments')}`;

                  return (
                    <div
                      key={p.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleOpenDrawer(p.id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleOpenDrawer(p.id);
                        }
                      }}
                      className="rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-4 text-left transition-colors active:bg-gray-50 dark:active:bg-[#1c1c21] cursor-pointer"
                    >
                      {/* Top Row */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          <span className="block text-[14px] leading-[20px] font-medium text-gray-900 dark:text-white tabular-nums truncate">
                            {p.invoice_number || '—'}
                          </span>
                          <p className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 truncate mt-0.5">
                            {p.client_name || 'Unknown Client'}
                          </p>
                        </div>

                        <div
                          className="flex items-center gap-1.5 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <StatusBadge status={state} />
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              className="inline-flex items-center justify-center h-10 w-10 -mr-1.5 rounded-lg bg-transparent border-0 shadow-none text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white hover:bg-gray-100 dark:hover:bg-[#222226] transition-colors outline-none focus:outline-none tap-target cursor-pointer"
                              aria-label={`Actions for payment on ${p.invoice_number}`}
                            >
                              <MoreVertical className="h-4 w-4 shrink-0" strokeWidth={2} />
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              sideOffset={6}
                              collisionPadding={16}
                              className="min-w-[180px] rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none z-30"
                            >
                              <DropdownMenuItem
                                onClick={() => handleOpenDrawer(p.id)}
                                className="flex items-center gap-2.5 whitespace-nowrap py-2.5 px-3 rounded-lg text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-[#222226] cursor-pointer"
                              >
                                <Eye className="h-[15px] w-[15px] shrink-0" strokeWidth={2} />
                                <span>View details</span>
                              </DropdownMenuItem>

                              {p.invoice_id && (
                                <DropdownMenuItem asChild>
                                  <Link
                                    href={invoiceHref}
                                    prefetch={false}
                                    onClick={handleSaveListScroll}
                                    className="flex items-center gap-2.5 whitespace-nowrap py-2.5 px-3 rounded-lg text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-[#222226] no-underline cursor-pointer"
                                  >
                                    <ExternalLink className="h-[15px] w-[15px] shrink-0" strokeWidth={2} />
                                    <span>View invoice</span>
                                  </Link>
                                </DropdownMenuItem>
                              )}

                              {isReversible && (
                                <>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    onClick={() => setReversalTarget(p)}
                                    className="flex items-center gap-2.5 whitespace-nowrap py-2.5 px-3 rounded-lg text-[13px] leading-none font-medium text-gray-800 dark:text-zinc-200 hover:bg-gray-100 dark:hover:bg-[#222226] cursor-pointer"
                                  >
                                    <RotateCcw className="h-[15px] w-[15px] shrink-0" strokeWidth={2} />
                                    <span>Reverse payment</span>
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </div>

                      {/* Bottom Row */}
                      <div className="flex items-center justify-between gap-3 border-t border-gray-100 dark:border-[#27272a] pt-3 mt-3">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-[12px] leading-[16px] font-normal text-gray-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                            {formatDateDisplay(p.occurred_at || p.created_at) || '—'}
                          </span>
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-gray-100/80 dark:bg-[#222226] text-[12px] font-medium text-gray-700 dark:text-zinc-300 whitespace-nowrap">
                            {formatMethodLabel(p.method)}
                          </span>
                        </div>

                        <div
                          className={cn(
                            'text-right shrink-0 inline-flex items-baseline tabular-nums text-[15px] leading-[20px] font-semibold',
                            isReversal
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-gray-900 dark:text-white'
                          )}
                        >
                          {isReversal && <span>-</span>}
                          <Money
                            amountMinor={Math.abs(p.amount_minor)}
                            currency={p.currency}
                            variant="inline"
                            className={cn(
                              'text-[15px] leading-[20px] font-semibold tabular-nums',
                              isReversal
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-gray-900 dark:text-white'
                            )}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Pagination Footer */}
              <div className="hidden sm:flex -mx-4 sm:-mx-6 lg:-mx-8 border-t border-gray-200 dark:border-[#27272a] pt-4 mt-6 px-4 sm:px-6 lg:px-8 items-center justify-between gap-4">
                {/* Left: Rows per page */}
                <div className="flex items-center gap-2 text-[13px] text-gray-700 dark:text-zinc-300">
                  <span>Show</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger className="h-8 px-2.5 rounded-lg text-[13px] font-medium text-gray-900 dark:text-white inline-flex items-center gap-1.5 border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors outline-none focus:outline-none cursor-pointer">
                      <span>{rowsPerPage}</span>
                      <ChevronDown className="h-3.5 w-3.5 text-gray-500 dark:text-zinc-400" strokeWidth={2} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="start"
                      sideOffset={6}
                      collisionPadding={16}
                      className="min-w-[80px] p-1 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] shadow-none z-30"
                    >
                      {[10, 25, 50].map((num) => (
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
                          {rowsPerPage === num && (
                            <Check className="h-3.5 w-3.5 text-gray-900 dark:text-white shrink-0" strokeWidth={2} />
                          )}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                  <span>rows per page</span>
                </div>

                {/* Center: Page numbers */}
                <div className="flex items-center gap-1">
                  {getPaginationPages(safePage, totalPages).map((pageNum, idx) => {
                    if (pageNum === 'ellipsis') {
                      return (
                        <span
                          key={`ellipsis-${idx}`}
                          className="min-w-[32px] h-8 px-2 flex items-center justify-center text-[13px] text-gray-700 dark:text-zinc-300 select-none"
                        >
                          ...
                        </span>
                      );
                    }
                    const isActive = pageNum === safePage;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={cn(
                          'min-w-[32px] h-8 px-2 rounded-lg text-[13px] font-medium tabular-nums transition-colors cursor-pointer',
                          isActive
                            ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white border border-transparent shadow-none'
                            : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#1c1c21]'
                        )}
                        aria-current={isActive ? 'page' : undefined}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>

                {/* Right: Previous & Next */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={safePage <= 1}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer outline-none focus:outline-none"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={safePage >= totalPages}
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[13px] font-medium border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer outline-none focus:outline-none"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2} />
                  </button>
                </div>
              </div>

              {/* Mobile Pagination Footer (only when filtered rows exceed rowsPerPage) */}
              {filteredPayments.length > rowsPerPage && (
                <div className="sm:hidden border-t border-gray-200 dark:border-[#27272a] pt-4 mt-4 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    disabled={safePage <= 1}
                    className={cn(
                      'inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-[13px] font-medium disabled:opacity-40 disabled:pointer-events-none tap-target',
                      SECONDARY_SURFACE_CLASS
                    )}
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                    <span>Previous</span>
                  </button>

                  <span className="text-[12px] font-medium text-gray-500 dark:text-zinc-400 tabular-nums">
                    Page {safePage} of {totalPages}
                  </span>

                  <button
                    type="button"
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    disabled={safePage >= totalPages}
                    className={cn(
                      'inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl text-[13px] font-medium disabled:opacity-40 disabled:pointer-events-none tap-target',
                      SECONDARY_SURFACE_CLASS
                    )}
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" strokeWidth={2} />
                  </button>
                </div>
              )}
            </>
          ) : (
            /* Filtered Empty State */
            <div className="rounded-2xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-12 text-center space-y-4">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-50 dark:bg-[#121215] border border-gray-200 dark:border-[#27272a] text-gray-500 dark:text-zinc-400">
                <CreditCard className="h-6 w-6" strokeWidth={2} />
              </div>
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
                  No matching payments found
                </h3>
                <p className="text-sm text-gray-500 dark:text-zinc-400 max-w-sm mx-auto">
                  Try adjusting or clearing your search and filter criteria.
                </p>
              </div>
              <div>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className={cn(
                    'inline-flex items-center justify-center h-10 px-4 rounded-xl text-[13px] font-medium',
                    SECONDARY_SURFACE_CLASS
                  )}
                >
                  Clear filters
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Portaled Payment Details Drawer */}
      <PaymentDetailsDrawer
        payment={selectedPayment}
        isOpen={Boolean(selectedPaymentId)}
        isClosing={isDrawerClosing}
        hasActiveModal={Boolean(reversalTarget || showRecordModal)}
        reversedIds={reversedPaymentIds}
        reversalByOriginalId={reversalByOriginalId}
        paymentById={paymentById}
        paymentsReturnUrl={paymentsReturnUrl}
        onBeforeNavigate={handleSaveListScroll}
        onClose={handleCloseDrawer}
        onSelectPayment={handleOpenDrawer}
        onRequestReverse={(p) => setReversalTarget(p)}
      />

      {/* Portaled Global 2-Step Record Payment Modal */}
      {showRecordModal && (
        <RecordPaymentModal onClose={() => setShowRecordModal(false)} />
      )}

      {/* Portaled Append-Only Reverse Payment Modal */}
      {reversalTarget && (
        <ReversePaymentModal
          payment={reversalTarget}
          onClose={() => setReversalTarget(null)}
          onReversed={() => {
            setReversalTarget(null);
            if (selectedPaymentId) {
              handleCloseDrawer();
            }
          }}
        />
      )}
    </div>
  );
}

export default function PaymentsPage() {
  return (
    <Suspense fallback={null}>
      <PaymentsContent />
    </Suspense>
  );
}
