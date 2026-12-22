'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { WifiOff, Layers, ReceiptText } from 'lucide-react';
import { ClarioLogo } from './ClarioLogo';
import { cn } from '../lib/utils';

const HIGHLIGHTS = [
  {
    icon: WifiOff,
    title: 'Works offline first',
    description:
      'Create invoices and log payments without a connection; changes sync when you reconnect.',
  },
  {
    icon: Layers,
    title: 'Clear balances by currency',
    description:
      "See who has paid, what's overdue, and what you're owed without mixing currencies.",
  },
  {
    icon: ReceiptText,
    title: 'Clean payment records',
    description:
      'Track partial payments and reversals in one place instead of juggling spreadsheets.',
  },
] as const;

const AUTO_ADVANCE_MS = 5000;

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'radio',
  'submit',
  'reset',
  'file',
  'image',
  'color',
  'range',
  'hidden',
]);

function isTextInput(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    return true;
  }
  if (el instanceof HTMLInputElement) {
    return !NON_TEXT_INPUT_TYPES.has((el.type || 'text').toLowerCase());
  }
  return false;
}

export function AuthSplitLayout({ children }: { children: React.ReactNode }) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocusedInside, setIsFocusedInside] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [timerResetKey, setTimerResetKey] = useState(0);

  const canScroll = isInputFocused || isOverflowing;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    let blurTimer: number | null = null;
    let settleTimer: number | null = null;

    const clearPendingTimers = () => {
      if (blurTimer !== null) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
        settleTimer = null;
      }
    };

    const measureOverflow = (): boolean => {
      const overflows = inner.getBoundingClientRect().height > outer.clientHeight + 1;
      setIsOverflowing(overflows);
      return overflows;
    };

    const resetScrollIfFits = () => {
      window.scrollTo(0, 0);
      if (!measureOverflow()) {
        outer.scrollTop = 0;
      }
    };

    const handleFocusIn = (e: FocusEvent) => {
      if (!isTextInput(e.target as Element | null)) return;
      clearPendingTimers();
      setIsInputFocused(true);
    };

    const handleFocusOut = () => {
      clearPendingTimers();
      blurTimer = window.setTimeout(() => {
        blurTimer = null;
        if (!isTextInput(document.activeElement)) {
          setIsInputFocused(false);
          resetScrollIfFits();
        }
      }, 150);
      settleTimer = window.setTimeout(() => {
        settleTimer = null;
        if (!isTextInput(document.activeElement)) {
          resetScrollIfFits();
        }
      }, 380);
    };

    const handleWindowResize = () => {
      measureOverflow();
    };

    const handleVisualViewportResize = () => {
      if (!isTextInput(document.activeElement)) {
        resetScrollIfFits();
      } else {
        measureOverflow();
      }
    };

    measureOverflow();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        measureOverflow();
      });
      observer.observe(outer);
      observer.observe(inner);
    }

    outer.addEventListener('focusin', handleFocusIn);
    outer.addEventListener('focusout', handleFocusOut);
    window.addEventListener('resize', handleWindowResize);
    window.visualViewport?.addEventListener('resize', handleVisualViewportResize);

    return () => {
      clearPendingTimers();
      observer?.disconnect();
      outer.removeEventListener('focusin', handleFocusIn);
      outer.removeEventListener('focusout', handleFocusOut);
      window.removeEventListener('resize', handleWindowResize);
      window.visualViewport?.removeEventListener('resize', handleVisualViewportResize);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (isHovered || isFocusedInside || prefersReducedMotion) return;
    const interval = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % HIGHLIGHTS.length);
    }, AUTO_ADVANCE_MS);
    return () => window.clearInterval(interval);
  }, [isHovered, isFocusedInside, prefersReducedMotion, timerResetKey]);

  const handleSelectSlide = (index: number) => {
    setActiveIndex(index);
    setTimerResetKey((prev) => prev + 1);
  };

  return (
    <div
      ref={outerRef}
      className={cn(
        'fixed inset-0 w-full overflow-x-hidden overscroll-none bg-white dark:bg-[#09090b] flex flex-col lg:items-center lg:justify-center font-sans text-left',
        canScroll ? 'overflow-y-auto' : 'overflow-y-hidden lg:overflow-y-auto'
      )}
    >
      <div
        ref={innerRef}
        className="w-full max-w-[1280px] my-auto lg:min-h-[min(100dvh,820px)] lg:max-h-[860px] grid grid-cols-1 lg:grid-cols-[minmax(440px,1.02fr)_1fr]"
      >
        {/* Left Hero Panel (Desktop) */}
        <aside className="hidden lg:flex p-4 xl:p-5 min-w-0">
          <div className="w-full rounded-[24px] bg-[#2563EB] p-9 xl:p-11 flex flex-col justify-between text-white shadow-none">
            {/* Top Brand Lockup */}
            <div className="shrink-0">
              <Link
                href="/sign-in"
                prefetch={false}
                className="inline-flex items-center hover:opacity-90 transition-opacity no-underline"
              >
                <ClarioLogo variant="inverse" size="md" />
              </Link>
            </div>

            {/* Hero Copy (Full-Width Flush to Card Padding) */}
            <div className="flex-1 flex flex-col justify-start pt-12 xl:pt-14 pb-8 min-w-0">
              <h1 className="text-[38px] lg:text-[40px] xl:text-[46px] leading-[1.08] font-semibold tracking-[-0.03em] text-white w-full">
                Take control of your work and your money.
              </h1>
              <p className="mt-5 text-[15px] leading-[1.6] text-blue-100 w-full">
                Get a smarter way to manage invoices and finances so you can focus on your work. Send invoices, track payments, and stay on top of your money all from one clear, easy-to-use dashboard.
              </p>
            </div>

            {/* Bottom Single-Card Auto-Loop Highlight Carousel */}
            <div
              className="shrink-0"
              onMouseEnter={() => setIsHovered(true)}
              onMouseLeave={() => setIsHovered(false)}
              onFocusCapture={() => setIsFocusedInside(true)}
              onBlurCapture={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                  setIsFocusedInside(false);
                }
              }}
            >
              <div
                aria-live="polite"
                className="w-full rounded-2xl bg-blue-950/[0.22] border border-black/[0.05] p-6 shadow-none"
              >
                {/* Stacked Cross-Fade Copy Layer (Zero Height Shift) */}
                <div className="grid">
                  {HIGHLIGHTS.map((item, idx) => {
                    const Icon = item.icon;
                    const isActive = idx === activeIndex;
                    return (
                      <div
                        key={item.title}
                        aria-hidden={!isActive}
                        className={cn(
                          'col-start-1 row-start-1 transition-opacity duration-300',
                          isActive ? 'opacity-100' : 'opacity-0 pointer-events-none select-none'
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <Icon
                            className="h-4 w-4 shrink-0 text-white"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <p className="text-[16px] leading-[24px] italic font-medium text-white">
                            {item.title}
                          </p>
                        </div>
                        <p className="mt-2.5 text-[14px] leading-[1.6] text-blue-100">
                          {item.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* External Pill/Dot Indicators */}
              <div
                className="mt-4 flex items-center justify-center gap-2"
                aria-label="Clario highlights"
              >
                {HIGHLIGHTS.map((item, idx) => {
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => handleSelectSlide(idx)}
                      aria-label={`Show highlight ${idx + 1} of ${HIGHLIGHTS.length}: ${item.title}`}
                      aria-current={isActive ? 'true' : undefined}
                      className={cn(
                        'h-1.5 rounded-full transition-all duration-300 cursor-pointer',
                        isActive
                          ? 'w-6 bg-white'
                          : 'w-1.5 bg-white/40 hover:bg-white/65'
                      )}
                    />
                  );
                })}
              </div>
            </div>
          </div>
        </aside>

        {/* Right Form Column */}
        <main className="flex flex-col justify-center px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-10 lg:py-8 lg:px-12 xl:px-16 min-w-0">
          <div className="w-full max-w-[392px] mx-auto">
            {/* Mobile Brand Header */}
            <div className="lg:hidden mb-6 sm:mb-8">
              <Link
                href="/sign-in"
                prefetch={false}
                className="inline-flex items-center hover:opacity-90 transition-opacity no-underline"
              >
                <ClarioLogo variant="default" size="md" />
              </Link>
            </div>

            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
