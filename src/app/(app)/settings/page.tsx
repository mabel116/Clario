'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../../../lib/auth/provider';
import { useProfile } from '../../../lib/data/hooks';
import { ProfileRepo } from '../../../lib/data/profile';
import { useEntityReady } from '../../../lib/data/readiness';
import { useSyncStatus } from '../../../lib/sync/hooks';
import { formatAbsoluteSyncTime } from '../../../lib/sync/format';
import { useToast } from '../../../components/Toast';
import { CURRENCIES } from '../../../lib/money';
import { cn } from '../../../lib/utils';
import {
  Check,
  ChevronDown,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';

const SUPPORTED_CURRENCIES = Object.values(CURRENCIES).map((c) => ({
  code: c.code,
  name: c.name,
  symbol: c.symbol,
  label: `${c.code} - ${c.name} (${c.symbol})`,
}));

const SECONDARY_BUTTON_CLASS =
  'bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 transition-colors cursor-pointer outline-none focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/20 disabled:opacity-50 disabled:pointer-events-none';

const FIELD_INPUT_CLASS =
  'w-full rounded-lg bg-[#F9FAFB] dark:bg-[#1c1c21] border border-gray-200 dark:border-[#2e2e35] text-base sm:text-[14px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:focus:border-blue-500 dark:focus:ring-blue-500/20 transition-colors';

export default function SettingsPage() {
  return <SettingsForm />;
}

function BusinessProfileSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading profile settings" className="animate-pulse">
      <div className="p-5 sm:p-6 space-y-5">
        <div className="space-y-1.5">
          <div className="h-3.5 w-28 rounded bg-gray-100 dark:bg-[#1c1c21]" />
          <div className="h-11 sm:h-10 w-full rounded-lg bg-gray-100 dark:bg-[#1c1c21]" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3.5 w-32 rounded bg-gray-100 dark:bg-[#1c1c21]" />
          <div className="h-24 w-full rounded-lg bg-gray-100 dark:bg-[#1c1c21]" />
        </div>
        <div className="space-y-1.5">
          <div className="h-3.5 w-28 rounded bg-gray-100 dark:bg-[#1c1c21]" />
          <div className="h-11 sm:h-10 w-full rounded-lg bg-gray-100 dark:bg-[#1c1c21]" />
          <div className="h-3 w-64 max-w-full rounded bg-gray-100 dark:bg-[#1c1c21] mt-1" />
        </div>
      </div>
      <div className="bg-gray-50/80 dark:bg-[#121215] border-t border-gray-100 dark:border-[#27272a] px-5 sm:px-6 py-3.5 rounded-b-2xl flex items-center justify-end">
        <div className="h-11 sm:h-9 w-32 rounded-xl bg-gray-200/80 dark:bg-[#222226]" />
      </div>
    </div>
  );
}

function SignOutWarningModal({
  pendingUploads,
  isSigningOut,
  onCancel,
  onConfirm,
}: {
  pendingUploads: number;
  isSigningOut: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [isMounted, setIsMounted] = useState(false);
  const dragStartY = useRef<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSigningOut) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSigningOut, onCancel]);

  if (!isMounted) return null;

  return createPortal(
    <div
      onClick={() => {
        if (!isSigningOut) onCancel();
      }}
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
        }
      }}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 touch-none overscroll-none"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="signout-warning-title"
        onClick={(e) => e.stopPropagation()}
        style={
          dragOffsetY > 0
            ? { transform: `translateY(${dragOffsetY}px)`, transition: 'none' }
            : undefined
        }
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-white dark:bg-[#18181b] border-t sm:border border-gray-200 dark:border-[#27272a] shadow-none overflow-hidden touch-auto text-left font-sans"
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
            if (dragOffsetY > 70 && !isSigningOut) {
              onCancel();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="sm:hidden pt-2.5 pb-1 cursor-grab active:cursor-grabbing shrink-0"
        >
          <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-zinc-700 mx-auto" />
        </div>

        {/* Header */}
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
            if (dragOffsetY > 70 && !isSigningOut) {
              onCancel();
            }
            setDragOffsetY(0);
            dragStartY.current = null;
          }}
          className="px-5 sm:px-6 py-4 border-b border-gray-100 dark:border-[#27272a] flex items-center justify-between gap-4 shrink-0"
        >
          <h3
            id="signout-warning-title"
            className="text-[17px] leading-[22px] font-semibold text-gray-900 dark:text-white"
          >
            Unsynced changes on this device
          </h3>
          <button
            type="button"
            onClick={() => {
              if (!isSigningOut) onCancel();
            }}
            disabled={isSigningOut}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 sm:h-8 sm:w-8 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-[#222226] dark:hover:bg-[#2c2c32] text-gray-700 dark:text-zinc-200 inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50"
          >
            <X className="h-4 w-4" strokeWidth={2} />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 sm:px-6 py-5 space-y-3">
          <p className="text-[14px] leading-[22px] text-gray-600 dark:text-zinc-300 text-pretty">
            You have{' '}
            <span className="font-semibold text-gray-900 dark:text-white tabular-nums">
              {pendingUploads} unsynced {pendingUploads === 1 ? 'change' : 'changes'}
            </span>{' '}
            saved on this device that have not finished syncing yet.
          </p>
          <p className="rounded-xl bg-amber-50/70 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 px-4 py-3 text-[13px] leading-[20px] text-amber-800 dark:text-amber-300">
            Signing out clears this device&apos;s local data for security. Any changes that have not synced will be permanently lost.
          </p>
          <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400">
            Reconnect to the internet and wait for sync to finish if you want to keep these changes.
          </p>
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:py-4 border-t border-gray-100 dark:border-[#27272a] bg-gray-50/80 dark:bg-[#121215] flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={isSigningOut}
            className={cn(
              'min-h-[44px] sm:h-10 px-4 rounded-xl text-[13px] font-medium inline-flex items-center justify-center',
              SECONDARY_BUTTON_CLASS
            )}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSigningOut}
            className="min-h-[44px] sm:h-10 px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 dark:text-rose-400 dark:border-rose-500/20 text-[13px] font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
          >
            {isSigningOut && <RefreshCw className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />}
            <span>{isSigningOut ? 'Signing out...' : 'Sign Out Anyway'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function SettingsForm() {
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const { connected, pendingUploads, lastSyncedAt } = useSyncStatus();
  const { showToast } = useToast();
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const refreshNow = () => setNowMs(Date.now());
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        refreshNow();
      }
    };

    refreshNow();
    const interval = window.setInterval(refreshNow, 60000);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', refreshNow);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', refreshNow);
    };
  }, [lastSyncedAt]);

  // ADR 036 entity readiness gate: holds loading skeleton until profile exists on disk or genuine 404 confirmed
  const { isLoading: isEntityLoading } = useEntityReady(
    Boolean(profile),
    () => ProfileRepo.exists(user?.id),
    user?.id
  );

  // 75ms Skeleton Deferral (ADR 036 Zero-CLS)
  const isProfileLoading = isEntityLoading && !profile;
  const [showSkeleton, setShowSkeleton] = useState(false);
  useEffect(() => {
    if (!isProfileLoading) {
      setShowSkeleton(false);
      return;
    }
    const timer = setTimeout(() => {
      setShowSkeleton(true);
    }, 75);
    return () => clearTimeout(timer);
  }, [isProfileLoading]);

  // Form State
  const [businessName, setBusinessName] = useState('');
  const [businessAddress, setBusinessAddress] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('USD');

  const [isSaving, setIsSaving] = useState(false);

  // Currency Picker Popover State
  const [isCurrencyOpen, setIsCurrencyOpen] = useState(false);
  const [currencySearch, setCurrencySearch] = useState('');
  const currencyRef = useRef<HTMLDivElement>(null);
  const currencySearchInputRef = useRef<HTMLInputElement>(null);

  // Sign out warning modal state
  const [showSignOutWarning, setShowSignOutWarning] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  // Dirty tracking to preserve typed input against async background sync clobbering
  const isDirtyRef = useRef(false);

  // Sync inputs with reactive profile row only when not actively dirtied by user
  useEffect(() => {
    if (profile && !isDirtyRef.current) {
      setBusinessName(profile.business_name || '');
      setBusinessAddress(profile.business_address || '');
      setDefaultCurrency((profile.default_currency || 'USD').toUpperCase());
    }
  }, [profile]);

  // Close currency popover on outside click / Escape
  useEffect(() => {
    if (!isCurrencyOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (currencyRef.current && !currencyRef.current.contains(e.target as Node)) {
        setIsCurrencyOpen(false);
        setCurrencySearch('');
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCurrencyOpen(false);
        setCurrencySearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isCurrencyOpen]);

  // Focus search input when currency popover opens
  useEffect(() => {
    if (isCurrencyOpen) {
      const raf = window.requestAnimationFrame(() => {
        currencySearchInputRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [isCurrencyOpen]);

  const savedBusinessName = profile?.business_name || '';
  const savedBusinessAddress = profile?.business_address || '';
  const savedDefaultCurrency = (profile?.default_currency || 'USD').toUpperCase();

  const hasChanges =
    Boolean(profile) &&
    (businessName !== savedBusinessName ||
      businessAddress !== savedBusinessAddress ||
      defaultCurrency !== savedDefaultCurrency);

  const selectedCurrency = useMemo(
    () => SUPPORTED_CURRENCIES.find((c) => c.code === defaultCurrency) || null,
    [defaultCurrency]
  );

  const filteredCurrencies = useMemo(() => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return SUPPORTED_CURRENCIES;
    return SUPPORTED_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.symbol.toLowerCase().includes(q)
    );
  }, [currencySearch]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasChanges || isSaving) return;

    setIsSaving(true);
    try {
      await ProfileRepo.update({
        business_name: businessName,
        business_address: businessAddress,
        default_currency: defaultCurrency,
      });
      isDirtyRef.current = false;
      showToast('Settings saved locally', 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update profile settings.';
      showToast(msg, 'info');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOutClick = () => {
    if (pendingUploads > 0) {
      setShowSignOutWarning(true);
    } else {
      executeSignOut();
    }
  };

  const executeSignOut = async () => {
    try {
      setIsSigningOut(true);
      await signOut();
    } catch (err: unknown) {
      console.error('Sign out failed:', err);
      const msg = err instanceof Error ? err.message : 'Failed to sign out.';
      showToast(msg, 'info');
    } finally {
      setIsSigningOut(false);
      setShowSignOutWarning(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-6 pb-12 font-sans text-left">
      {/* Page Heading */}
      <div>
        <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-gray-900 dark:text-white">
          Settings
        </h1>
        <p className="text-[13px] leading-[20px] font-normal text-gray-500 dark:text-zinc-400 mt-1">
          Manage your business profile, sync status, and account.
        </p>
      </div>

      {/* Option A Split-Row Sections */}
      <div className="divide-y divide-gray-200 dark:divide-[#27272a]">
        {/* Section 1: Business Profile */}
        <section className="py-6 sm:py-8 first:pt-2 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 lg:gap-8 items-start">
          <div className="min-w-0">
            <h2 className="text-[15px] leading-[22px] font-semibold text-gray-900 dark:text-white">
              Business Profile
            </h2>
            <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-1">
              Shown on invoices and exported PDFs.
            </p>
          </div>

          <div className="min-w-0 bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-2xl shadow-none">
            {isProfileLoading ? (
              showSkeleton ? (
                <BusinessProfileSkeleton />
              ) : (
                <div className="min-h-[320px] opacity-0" aria-busy="true" />
              )
            ) : (
              <form onSubmit={handleSave}>
                <div className="p-5 sm:p-6 space-y-5">
                  {/* Business Name */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="businessName"
                      className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300"
                    >
                      Business name
                    </label>
                    <input
                      id="businessName"
                      type="text"
                      value={businessName}
                      onChange={(e) => {
                        isDirtyRef.current = true;
                        setBusinessName(e.target.value);
                      }}
                      placeholder="e.g. Acme Creative Agency or Jane Doe Studio"
                      className={cn(FIELD_INPUT_CLASS, 'min-h-[44px] sm:h-10 px-3.5')}
                    />
                  </div>

                  {/* Business Address */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="businessAddress"
                      className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300"
                    >
                      Business address
                    </label>
                    <textarea
                      id="businessAddress"
                      rows={3}
                      value={businessAddress}
                      onChange={(e) => {
                        isDirtyRef.current = true;
                        setBusinessAddress(e.target.value);
                      }}
                      placeholder="Enter the address displayed on your invoices..."
                      className={cn(FIELD_INPUT_CLASS, 'px-3.5 py-2.5 resize-none')}
                    />
                  </div>

                  {/* Default Currency (Custom Searchable Popover) */}
                  <div className="space-y-1.5" ref={currencyRef}>
                    <label
                      htmlFor="defaultCurrency"
                      className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300"
                    >
                      Default currency
                    </label>
                    <div className="relative">
                      <button
                        id="defaultCurrency"
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={isCurrencyOpen}
                        onClick={() => {
                          setIsCurrencyOpen((prev) => {
                            if (prev) setCurrencySearch('');
                            return !prev;
                          });
                        }}
                        className={cn(
                          'w-full min-h-[44px] sm:h-10 px-3.5 rounded-lg bg-[#F9FAFB] dark:bg-[#1c1c21] border text-base sm:text-[14px] font-medium text-gray-900 dark:text-white flex items-center justify-between gap-2 text-left transition-colors cursor-pointer outline-none',
                          isCurrencyOpen
                            ? 'border-gray-300 dark:border-zinc-600'
                            : 'border-gray-200 dark:border-[#2e2e35] focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/15 dark:focus-visible:border-blue-500 dark:focus-visible:ring-blue-500/20'
                        )}
                      >
                        <span className="truncate">
                          {selectedCurrency ? selectedCurrency.label : defaultCurrency}
                        </span>
                        <ChevronDown
                          className={cn(
                            'h-4 w-4 text-gray-400 dark:text-zinc-500 shrink-0 transition-transform',
                            isCurrencyOpen && 'rotate-180'
                          )}
                          strokeWidth={2}
                        />
                      </button>

                      {isCurrencyOpen && (
                        <div
                          data-popover="true"
                          className="relative sm:absolute z-30 left-0 right-0 mt-1.5 rounded-xl border border-gray-200 dark:border-[#27272a] bg-white dark:bg-[#18181b] overflow-hidden shadow-none"
                        >
                          <div className="p-2 border-b border-gray-100 dark:border-[#27272a]">
                            <div className="relative">
                              <Search
                                className="h-3.5 w-3.5 text-gray-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                strokeWidth={2}
                              />
                              <input
                                ref={currencySearchInputRef}
                                type="text"
                                value={currencySearch}
                                onChange={(e) => setCurrencySearch(e.target.value)}
                                placeholder="Search currency..."
                                aria-label="Search currency"
                                className="w-full min-h-[40px] sm:h-9 pl-8 pr-3 rounded-lg bg-[#F9FAFB] dark:bg-[#1c1c21] border border-gray-200 dark:border-[#2e2e35] text-base sm:text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:focus:border-blue-500 dark:focus:ring-blue-500/20"
                              />
                            </div>
                          </div>

                          <div
                            role="listbox"
                            aria-labelledby="defaultCurrency"
                            className="max-h-[260px] overflow-y-auto overscroll-contain p-1.5 space-y-0.5"
                          >
                            {filteredCurrencies.length === 0 ? (
                              <p className="px-3 py-3 text-[13px] text-gray-500 dark:text-zinc-400 text-center">
                                No matching currencies found.
                              </p>
                            ) : (
                              filteredCurrencies.map((curr) => {
                                const isSelected = curr.code === defaultCurrency;
                                return (
                                  <button
                                    key={curr.code}
                                    type="button"
                                    role="option"
                                    aria-selected={isSelected}
                                    onClick={() => {
                                      isDirtyRef.current = true;
                                      setDefaultCurrency(curr.code);
                                      setIsCurrencyOpen(false);
                                      setCurrencySearch('');
                                    }}
                                    className={cn(
                                      'w-full min-h-[44px] sm:min-h-[36px] px-3 py-2 rounded-lg text-left text-[13px] flex items-center justify-between gap-2 transition-colors cursor-pointer',
                                      isSelected
                                        ? 'bg-gray-100 dark:bg-[#222226] text-gray-900 dark:text-white font-medium'
                                        : 'text-gray-700 dark:text-zinc-300 font-normal hover:bg-gray-50 dark:hover:bg-[#222226]'
                                    )}
                                  >
                                    <span className="truncate">{curr.label}</span>
                                    {isSelected && (
                                      <Check
                                        className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0"
                                        strokeWidth={2}
                                      />
                                    )}
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <p className="text-[12px] leading-[18px] text-gray-500 dark:text-zinc-400">
                      Used as the default when creating new clients and invoices.
                    </p>
                  </div>
                </div>

                {/* Footer Shelf */}
                <div className="bg-gray-50/80 dark:bg-[#121215] border-t border-gray-100 dark:border-[#27272a] px-5 sm:px-6 py-3.5 rounded-b-2xl flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={isSaving || !hasChanges}
                    className="min-h-[44px] sm:h-9 px-4 rounded-xl text-[13px] font-medium bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none"
                  >
                    {isSaving && <RefreshCw className="h-3.5 w-3.5 animate-spin" strokeWidth={2} />}
                    <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        {/* Section 2: Data & Sync */}
        <section className="py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 lg:gap-8 items-start">
          <div className="min-w-0">
            <h2 className="text-[15px] leading-[22px] font-semibold text-gray-900 dark:text-white">
              Data &amp; Sync
            </h2>
            <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-1">
              Local-first storage and background sync status.
            </p>
          </div>

          <div className="min-w-0 bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-2xl overflow-hidden shadow-none">
            {/* Top Status Shelf */}
            <div className="bg-gray-50/80 dark:bg-[#121215] border-b border-gray-100 dark:border-[#27272a] px-5 sm:px-6 py-3 flex items-center justify-between gap-3">
              <span className="text-[12px] font-medium text-gray-500 dark:text-zinc-400">
                Status
              </span>
              {connected ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[12px] font-medium bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/20">
                  <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                  Offline
                </span>
              )}
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="min-w-0 space-y-1">
                  <p className="text-[12px] text-gray-500 dark:text-zinc-400">
                    Pending changes
                  </p>
                  {pendingUploads > 0 ? (
                    <p className="text-[14px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                      {pendingUploads} {pendingUploads === 1 ? 'change' : 'changes'} pending
                    </p>
                  ) : (
                    <p className="text-[14px] font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                      <Check className="h-4 w-4 shrink-0" strokeWidth={2} />
                      <span>All changes synced</span>
                    </p>
                  )}
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-[12px] text-gray-500 dark:text-zinc-400">
                    Last synced
                  </p>
                  <p className="text-[14px] font-medium text-gray-900 dark:text-white tabular-nums">
                    {formatAbsoluteSyncTime(lastSyncedAt, nowMs)}
                  </p>
                </div>
              </div>

              <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400 pt-3 border-t border-gray-100 dark:border-[#27272a]">
                Changes save to this device first and sync automatically when you&apos;re online.
              </p>
            </div>
          </div>
        </section>

        {/* Section 3: Account */}
        <section className="py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-4 lg:gap-8 items-start">
          <div className="min-w-0">
            <h2 className="text-[15px] leading-[22px] font-semibold text-gray-900 dark:text-white">
              Account
            </h2>
            <p className="text-[13px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-1">
              Your signed-in Clario account on this device.
            </p>
          </div>

          <div className="min-w-0 bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] rounded-2xl overflow-hidden shadow-none p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0 space-y-0.5">
              <p className="text-[12px] text-gray-500 dark:text-zinc-400">
                Signed in as
              </p>
              <p className="text-[14px] font-medium text-gray-900 dark:text-white truncate">
                {user?.email || 'Authenticated User'}
              </p>
            </div>

            <div className="shrink-0">
              <button
                type="button"
                onClick={handleSignOutClick}
                disabled={isSigningOut}
                className={cn(
                  'w-full sm:w-auto min-h-[44px] sm:h-9 px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center justify-center',
                  SECONDARY_BUTTON_CLASS
                )}
              >
                {isSigningOut ? 'Signing out...' : 'Sign Out'}
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Pending Uploads Sign-Out Warning Modal */}
      {showSignOutWarning && (
        <SignOutWarningModal
          pendingUploads={pendingUploads}
          isSigningOut={isSigningOut}
          onCancel={() => setShowSignOutWarning(false)}
          onConfirm={executeSignOut}
        />
      )}
    </div>
  );
}
