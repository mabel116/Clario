'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useInvoicesForClient, useInvoice, useClient, useInvoices } from '../lib/data/hooks';
import { PaymentRepo } from '../lib/data/payment';
import { formatMoney, parseMoneyInput, CURRENCIES } from '../lib/money';
import { DatePickerPopover } from './ui/DatePickerPopover';
import { Money } from './ui/money';
import { X, AlertTriangle, ChevronDown, Check, Search } from 'lucide-react';
import { useToast } from './Toast';
import { useModalScrollLock } from '../lib/modal-lock';
import { cn } from '../lib/utils';

export interface RecordPaymentModalProps {
  clientId?: string;
  invoiceId?: string;
  onClose: () => void;
  onSuccess?: () => void;
}

export interface PaymentPreviewResult {
  previousBalanceMinor: number;
  paymentMinor: number;
  newBalanceDueMinor: number;
  isOverpayment: boolean;
}

export interface SearchableInvoice {
  invoice_number?: string | null;
  client_name?: string | null;
}

/**
 * Pure search filter for global invoice pickers (Step 1 combobox and Step 2 switcher).
 * Matches case-insensitively on invoice_number and client_name.
 */
export function filterEligibleInvoices<T extends SearchableInvoice>(
  invoices: T[],
  query: string
): T[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return invoices;
  return invoices.filter((inv) => {
    const invNum = (inv.invoice_number || '').toLowerCase();
    const clientName = (inv.client_name || '').toLowerCase();
    return invNum.includes(q) || clientName.includes(q);
  });
}

/**
 * Pure helper to derive the active invoice ID synchronously during render.
 * Prevents Frame-1 mount pop-ins when opening without a pre-selected invoice ID.
 */
export function deriveEffectiveInvoiceId({
  invoiceId,
  selectedInvoiceId,
  activeInvoices
}: {
  invoiceId?: string;
  selectedInvoiceId: string;
  activeInvoices: Array<{ id: string }>;
}): string {
  if (invoiceId) return invoiceId;
  if (selectedInvoiceId && activeInvoices.some((inv) => inv.id === selectedInvoiceId)) {
    return selectedInvoiceId;
  }
  return activeInvoices.length > 0 ? activeInvoices[0].id : '';
}

/**
 * Pure helper for global 2-step mode invoice selection.
 * Never auto-selects the first invoice; retains explicit selection only while still eligible.
 */
export function resolveGlobalSelectedInvoiceId({
  currentId,
  eligibleInvoiceIds
}: {
  currentId: string;
  eligibleInvoiceIds: string[];
}): string {
  if (!currentId) return '';
  return eligibleInvoiceIds.includes(currentId) ? currentId : '';
}

/**
 * Pure integer minor-unit helper for the live balance preview card.
 * Never clamps newBalanceDueMinor to zero so overpayments accurately reflect negative balances.
 */
export function computePaymentPreview({
  previousBalanceMinor,
  paymentAmountMinor
}: {
  previousBalanceMinor: number;
  paymentAmountMinor: number;
}): PaymentPreviewResult {
  const safePrev = Number.isFinite(previousBalanceMinor) ? Math.trunc(previousBalanceMinor) : 0;
  const safePayment =
    Number.isFinite(paymentAmountMinor) && paymentAmountMinor > 0
      ? Math.trunc(paymentAmountMinor)
      : 0;
  const newBalanceDueMinor = safePrev - safePayment;
  return {
    previousBalanceMinor: safePrev,
    paymentMinor: safePayment,
    newBalanceDueMinor,
    isOverpayment: safePayment > 0 && newBalanceDueMinor < 0
  };
}

/**
 * Formats a major-unit balance due string using canonical currency metadata.
 * Prevents floating-point precision drift and trailing zeroes loss.
 */
export function formatFullBalance(balanceDueMinor: number, currency: string): string {
  const exponent = CURRENCIES[currency]?.exponent ?? 2;
  const divisor = Math.pow(10, exponent);
  const balanceMajor = Math.max(0, balanceDueMinor) / divisor;
  return balanceMajor.toFixed(exponent);
}

/**
 * Resolves the deterministic readiness and view state of the RecordPaymentModal.
 * Enforces ADR 036 readiness precedence: loading -> not found -> empty -> form.
 */
export function resolvePaymentModalState({
  isLoading,
  invoiceId,
  hasSingleInvoice,
  activeInvoicesCount
}: {
  isLoading: boolean;
  invoiceId?: string;
  hasSingleInvoice: boolean;
  activeInvoicesCount: number;
}): 'loading' | 'invoice_not_found' | 'no_active_invoices' | 'ready' {
  if (isLoading) return 'loading';
  if (invoiceId && !hasSingleInvoice) return 'invoice_not_found';
  if (!invoiceId && activeInvoicesCount === 0) return 'no_active_invoices';
  return 'ready';
}

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'card', label: 'Card' },
  { value: 'mobile_money', label: 'Mobile Money' },
  { value: 'other', label: 'Other' }
];

export function RecordPaymentModal({ clientId, invoiceId, onClose, onSuccess }: RecordPaymentModalProps) {
  const { showToast } = useToast();
  const [isMounted, setIsMounted] = useState(false);

  const isGlobalMode = !clientId && !invoiceId;

  // Lock background scroll when modal is open
  useModalScrollLock(true);

  // Client info for contextual header (no-op when clientId is omitted in global mode)
  const { data: client } = useClient(clientId);

  // Drag-to-dismiss state on mobile
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  // Form states
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [amount, setAmount] = useState('');
  const [occurredAt, setOccurredAt] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const [method, setMethod] = useState<string>('cash');
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Overpayment Warning state
  const [overpaymentWarning, setOverpaymentWarning] = useState<{
    amountMinor: number;
    formattedDiff: string;
  } | null>(null);

  // Dropdown / combobox states & container refs
  const [isStep1ListOpen, setIsStep1ListOpen] = useState(false);
  const [step1HighlightIndex, setStep1HighlightIndex] = useState(-1);
  const [isInvoiceDropdownOpen, setIsInvoiceDropdownOpen] = useState(false);
  const [step2HighlightIndex, setStep2HighlightIndex] = useState(-1);
  const [isMethodDropdownOpen, setIsMethodDropdownOpen] = useState(false);
  const step1ContainerRef = useRef<HTMLDivElement>(null);
  const step1InputRef = useRef<HTMLInputElement>(null);
  const invoiceContainerRef = useRef<HTMLDivElement>(null);
  const step2SearchInputRef = useRef<HTMLInputElement>(null);
  const methodContainerRef = useRef<HTMLDivElement>(null);
  const initializedInvoiceIdRef = useRef<string | null>(null);

  // Global invoices (only subscribed in global mode)
  const { data: allInvoices, isLoading: isAllInvoicesLoading } = useInvoices(isGlobalMode);

  // Client invoices (only subscribed when opened with clientId and without specific invoiceId)
  const { data: clientInvoices, isLoading: isClientInvoicesLoading } = useInvoicesForClient(
    !invoiceId && clientId ? clientId : null
  );

  // Specific single invoice (only subscribed when opened with invoiceId)
  const { data: singleInvoice, isLoading: isSingleInvoiceLoading } = useInvoice(invoiceId || '');

  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Filter invoices to only active (sent, unpaid / partially paid)
  const activeInvoices = useMemo(() => {
    if (invoiceId && singleInvoice) {
      return singleInvoice.status === 'sent' ? [singleInvoice] : [];
    }
    const source = isGlobalMode ? allInvoices : clientInvoices;
    if (!source) return [];
    return source.filter((inv) => inv.status === 'sent' && inv.balanceDueMinor > 0);
  }, [invoiceId, singleInvoice, isGlobalMode, allInvoices, clientInvoices]);

  // Synchronously derived active invoice ID (Step 1 stays unselected in global mode)
  const effectiveInvoiceId = isGlobalMode
    ? resolveGlobalSelectedInvoiceId({
        currentId: selectedInvoiceId,
        eligibleInvoiceIds: activeInvoices.map((inv) => inv.id)
      })
    : deriveEffectiveInvoiceId({
        invoiceId,
        selectedInvoiceId,
        activeInvoices
      });

  const activeInvoice = useMemo(() => {
    if (!effectiveInvoiceId) return null;
    return activeInvoices.find((inv) => inv.id === effectiveInvoiceId) || null;
  }, [activeInvoices, effectiveInvoiceId]);

  // Filtered unpaid invoices for global picker (Step 1 combobox & Step 2 searchable switcher)
  const filteredGlobalInvoices = useMemo(() => {
    if (!isGlobalMode) return [];
    return filterEligibleInvoices(activeInvoices, invoiceSearch);
  }, [isGlobalMode, activeInvoices, invoiceSearch]);

  const effectiveStep1Index =
    step1HighlightIndex >= 0 && step1HighlightIndex < filteredGlobalInvoices.length
      ? step1HighlightIndex
      : -1;

  const effectiveStep2Index =
    step2HighlightIndex >= 0 && step2HighlightIndex < filteredGlobalInvoices.length
      ? step2HighlightIndex
      : -1;

  const closeStep2InvoiceDropdown = useCallback(() => {
    setIsInvoiceDropdownOpen(false);
    setInvoiceSearch('');
    setStep2HighlightIndex(-1);
  }, []);

  const handleSelectStep1Invoice = useCallback((invId: string) => {
    setSelectedInvoiceId(invId);
    setInvoiceSearch('');
    setIsStep1ListOpen(false);
    setStep1HighlightIndex(-1);
    setOverpaymentWarning(null);
  }, []);

  const handleSelectStep2Invoice = useCallback(
    (invId: string) => {
      if (invId !== effectiveInvoiceId) {
        setSelectedInvoiceId(invId);
        setOverpaymentWarning(null);
      }
      closeStep2InvoiceDropdown();
    },
    [effectiveInvoiceId, closeStep2InvoiceDropdown]
  );

  // Auto-focus Step 2 inner search input when global invoice popover opens
  useEffect(() => {
    if (isGlobalMode && isInvoiceDropdownOpen) {
      step2SearchInputRef.current?.focus();
    }
  }, [isGlobalMode, isInvoiceDropdownOpen]);

  // Outside click & focus handling for Step 1 combobox, Step 2 invoice switcher & method dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      if (isStep1ListOpen && step1ContainerRef.current && !step1ContainerRef.current.contains(target)) {
        setIsStep1ListOpen(false);
        setStep1HighlightIndex(-1);
      }
      if (isInvoiceDropdownOpen && invoiceContainerRef.current && !invoiceContainerRef.current.contains(target)) {
        closeStep2InvoiceDropdown();
      }
      if (isMethodDropdownOpen && methodContainerRef.current && !methodContainerRef.current.contains(target)) {
        setIsMethodDropdownOpen(false);
      }
    }

    function handleFocusIn(event: FocusEvent) {
      const target = event.target as Node;
      if (isStep1ListOpen && step1ContainerRef.current && !step1ContainerRef.current.contains(target)) {
        setIsStep1ListOpen(false);
        setStep1HighlightIndex(-1);
      }
      if (isInvoiceDropdownOpen && invoiceContainerRef.current && !invoiceContainerRef.current.contains(target)) {
        closeStep2InvoiceDropdown();
      }
      if (isMethodDropdownOpen && methodContainerRef.current && !methodContainerRef.current.contains(target)) {
        setIsMethodDropdownOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('focusin', handleFocusIn);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('focusin', handleFocusIn);
    };
  }, [isStep1ListOpen, isInvoiceDropdownOpen, isMethodDropdownOpen, closeStep2InvoiceDropdown]);

  // Escape key dismissal (closes nested lists/popovers/dialogs before dismissing modal)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (isSubmitting) return;
      event.preventDefault();
      if (overpaymentWarning) {
        setOverpaymentWarning(null);
      } else if (isStep1ListOpen) {
        setIsStep1ListOpen(false);
        setStep1HighlightIndex(-1);
      } else if (isInvoiceDropdownOpen) {
        closeStep2InvoiceDropdown();
      } else if (isMethodDropdownOpen) {
        setIsMethodDropdownOpen(false);
      } else {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [
    isSubmitting,
    overpaymentWarning,
    isStep1ListOpen,
    isInvoiceDropdownOpen,
    isMethodDropdownOpen,
    closeStep2InvoiceDropdown,
    onClose
  ]);

  const handleStep1InputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isStep1ListOpen) {
        setIsStep1ListOpen(true);
        const nextIdx = filteredGlobalInvoices.length > 0 ? 0 : -1;
        setStep1HighlightIndex(nextIdx);
        if (nextIdx >= 0) {
          requestAnimationFrame(() => {
            document
              .getElementById(`step1-invoice-opt-${filteredGlobalInvoices[nextIdx].id}`)
              ?.scrollIntoView({ block: 'nearest' });
          });
        }
        return;
      }
      if (filteredGlobalInvoices.length === 0) return;
      const nextIdx =
        effectiveStep1Index < 0
          ? 0
          : (effectiveStep1Index + 1) % filteredGlobalInvoices.length;
      setStep1HighlightIndex(nextIdx);
      document
        .getElementById(`step1-invoice-opt-${filteredGlobalInvoices[nextIdx].id}`)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isStep1ListOpen) {
        setIsStep1ListOpen(true);
        const nextIdx = filteredGlobalInvoices.length > 0 ? filteredGlobalInvoices.length - 1 : -1;
        setStep1HighlightIndex(nextIdx);
        if (nextIdx >= 0) {
          requestAnimationFrame(() => {
            document
              .getElementById(`step1-invoice-opt-${filteredGlobalInvoices[nextIdx].id}`)
              ?.scrollIntoView({ block: 'nearest' });
          });
        }
        return;
      }
      if (filteredGlobalInvoices.length === 0) return;
      const nextIdx =
        effectiveStep1Index <= 0
          ? filteredGlobalInvoices.length - 1
          : effectiveStep1Index - 1;
      setStep1HighlightIndex(nextIdx);
      document
        .getElementById(`step1-invoice-opt-${filteredGlobalInvoices[nextIdx].id}`)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isStep1ListOpen && filteredGlobalInvoices.length > 0) {
        const target =
          filteredGlobalInvoices[effectiveStep1Index >= 0 ? effectiveStep1Index : 0];
        if (target) {
          handleSelectStep1Invoice(target.id);
        }
      }
    }
  };

  const handleStep2SearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredGlobalInvoices.length === 0) return;
      const nextIdx =
        effectiveStep2Index < 0
          ? 0
          : (effectiveStep2Index + 1) % filteredGlobalInvoices.length;
      setStep2HighlightIndex(nextIdx);
      document
        .getElementById(`step2-invoice-opt-${filteredGlobalInvoices[nextIdx].id}`)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredGlobalInvoices.length === 0) return;
      const nextIdx =
        effectiveStep2Index <= 0
          ? filteredGlobalInvoices.length - 1
          : effectiveStep2Index - 1;
      setStep2HighlightIndex(nextIdx);
      document
        .getElementById(`step2-invoice-opt-${filteredGlobalInvoices[nextIdx].id}`)
        ?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      if (filteredGlobalInvoices.length > 0) {
        const target =
          filteredGlobalInvoices[effectiveStep2Index >= 0 ? effectiveStep2Index : 0];
        if (target) {
          handleSelectStep2Invoice(target.id);
        }
      }
    }
  };

  // Sync default amount once per activeInvoice.id (single-shot guard preserves backspace to "")
  useEffect(() => {
    if (!activeInvoice) {
      initializedInvoiceIdRef.current = null;
      return;
    }
    if (initializedInvoiceIdRef.current !== activeInvoice.id) {
      setAmount(formatFullBalance(activeInvoice.balanceDueMinor, activeInvoice.currency));
      initializedInvoiceIdRef.current = activeInvoice.id;
    }
  }, [activeInvoice]);

  const currency = activeInvoice?.currency || 'USD';
  const activeClientName = activeInvoice?.client_name || client?.name || 'Client';

  // Live minor-unit parsing for preview & submit button state
  const parsedAmount = useMemo(() => {
    if (!activeInvoice || !amount.trim()) {
      return { amountMinor: 0, isValidPositive: false };
    }
    try {
      const parsed = parseMoneyInput(amount, currency);
      return {
        amountMinor: parsed.amountMinor > 0 ? parsed.amountMinor : 0,
        isValidPositive: parsed.amountMinor > 0
      };
    } catch {
      return { amountMinor: 0, isValidPositive: false };
    }
  }, [activeInvoice, amount, currency]);

  const preview = useMemo(
    () =>
      computePaymentPreview({
        previousBalanceMinor: activeInvoice?.balanceDueMinor ?? 0,
        paymentAmountMinor: parsedAmount.amountMinor
      }),
    [activeInvoice?.balanceDueMinor, parsedAmount.amountMinor]
  );

  const handlePayFullBalance = () => {
    if (activeInvoice) {
      setAmount(formatFullBalance(activeInvoice.balanceDueMinor, currency));
    }
  };

  const executeRecordPayment = async (amountMinor: number) => {
    if (!activeInvoice) return;
    const resolvedClientId = activeInvoice.client_id || clientId;
    if (!resolvedClientId) {
      throw new Error('Unable to resolve client for the selected invoice.');
    }
    await PaymentRepo.record({
      client_id: resolvedClientId,
      invoice_id: activeInvoice.id,
      amount_minor: amountMinor,
      currency,
      method: method || 'cash',
      note: note ? note.trim() : null,
      occurred_at: occurredAt || undefined
    });
    if (onSuccess) {
      onSuccess();
    } else {
      showToast('Payment recorded successfully');
    }
    onClose();
  };

  const handleConfirmOverpayment = async () => {
    if (!overpaymentWarning || !activeInvoice) return;
    setIsSubmitting(true);
    try {
      await executeRecordPayment(overpaymentWarning.amountMinor);
      setOverpaymentWarning(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record payment.';
      showToast(msg, 'info');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInvoice) return;
    if (isSubmitting) return;

    let parsedMoney: { amountMinor: number; currency: string };
    try {
      parsedMoney = parseMoneyInput(amount, currency);
    } catch {
      showToast('Please enter a valid amount greater than zero.', 'info');
      return;
    }

    if (parsedMoney.amountMinor <= 0) {
      showToast('Please enter a valid amount greater than zero.', 'info');
      return;
    }

    try {
      setIsSubmitting(true);

      // Check for overpayment warning (permitted, never blocked)
      if (parsedMoney.amountMinor > activeInvoice.balanceDueMinor && !overpaymentWarning) {
        const diffMinor = parsedMoney.amountMinor - activeInvoice.balanceDueMinor;
        const formattedDiff = formatMoney({ amountMinor: diffMinor, currency });
        setOverpaymentWarning({
          amountMinor: parsedMoney.amountMinor,
          formattedDiff
        });
        setIsSubmitting(false);
        return;
      }

      await executeRecordPayment(parsedMoney.amountMinor);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to record payment.';
      showToast(msg, 'info');
      setIsSubmitting(false);
    }
  };

  const isLoading = invoiceId
    ? isSingleInvoiceLoading
    : isGlobalMode
      ? isAllInvoicesLoading
      : isClientInvoicesLoading;

  const modalState = resolvePaymentModalState({
    isLoading,
    invoiceId,
    hasSingleInvoice: Boolean(singleInvoice),
    activeInvoicesCount: activeInvoices.length
  });

  const modalTitle = isGlobalMode ? 'Record Payment' : 'Record Manual Payment';
  const subtitle = activeInvoice
    ? `For ${activeInvoice.invoice_number} • ${activeClientName}`
    : 'Select an invoice to continue';

  if (!isMounted) return null;

  return createPortal(
    <div
      onClick={onClose}
      onTouchMove={(e) => {
        // Prevent touch-scrolling the page behind the backdrop
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-[100] w-screen h-dvh bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={dragOffsetY > 0 ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' } : undefined}
        className="w-full sm:max-w-[460px] h-[85dvh] sm:h-auto sm:max-h-[85dvh] rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden touch-auto animate-in slide-in-from-bottom sm:zoom-in-95 duration-200"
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

        {/* Pinned Contextual Header */}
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
          className="shrink-0 px-5 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 border-b border-gray-100 dark:border-[#27272a]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-[17px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                {modalTitle}
              </h3>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400 mt-0.5 truncate">
                {subtitle}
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

        {/* Modal Content */}
        {modalState === 'loading' ? (
          <div className="p-5 sm:p-6 space-y-4 font-sans text-left animate-pulse" aria-busy="true" aria-label="Loading invoice details">
            <div className="space-y-1.5">
              <div className="h-3.5 w-24 rounded bg-gray-200 dark:bg-[#27272a]" />
              <div className="h-10 w-full rounded-xl bg-gray-100 dark:bg-[#121215]" />
            </div>

            <div className="rounded-xl border border-gray-100 dark:border-[#27272a] bg-gray-50 dark:bg-[#121215] p-3.5 space-y-2">
              <div className="h-5 bg-gray-200 dark:bg-[#27272a] rounded" />
              <div className="h-5 bg-gray-200 dark:bg-[#27272a] rounded" />
              <div className="h-6 bg-gray-200 dark:bg-[#27272a] rounded" />
            </div>

            <div className="space-y-4">
              <div className="h-10 rounded-xl bg-gray-100 dark:bg-[#121215]" />
              <div className="h-10 rounded-xl bg-gray-100 dark:bg-[#121215]" />
            </div>

            <div className="pt-3 flex justify-end gap-2.5 border-t border-gray-100 dark:border-[#27272a]">
              <div className="h-10 w-20 rounded-xl bg-gray-200 dark:bg-[#27272a]" />
              <div className="h-10 w-32 rounded-xl bg-gray-200 dark:bg-[#27272a]" />
            </div>
          </div>
        ) : modalState === 'invoice_not_found' ? (
          <div className="p-6 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-[15px] font-semibold text-gray-900 dark:text-white">Invoice Record Not Found</h4>
              <p className="text-[12px] text-gray-500 dark:text-zinc-400 max-w-sm mx-auto">
                The requested invoice could not be found in local storage. It may have been deleted or not synced yet.
              </p>
            </div>
            <div className="pt-2 flex justify-center border-t border-gray-100 dark:border-[#27272a]">
              <button
                type="button"
                onClick={onClose}
                className="h-11 sm:h-10 px-4 rounded-xl border border-gray-200 dark:border-[#27272a] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : modalState === 'no_active_invoices' ? (
          <div className="p-6 space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gray-100 dark:bg-[#222226] text-gray-400 dark:text-zinc-500">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <h4 className="text-[15px] font-semibold text-gray-900 dark:text-white">
                {isGlobalMode ? 'No Unpaid Invoices' : 'No Active Invoices'}
              </h4>
              <p className="text-[13px] text-gray-500 dark:text-zinc-400 max-w-sm mx-auto">
                {isGlobalMode
                  ? 'No unpaid invoices available to record a payment against.'
                  : 'This client has no active (non-draft, non-void) invoices to record payment against. Please create and send an invoice first.'}
              </p>
            </div>
            <div className="pt-2 flex justify-center border-t border-gray-100 dark:border-[#27272a]">
              <button
                type="button"
                onClick={onClose}
                className="h-11 sm:h-10 px-4 rounded-xl border border-gray-200 dark:border-[#27272a] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        ) : isGlobalMode && !activeInvoice ? (
          /* Step 1 — Collapsible Searchable Invoice Picker (Global Mode, No Invoice Selected Yet) */
          <div className="flex flex-col flex-1 min-h-0 font-sans text-left">
            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              <div ref={step1ContainerRef}>
                <div className="space-y-1.5">
                  <label htmlFor="globalInvoiceSearch" className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300">
                    Invoice *
                  </label>
                  <div className="relative">
                    <Search
                      className="h-4 w-4 text-gray-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={2}
                    />
                    <input
                      ref={step1InputRef}
                      id="globalInvoiceSearch"
                      type="text"
                      role="combobox"
                      aria-expanded={isStep1ListOpen}
                      aria-controls="global-invoice-listbox"
                      aria-autocomplete="list"
                      aria-activedescendant={
                        isStep1ListOpen && effectiveStep1Index >= 0
                          ? `step1-invoice-opt-${filteredGlobalInvoices[effectiveStep1Index].id}`
                          : undefined
                      }
                      value={invoiceSearch}
                      onFocus={() => setIsStep1ListOpen(true)}
                      onClick={() => setIsStep1ListOpen(true)}
                      onChange={(e) => {
                        setInvoiceSearch(e.target.value);
                        setIsStep1ListOpen(true);
                        setStep1HighlightIndex(0);
                      }}
                      onKeyDown={handleStep1InputKeyDown}
                      placeholder="Search by invoice number or client name..."
                      aria-label="Search unpaid invoices by invoice number or client name"
                      className="w-full h-10 pl-10 pr-9 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                    />
                    {invoiceSearch && (
                      <button
                        type="button"
                        onClick={() => {
                          setInvoiceSearch('');
                          setIsStep1ListOpen(true);
                          setStep1HighlightIndex(-1);
                          step1InputRef.current?.focus();
                        }}
                        aria-label="Clear invoice search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                    )}
                  </div>
                </div>

                {isStep1ListOpen && activeInvoices.length > 0 && (
                  <div
                    id="global-invoice-listbox"
                    role="listbox"
                    aria-label="Unpaid invoices"
                    className="max-h-[240px] overflow-y-auto overscroll-contain rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 mt-2 space-y-0.5 shadow-none"
                  >
                    {filteredGlobalInvoices.length > 0 ? (
                      filteredGlobalInvoices.map((inv, idx) => {
                        const isHighlighted = idx === effectiveStep1Index;
                        return (
                          <button
                            key={inv.id}
                            id={`step1-invoice-opt-${inv.id}`}
                            type="button"
                            role="option"
                            aria-selected={isHighlighted}
                            onMouseEnter={() => setStep1HighlightIndex(idx)}
                            onClick={() => handleSelectStep1Invoice(inv.id)}
                            className={cn(
                              'w-full px-3 py-2.5 rounded-lg text-left flex items-center justify-between gap-3 focus:outline-none transition-colors cursor-pointer',
                              isHighlighted
                                ? 'bg-gray-100 dark:bg-[#222226]'
                                : 'hover:bg-gray-50 dark:hover:bg-[#222226]'
                            )}
                          >
                            <span className="min-w-0 flex-1 text-[13px] truncate">
                              <span className="font-medium text-gray-900 dark:text-white tabular-nums">
                                {inv.invoice_number}
                              </span>
                              <span className="text-gray-400 dark:text-zinc-500 mx-1.5">•</span>
                              <span className="text-gray-600 dark:text-zinc-300">
                                {inv.client_name || 'Unknown Client'}
                              </span>
                            </span>
                            <span className="shrink-0 text-[12px] text-gray-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                              <Money
                                amountMinor={inv.balanceDueMinor}
                                currency={inv.currency}
                                variant="inline"
                                className="font-semibold text-gray-900 dark:text-white"
                              />{' '}
                              due
                            </span>
                          </button>
                        );
                      })
                    ) : (
                      <div className="px-3 py-6 text-center text-[13px] text-gray-500 dark:text-zinc-400">
                        No matching invoices found.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Pinned Safe-Area Footer (Equal 50/50 on mobile, h-11 sm:h-10, rounded-xl) */}
            <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="h-11 sm:h-10 w-full sm:w-auto px-4 rounded-xl bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-[13px] font-medium text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled
                className="h-11 sm:h-10 w-full sm:w-auto px-5 rounded-xl bg-blue-600 text-white text-[13px] font-medium transition-colors opacity-50 cursor-not-allowed inline-flex items-center justify-center outline-none focus:outline-none"
              >
                Record Payment
              </button>
            </div>
          </div>
        ) : activeInvoice ? (
          <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 font-sans text-left">
            {/* Scrollable Form Body - Strictly Single-Column Stack (space-y-4) */}
            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4">
              {/* 1. Invoice Selector (when not locked to a single invoiceId) */}
              {!invoiceId && (
                <div className="space-y-1.5" ref={invoiceContainerRef}>
                  <label htmlFor="invoiceSelect" className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300">
                    {isGlobalMode ? 'Invoice *' : 'Select Invoice *'}
                  </label>
                  <div className="relative">
                    <button
                      id="invoiceSelect"
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={isInvoiceDropdownOpen}
                      onClick={() => {
                        if (isInvoiceDropdownOpen) {
                          closeStep2InvoiceDropdown();
                        } else {
                          setInvoiceSearch('');
                          setStep2HighlightIndex(-1);
                          setIsInvoiceDropdownOpen(true);
                        }
                      }}
                      className={cn(
                        'w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border text-[13px] font-medium text-gray-900 dark:text-white flex items-center justify-between gap-2 overflow-hidden text-left transition-colors cursor-pointer focus:outline-none',
                        isGlobalMode
                          ? isInvoiceDropdownOpen
                            ? 'border-gray-200 dark:border-[#27272a]'
                            : 'border-gray-200/80 dark:border-[#27272a] focus-visible:border-blue-600 dark:focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-600/15 dark:focus-visible:ring-blue-500/20'
                          : isInvoiceDropdownOpen
                            ? 'border-gray-300 dark:border-zinc-700 focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20'
                            : 'border-gray-200/80 dark:border-[#27272a] focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20'
                      )}
                    >
                      {isGlobalMode ? (
                        <span className="truncate min-w-0 flex-1 text-left">
                          <span className="tabular-nums">{activeInvoice.invoice_number}</span>
                          <span className="text-gray-400 dark:text-zinc-500 mx-1.5">•</span>
                          <span className="font-normal text-gray-600 dark:text-zinc-300">{activeClientName}</span>
                          <span className="text-gray-400 dark:text-zinc-500 mx-1.5">•</span>
                          <Money
                            amountMinor={activeInvoice.balanceDueMinor}
                            currency={activeInvoice.currency}
                            variant="inline"
                            className="font-medium text-gray-900 dark:text-white"
                          />
                          <span className="font-normal text-gray-500 dark:text-zinc-400"> due</span>
                        </span>
                      ) : (
                        <span className="truncate min-w-0 flex-1 text-left">
                          {`${activeInvoice.invoice_number} (${formatMoney({ amountMinor: activeInvoice.total_minor, currency: activeInvoice.currency })})`}
                        </span>
                      )}
                      <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />
                    </button>

                    {isInvoiceDropdownOpen &&
                      (isGlobalMode ? (
                        <div
                          data-popover="true"
                          className="absolute top-full left-0 right-0 mt-1.5 z-20 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden shadow-none select-none animate-in fade-in duration-100"
                        >
                          {/* Pinned Search Header */}
                          <div className="p-2 border-b border-gray-100 dark:border-[#27272a]">
                            <div className="relative">
                              <Search
                                className="h-3.5 w-3.5 text-gray-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                strokeWidth={2}
                              />
                              <input
                                ref={step2SearchInputRef}
                                type="text"
                                role="combobox"
                                aria-expanded={true}
                                aria-controls="step2-invoice-listbox"
                                aria-autocomplete="list"
                                aria-activedescendant={
                                  effectiveStep2Index >= 0
                                    ? `step2-invoice-opt-${filteredGlobalInvoices[effectiveStep2Index].id}`
                                    : undefined
                                }
                                value={invoiceSearch}
                                onChange={(e) => {
                                  setInvoiceSearch(e.target.value);
                                  setStep2HighlightIndex(0);
                                }}
                                onKeyDown={handleStep2SearchKeyDown}
                                placeholder="Search by invoice number or client name..."
                                aria-label="Search unpaid invoices by invoice number or client name"
                                autoFocus
                                className="w-full h-9 pl-9 pr-8 rounded-lg bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[12px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                              />
                              {invoiceSearch && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setInvoiceSearch('');
                                    setStep2HighlightIndex(-1);
                                    step2SearchInputRef.current?.focus();
                                  }}
                                  aria-label="Clear invoice search"
                                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                                >
                                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Filtered Scroll List */}
                          <div
                            id="step2-invoice-listbox"
                            role="listbox"
                            aria-label="Unpaid invoices"
                            className="max-h-[220px] overflow-y-auto overscroll-contain p-1.5 space-y-0.5"
                          >
                            {filteredGlobalInvoices.length > 0 ? (
                              filteredGlobalInvoices.map((inv, idx) => {
                                const isSelected = inv.id === effectiveInvoiceId;
                                const isHighlighted = idx === effectiveStep2Index;
                                return (
                                  <button
                                    key={inv.id}
                                    id={`step2-invoice-opt-${inv.id}`}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onMouseEnter={() => setStep2HighlightIndex(idx)}
                                    onClick={() => handleSelectStep2Invoice(inv.id)}
                                    className={cn(
                                      'w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between gap-2 focus:outline-none transition-colors cursor-pointer',
                                      isHighlighted || (isSelected && effectiveStep2Index < 0)
                                        ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white font-medium'
                                        : isSelected
                                          ? 'text-gray-900 dark:text-white font-medium hover:bg-gray-50 dark:hover:bg-[#222226]'
                                          : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226]'
                                    )}
                                  >
                                    <span className="truncate min-w-0 flex-1">
                                      <span className="font-medium text-gray-900 dark:text-white tabular-nums">
                                        {inv.invoice_number}
                                      </span>
                                      <span className="text-gray-400 dark:text-zinc-500 mx-1.5">•</span>
                                      <span className="text-gray-600 dark:text-zinc-300 font-normal">
                                        {inv.client_name || 'Unknown Client'}
                                      </span>
                                    </span>
                                    <span className="shrink-0 flex items-center gap-1.5 text-[12px] text-gray-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                      <span>
                                        <Money
                                          amountMinor={inv.balanceDueMinor}
                                          currency={inv.currency}
                                          variant="inline"
                                          className="font-medium text-gray-900 dark:text-white"
                                        />{' '}
                                        due
                                      </span>
                                      {isSelected && (
                                        <Check className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                                      )}
                                    </span>
                                  </button>
                                );
                              })
                            ) : (
                              <div className="px-3 py-4 text-center text-[12px] text-gray-500 dark:text-zinc-400">
                                No matching invoices found.
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div
                          data-popover="true"
                          className="absolute top-full left-0 right-0 mt-1.5 z-20 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none select-none max-h-[220px] overflow-y-auto space-y-0.5 animate-in fade-in duration-100"
                        >
                          {activeInvoices.map((inv) => {
                            const isSelected = inv.id === effectiveInvoiceId;
                            return (
                              <button
                                key={inv.id}
                                type="button"
                                onClick={() => {
                                  if (inv.id !== effectiveInvoiceId) {
                                    setSelectedInvoiceId(inv.id);
                                    setOverpaymentWarning(null);
                                  }
                                  setIsInvoiceDropdownOpen(false);
                                }}
                                className={cn(
                                  'w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                  isSelected
                                    ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white font-medium'
                                    : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226]'
                                )}
                              >
                                <span className="truncate min-w-0 flex-1">
                                  {inv.invoice_number} ({formatMoney({ amountMinor: inv.total_minor, currency: inv.currency })})
                                </span>
                                {isSelected && (
                                  <Check className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* 2. Responsive Financial Summary Box (Client / Invoice-scoped callers only) */}
              {!isGlobalMode && (
                <>
                  {/* Desktop/Web (hidden sm:grid sm:grid-cols-3) */}
                  <div className="hidden sm:grid sm:grid-cols-3 sm:gap-3 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] p-3.5 text-center">
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                        Invoice Total
                      </div>
                      <div className="mt-1">
                        <Money
                          amountMinor={activeInvoice.total_minor}
                          currency={currency}
                          className="text-[15px] font-semibold text-gray-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                        Paid to Date
                      </div>
                      <div className="mt-1">
                        <Money
                          amountMinor={activeInvoice.amountPaidMinor}
                          currency={currency}
                          className="text-[15px] font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums"
                        />
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                        Balance Due
                      </div>
                      <div className="mt-1">
                        <Money
                          amountMinor={activeInvoice.balanceDueMinor}
                          currency={currency}
                          className="text-[15px] font-bold text-gray-900 dark:text-white tabular-nums"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mobile (< sm:) 3-Row Horizontal Stacked Receipt */}
                  <div className="sm:hidden rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] p-3.5 space-y-2 text-left">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-gray-500 dark:text-zinc-400">Invoice Total</span>
                      <Money amountMinor={activeInvoice.total_minor} className="font-semibold text-gray-900 dark:text-white tabular-nums" currency={currency} />
                    </div>
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="text-gray-500 dark:text-zinc-400">Paid to Date</span>
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        -<Money amountMinor={activeInvoice.amountPaidMinor} currency={currency} />
                      </span>
                    </div>
                    <div className="border-t border-gray-200/80 dark:border-[#27272a] pt-2 flex items-center justify-between text-[13px]">
                      <span className="font-semibold text-gray-900 dark:text-white">Balance Due</span>
                      <Money amountMinor={activeInvoice.balanceDueMinor} className="font-bold text-gray-900 dark:text-white tabular-nums" currency={currency} />
                    </div>
                  </div>
                </>
              )}

              {/* 3. Payment Amount Field (100% full width, currency locked to invoice) */}
              <div className="space-y-1.5">
                <label htmlFor="pmtAmount" className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300">
                  {isGlobalMode ? 'Amount Received *' : 'Payment Amount *'}
                </label>
                <div className="relative">
                  <input
                    id="pmtAmount"
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full h-10 pl-3.5 pr-24 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors tabular-nums"
                  />
                  <div className="absolute inset-y-0 right-0 flex items-center pr-2 gap-1.5">
                    <span className="text-[11px] font-semibold text-gray-500 dark:text-zinc-400 uppercase">{currency}</span>
                    <button
                      type="button"
                      onClick={handlePayFullBalance}
                      className="bg-blue-50 hover:bg-blue-100 text-blue-600 dark:bg-blue-500/10 dark:hover:bg-blue-500/20 dark:text-blue-400 border border-blue-200 dark:border-blue-500/20 px-2 py-0.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer"
                    >
                      Full
                    </button>
                  </div>
                </div>
              </div>

              {/* 4. Payment Date Field (100% full width, Inline Accordion Approach A in Modal) */}
              <div className="space-y-1.5">
                <label htmlFor="pmtDate" className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300">
                  Payment Date
                </label>
                <DatePickerPopover
                  id="pmtDate"
                  value={occurredAt}
                  onChange={(d) => setOccurredAt(d)}
                  inModal={true}
                />
              </div>

              {/* 5. Payment Method Field (Zero Scrollbar, strictly 5-value enum) */}
              <div className="space-y-1.5" ref={methodContainerRef}>
                <label htmlFor="pmtMethod" className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300">
                  Payment Method *
                </label>
                <div className="relative">
                  <button
                    id="pmtMethod"
                    type="button"
                    onClick={() => setIsMethodDropdownOpen((prev) => !prev)}
                    className={cn(
                      'w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border text-[13px] font-medium text-gray-900 dark:text-white flex items-center justify-between gap-2 overflow-hidden text-left transition-colors cursor-pointer',
                      'focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20',
                      isMethodDropdownOpen
                        ? 'border-gray-300 dark:border-zinc-700'
                        : 'border-gray-200/80 dark:border-[#27272a]'
                    )}
                  >
                    <span className="truncate min-w-0 flex-1 text-left">
                      {PAYMENT_METHODS.find((m) => m.value === method)?.label || 'Cash'}
                    </span>
                    <ChevronDown className="h-4 w-4 text-gray-400 shrink-0" />
                  </button>

                  {isMethodDropdownOpen && (
                    <div
                      data-popover="true"
                      className="absolute top-full left-0 right-0 mt-1.5 z-20 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-1.5 shadow-none select-none space-y-0.5 animate-in fade-in duration-100"
                    >
                      {PAYMENT_METHODS.map((m) => {
                        const isSelected = m.value === method;
                        return (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => {
                              setMethod(m.value);
                              setIsMethodDropdownOpen(false);
                            }}
                            className={cn(
                              'w-full px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer',
                              isSelected
                                ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white font-medium'
                                : 'text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226]'
                            )}
                          >
                            <span className="truncate min-w-0 flex-1">{m.label}</span>
                            {isSelected && (
                              <Check className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* 6. Reference / Note (Optional, 100% full width) */}
              <div className="space-y-1.5">
                <label htmlFor="pmtNote" className="block text-[12px] font-medium text-gray-700 dark:text-zinc-300">
                  Reference / Note (Optional)
                </label>
                <input
                  id="pmtNote"
                  type="text"
                  placeholder="e.g. Bank ref, transfer ID..."
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full h-10 px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-200/80 dark:border-[#27272a] text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 dark:focus:border-blue-500 focus:ring-2 focus:ring-blue-600/15 dark:focus:ring-blue-500/20 transition-colors"
                />
              </div>

              {/* 7. Live Balance Preview Card (Global Mode Step 2) */}
              {isGlobalMode && (
                <div
                  aria-live="polite"
                  className="rounded-xl bg-[#F9FAFB] dark:bg-[#121215] border border-gray-100 dark:border-[#27272a] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-500 dark:text-zinc-400">Previous Balance</span>
                    <Money
                      amountMinor={preview.previousBalanceMinor}
                      currency={currency}
                      variant="inline"
                      className="font-medium text-gray-900 dark:text-white tabular-nums"
                    />
                  </div>

                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-500 dark:text-zinc-400">This Payment</span>
                    <span
                      className={cn(
                        'inline-flex items-baseline font-medium tabular-nums',
                        preview.paymentMinor > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-gray-400 dark:text-zinc-500'
                      )}
                    >
                      <span>−</span>
                      <Money
                        amountMinor={preview.paymentMinor}
                        currency={currency}
                        variant="inline"
                        tone={preview.paymentMinor > 0 ? 'positive' : 'muted'}
                      />
                    </span>
                  </div>

                  <div className="border-t border-gray-200/80 dark:border-[#27272a] pt-2.5 flex items-center justify-between text-[14px]">
                    <span className="font-semibold text-gray-900 dark:text-white">New Balance Due</span>
                    <Money
                      amountMinor={preview.newBalanceDueMinor}
                      currency={currency}
                      variant="inline"
                      className={cn(
                        'font-bold tabular-nums',
                        preview.isOverpayment
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-gray-900 dark:text-white'
                      )}
                    />
                  </div>

                  {preview.isOverpayment && (
                    <p className="text-[12px] text-amber-600 dark:text-amber-400 pt-0.5">
                      Overpayment — balance will go negative
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Pinned Safe-Area Footer (Equal 50/50 on mobile, h-11 sm:h-10, rounded-xl) */}
            <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="h-11 sm:h-10 w-full sm:w-auto px-4 rounded-xl bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-[13px] font-medium text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !parsedAmount.isValidPositive}
                className="h-11 sm:h-10 w-full sm:w-auto px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center outline-none focus:outline-none"
              >
                {isSubmitting ? 'Recording...' : 'Record Payment'}
              </button>
            </div>
          </form>
        ) : null}
      </div>

      {/* Overpayment Warning Dialog */}
      {overpaymentWarning && (
        <div
          onClick={() => setOverpaymentWarning(null)}
          className="fixed inset-0 z-[110] w-screen h-dvh bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 touch-none"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-[420px] rounded-t-2xl sm:rounded-2xl border-t sm:border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-left font-sans"
          >
            <div className="px-5 pt-4 pb-3 sm:px-6 sm:pt-5 sm:pb-4 border-b border-gray-100 dark:border-[#27272a] flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-4 w-4" />
                </div>
                <div>
                  <h4 className="text-[15px] font-semibold text-gray-900 dark:text-white">
                    Confirm Overpayment
                  </h4>
                  <p className="text-[12px] text-gray-500 dark:text-zinc-400">
                    Payment exceeds remaining balance
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOverpaymentWarning(null)}
                aria-label="Close"
                className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] text-gray-800 dark:text-zinc-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              >
                <X className="h-4 w-4 text-gray-800 dark:text-zinc-200" strokeWidth={2.25} />
              </button>
            </div>

            <div className="p-5 sm:p-6 space-y-3">
              <p className="text-[13px] text-gray-600 dark:text-zinc-300 leading-relaxed">
                The entered amount exceeds the outstanding balance by{' '}
                <strong className="text-gray-900 dark:text-white font-semibold">
                  {overpaymentWarning.formattedDiff}
                </strong>
                . Recording this payment will result in a negative balance for this invoice.
              </p>
              <p className="text-[12px] text-gray-500 dark:text-zinc-400">
                Are you sure you want to proceed with recording this full amount?
              </p>
            </div>

            <div className="shrink-0 px-5 pt-3.5 pb-[calc(1.5rem+env(safe-area-inset-bottom,12px))] sm:px-6 sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#18181b] grid grid-cols-2 sm:flex sm:items-center sm:justify-end gap-3">
              <button
                type="button"
                onClick={() => setOverpaymentWarning(null)}
                className="h-11 sm:h-10 w-full sm:w-auto px-4 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] text-[13px] font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-50 dark:hover:bg-[#222226] transition-colors cursor-pointer inline-flex items-center justify-center"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmOverpayment}
                disabled={isSubmitting}
                className="h-11 sm:h-10 w-full sm:w-auto px-5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-medium transition-colors disabled:opacity-50 cursor-pointer inline-flex items-center justify-center"
              >
                {isSubmitting ? 'Recording...' : 'Proceed Anyway'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}

export default RecordPaymentModal;
