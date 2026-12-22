'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Loader2,
  Search,
} from 'lucide-react';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { ClarioLogo } from '../../components/ClarioLogo';
import {
  FinishClientIllustration,
  FinishDashboardIllustration,
  FinishInvoiceIllustration,
} from '../../components/OnboardingIllustrations';
import { useAuth } from '../../lib/auth/provider';
import { useProfile } from '../../lib/data/hooks';
import { ProfileRepo } from '../../lib/data/profile';
import { CURRENCIES } from '../../lib/money';
import { markOnboardingDone } from '../../lib/onboarding';
import { cn } from '../../lib/utils';

type Step = 1 | 2 | 3;

const STEPS: ReadonlyArray<{ number: Step; title: string }> = [
  { number: 1, title: 'Set Up Account' },
  { number: 2, title: 'Set Preferences' },
  { number: 3, title: 'Finish' },
];

const SUPPORTED_CURRENCIES = Object.values(CURRENCIES).map((c) => ({
  code: c.code,
  name: c.name,
  symbol: c.symbol,
  label: `${c.code} - ${c.name} (${c.symbol})`,
}));

const SECONDARY_BUTTON_CLASS =
  'bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-700 dark:text-zinc-200 shadow-none transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none';

const PRIMARY_BUTTON_CLASS =
  'bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white shadow-none transition-colors cursor-pointer disabled:opacity-50 disabled:pointer-events-none';

const INPUT_CLASS =
  'w-full min-h-[46px] rounded-xl bg-[#F9FAFB] dark:bg-[#1c1c21] border border-[#ECEDF0] dark:border-[#2e2e35] px-3.5 text-base sm:text-[14px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 shadow-none focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:focus:border-blue-500 dark:focus:ring-blue-500/20 transition-colors';

const SYNC_WAIT_MESSAGE =
  'Finishing account setup on this device — please wait a moment and tap Continue again, or tap Skip for now.';

export default function OnboardingPage() {
  return (
    <ProtectedRoute>
      <OnboardingFlow />
    </ProtectedRoute>
  );
}

function OnboardingFlow() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: profile } = useProfile();

  const [step, setStep] = useState<Step>(1);
  const [businessName, setBusinessName] = useState('');
  const [defaultCurrency, setDefaultCurrency] = useState('USD');
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const isDirtyRef = useRef(false);

  // Currency popover state
  const [isCurrencyOpen, setIsCurrencyOpen] = useState(false);
  const [currencySearch, setCurrencySearch] = useState('');
  const currencyRef = useRef<HTMLDivElement>(null);
  const currencySearchInputRef = useRef<HTMLInputElement>(null);

  // Populate from profile row only while user hasn't edited locally
  useEffect(() => {
    if (profile && !isDirtyRef.current) {
      if (profile.business_name) {
        setBusinessName(profile.business_name);
      }
      if (profile.default_currency) {
        setDefaultCurrency(profile.default_currency.toUpperCase());
      }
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

  const handleSkip = () => {
    markOnboardingDone(user?.id);
    router.replace('/');
  };

  const handleStep1Continue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) return;
    setSaveNotice(null);
    setStep(2);
  };

  const handleStep2Continue = async () => {
    if (isSaving) return;
    setIsSaving(true);
    setSaveNotice(null);

    try {
      const exists = await ProfileRepo.exists(user?.id);
      if (!exists) {
        setSaveNotice(SYNC_WAIT_MESSAGE);
        setIsSaving(false);
        return;
      }

      await ProfileRepo.update({
        business_name: businessName.trim(),
        default_currency: defaultCurrency,
      });
      setStep(3);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('Profile not found')) {
        setSaveNotice(SYNC_WAIT_MESSAGE);
      } else {
        setSaveNotice('Unable to save your preferences right now. Please try again or tap Skip for now.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleFinishAction = (destination: '/clients' | '/invoices/new' | '/') => {
    markOnboardingDone(user?.id);
    router.push(destination);
  };

  const activeStepMeta = STEPS[step - 1];
  const displayBusinessName =
    businessName.trim() || profile?.business_name?.trim() || '';

  return (
    <div className="h-dvh w-full overflow-y-auto overflow-x-hidden overscroll-y-contain bg-white dark:bg-[#09090b] flex flex-col font-sans text-left">
      {/* Top Bar */}
      <header className="border-b border-gray-100 dark:border-[#27272a] bg-white dark:bg-[#09090b] px-4 sm:px-8 min-h-[68px] flex items-center justify-between gap-4 shrink-0">
        {/* Non-clickable Brand Lockup */}
        <div className="shrink-0">
          <ClarioLogo variant="default" size="md" />
        </div>

        {/* Desktop 3-Step Stepper */}
        <nav aria-label="Onboarding steps" className="hidden md:flex items-center gap-3">
          {STEPS.map((item, idx) => {
            const isCompleted = item.number < step;
            const isCurrent = item.number === step;
            return (
              <React.Fragment key={item.number}>
                {idx > 0 && (
                  <ChevronRight
                    className="h-4 w-4 text-gray-300 dark:text-zinc-600 shrink-0"
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
                <div
                  aria-current={isCurrent ? 'step' : undefined}
                  className="inline-flex items-center gap-2 whitespace-nowrap"
                >
                  <span
                    className={cn(
                      'h-6 w-6 rounded-full inline-flex items-center justify-center text-[12px] shrink-0',
                      isCompleted
                        ? 'bg-blue-600 text-white'
                        : isCurrent
                        ? 'bg-gray-100 dark:bg-[#1c1c21] text-gray-900 dark:text-white font-semibold'
                        : 'bg-gray-100 dark:bg-[#1c1c21] text-gray-400 dark:text-zinc-500 font-medium'
                    )}
                  >
                    {isCompleted ? (
                      <Check className="h-3.5 w-3.5" strokeWidth={2.5} aria-hidden="true" />
                    ) : (
                      item.number
                    )}
                  </span>
                  <span
                    className={cn(
                      'text-[13px]',
                      isCompleted || isCurrent
                        ? 'text-gray-900 dark:text-white font-medium'
                        : 'text-gray-400 dark:text-zinc-500 font-normal'
                    )}
                  >
                    {item.title}
                  </span>
                </div>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Skip Action */}
        <button
          type="button"
          onClick={handleSkip}
          className="min-h-[38px] sm:h-9 px-3.5 rounded-xl bg-gray-50 hover:bg-gray-100 dark:bg-[#18181b] dark:hover:bg-[#222226] border border-gray-200/90 dark:border-[#27272a] text-[13px] font-medium text-gray-700 dark:text-zinc-300 whitespace-nowrap transition-colors cursor-pointer shrink-0"
        >
          Skip for now
        </button>
      </header>

      {/* Mobile Compact Stepper */}
      <div className="md:hidden px-5 pt-5 space-y-2.5 shrink-0">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-medium text-gray-500 dark:text-zinc-400">
            Step {step} of 3
          </span>
          <span className="font-semibold text-gray-900 dark:text-white">
            {activeStepMeta.title}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {STEPS.map((item) => (
            <div
              key={item.number}
              className={cn(
                'h-1 rounded-full transition-colors',
                item.number <= step
                  ? 'bg-blue-600'
                  : 'bg-gray-100 dark:bg-[#1c1c21]'
              )}
            />
          ))}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex flex-col px-5 py-8 sm:py-10 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-8">
        {step === 1 && (
          <div className="max-w-[440px] w-full mx-auto my-auto">
            <h1 className="text-[28px] sm:text-[32px] leading-[1.15] font-semibold tracking-[-0.025em] text-gray-900 dark:text-white text-center">
              Welcome to Clario
            </h1>
            <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-2 text-center">
              Let&apos;s set up your account in just a few steps.
            </p>

            <form onSubmit={handleStep1Continue} className="mt-8 space-y-6">
              <div>
                <label
                  htmlFor="onboarding-business-name"
                  className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300 mb-1.5"
                >
                  Name or business name
                </label>
                <input
                  id="onboarding-business-name"
                  type="text"
                  autoComplete="organization"
                  value={businessName}
                  onChange={(e) => {
                    isDirtyRef.current = true;
                    setBusinessName(e.target.value);
                  }}
                  placeholder="e.g. Mabel Markus or Studio North"
                  className={INPUT_CLASS}
                />
                <p className="text-[12px] leading-[18px] text-gray-500 dark:text-zinc-400 mt-1.5">
                  Use your name or business name as it&apos;ll appear on invoices.
                </p>
              </div>

              <button
                type="submit"
                disabled={businessName.trim().length === 0}
                className={cn(
                  'w-full min-h-[46px] rounded-xl text-[14px] font-medium inline-flex items-center justify-center',
                  PRIMARY_BUTTON_CLASS
                )}
              >
                Continue
              </button>
            </form>
          </div>
        )}

        {step === 2 && (
          <div className="max-w-[440px] w-full mx-auto my-auto">
            <h1 className="text-[28px] sm:text-[32px] leading-[1.15] font-semibold tracking-[-0.025em] text-gray-900 dark:text-white text-center">
              Set your preferences
            </h1>
            <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-2 text-center">
              Choose the default settings for your invoices.
            </p>

            <div className="mt-8">
              <div ref={currencyRef}>
                <label
                  htmlFor="onboarding-default-currency"
                  className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300 mb-1.5"
                >
                  Choose your default currency
                </label>
                <div className="relative">
                  <button
                    id="onboarding-default-currency"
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
                      'w-full min-h-[46px] px-3.5 rounded-xl bg-[#F9FAFB] dark:bg-[#1c1c21] border text-base sm:text-[14px] font-medium text-gray-900 dark:text-white flex items-center justify-between gap-2 text-left transition-colors cursor-pointer outline-none shadow-none',
                      isCurrencyOpen
                        ? 'border-gray-300 dark:border-zinc-600'
                        : 'border-[#ECEDF0] dark:border-[#2e2e35] focus-visible:border-blue-600 focus-visible:ring-2 focus-visible:ring-blue-600/15 dark:focus-visible:border-blue-500 dark:focus-visible:ring-blue-500/20'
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
                      aria-hidden="true"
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
                            aria-hidden="true"
                          />
                          <input
                            ref={currencySearchInputRef}
                            type="text"
                            value={currencySearch}
                            onChange={(e) => setCurrencySearch(e.target.value)}
                            placeholder="Search currency..."
                            aria-label="Search currency"
                            className="w-full min-h-[40px] sm:h-9 pl-8 pr-3 rounded-lg bg-[#F9FAFB] dark:bg-[#1c1c21] border border-[#ECEDF0] dark:border-[#2e2e35] text-base sm:text-[13px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:focus:border-blue-500 dark:focus:ring-blue-500/20"
                          />
                        </div>
                      </div>

                      <div
                        role="listbox"
                        aria-labelledby="onboarding-default-currency"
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
                                    aria-hidden="true"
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
                <p className="text-[12px] leading-[18px] text-gray-500 dark:text-zinc-400 mt-1.5">
                  This pre-fills the currency when adding new clients and invoices.
                </p>
              </div>

              {saveNotice && (
                <div
                  role="alert"
                  className="mt-5 flex items-start gap-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 px-3.5 py-3 text-[13px] leading-[19px] text-amber-800 dark:text-amber-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
                  <p>{saveNotice}</p>
                </div>
              )}

              <div className="mt-8 grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSaveNotice(null);
                    setIsCurrencyOpen(false);
                    setStep(1);
                  }}
                  disabled={isSaving}
                  className={cn(
                    'min-h-[46px] rounded-xl text-[14px] font-medium inline-flex items-center justify-center',
                    SECONDARY_BUTTON_CLASS
                  )}
                >
                  Previous Step
                </button>
                <button
                  type="button"
                  onClick={handleStep2Continue}
                  disabled={isSaving}
                  className={cn(
                    'min-h-[46px] rounded-xl text-[14px] font-medium inline-flex items-center justify-center gap-2',
                    PRIMARY_BUTTON_CLASS
                  )}
                >
                  {isSaving && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />}
                  <span>{isSaving ? 'Saving...' : 'Continue'}</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="max-w-[780px] w-full mx-auto my-auto">
            <h1 className="text-[28px] sm:text-[34px] leading-[1.15] font-semibold tracking-[-0.025em] text-gray-900 dark:text-white text-center">
              {displayBusinessName ? `${displayBusinessName} is ready! 🎉` : 'All set! 🎉'}
            </h1>
            <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-2 text-center">
              You&apos;re ready to create your first invoice and track payments.
            </p>

            <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Card 1: Add your first client */}
              <div className="rounded-2xl border border-gray-200/90 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-6 flex flex-col justify-between shadow-none">
                <div className="space-y-5">
                  <FinishClientIllustration />
                  <div className="space-y-1">
                    <h2 className="text-[16px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                      Add your first client
                    </h2>
                    <p className="text-[13px] leading-[19px] text-gray-500 dark:text-zinc-400">
                      Save client details for faster billing.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleFinishAction('/clients')}
                  className={cn(
                    'mt-6 w-fit min-h-[44px] sm:h-9 px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center justify-center',
                    SECONDARY_BUTTON_CLASS
                  )}
                >
                  Add First Client
                </button>
              </div>

              {/* Card 2: Create your first invoice (highlighted gradient) */}
              <div className="rounded-2xl border border-blue-100/80 dark:border-[#27272a] bg-gradient-to-b from-[#EFF6FF]/90 via-white to-white dark:from-[#2563EB]/[0.16] dark:via-[#18181B] dark:to-[#18181B] p-6 flex flex-col justify-between shadow-none">
                <div className="space-y-5">
                  <FinishInvoiceIllustration />
                  <div className="space-y-1">
                    <h2 className="text-[16px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                      Create your first invoice
                    </h2>
                    <p className="text-[13px] leading-[19px] text-gray-500 dark:text-zinc-400">
                      Send a professional invoice in minutes.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleFinishAction('/invoices/new')}
                  className={cn(
                    'mt-6 w-fit min-h-[44px] sm:h-9 px-4 rounded-xl text-[13px] font-medium inline-flex items-center justify-center',
                    PRIMARY_BUTTON_CLASS
                  )}
                >
                  Create First Invoice
                </button>
              </div>

              {/* Card 3: Skip to dashboard */}
              <div className="rounded-2xl border border-gray-200/90 dark:border-[#27272a] bg-white dark:bg-[#18181b] p-6 flex flex-col justify-between shadow-none">
                <div className="space-y-5">
                  <FinishDashboardIllustration />
                  <div className="space-y-1">
                    <h2 className="text-[16px] leading-[22px] font-semibold text-gray-900 dark:text-white">
                      Skip to dashboard
                    </h2>
                    <p className="text-[13px] leading-[19px] text-gray-500 dark:text-zinc-400">
                      Head straight to dashboard to browse immediately.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleFinishAction('/')}
                  className={cn(
                    'mt-6 w-fit min-h-[44px] sm:h-9 px-3.5 rounded-xl text-[13px] font-medium inline-flex items-center justify-center',
                    SECONDARY_BUTTON_CLASS
                  )}
                >
                  Get Started
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
