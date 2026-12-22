'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { AuthActions } from '../../lib/auth/client';
import { UnprotectedRoute } from '../../components/UnprotectedRoute';
import { AuthSplitLayout } from '../../components/AuthSplitLayout';

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl bg-[#F9FAFB] dark:bg-[#1c1c21] border border-[#ECEDF0] dark:border-[#2e2e35] px-3.5 text-base sm:text-[14px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 shadow-none focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:focus:border-blue-500 dark:focus:ring-blue-500/20 transition-colors disabled:opacity-50';

export default function ResetPasswordPage() {
  return (
    <UnprotectedRoute>
      <ResetPasswordForm />
    </UnprotectedRoute>
  );
}

function ResetPasswordForm() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);

    if (typeof window !== 'undefined' && !navigator.onLine) {
      setErrorMsg(
        'Password reset requests require an active network connection. Please check your network and try again.'
      );
      setIsLoading(false);
      return;
    }

    try {
      await AuthActions.resetPassword(email);
      setSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.message);
      setIsLoading(false);
    }
  };

  if (success) {
    return (
      <AuthSplitLayout>
        <div className="rounded-2xl bg-white dark:bg-[#18181b] border border-gray-200 dark:border-[#27272a] p-6 sm:p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-[22px] leading-[28px] font-semibold tracking-[-0.02em] text-gray-900 dark:text-white">
              Reset link sent
            </h2>
            <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400">
              We sent password reset instructions to{' '}
              <span className="font-medium text-gray-900 dark:text-white break-all">{email}</span>.
              Check your inbox to continue.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/sign-in"
              prefetch={false}
              className="w-full min-h-[44px] px-4 rounded-xl text-[14px] font-medium bg-white dark:bg-[#18181b] border border-gray-200/90 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-800 dark:text-zinc-100 shadow-none transition-colors inline-flex items-center justify-center no-underline"
            >
              Back to sign in
            </Link>
          </div>
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout>
      <div className="space-y-6">
        <div>
          <Link
            href="/sign-in"
            prefetch={false}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-gray-500 hover:text-gray-900 dark:text-zinc-400 dark:hover:text-white transition-colors no-underline mb-5"
          >
            <ArrowLeft className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
          <h2 className="text-[28px] leading-[34px] font-semibold tracking-[-0.025em] text-gray-900 dark:text-white">
            Reset your password
          </h2>
          <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-1.5">
            Enter your email and we&apos;ll send you instructions to choose a new password.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-3.5 py-3 text-[13px] leading-[19px] text-rose-700 dark:text-rose-400"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={2} aria-hidden="true" />
            <p>{errorMsg}</p>
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit}>
          <div>
            <label
              htmlFor="email-address"
              className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300 mb-1.5"
            >
              Email Address
            </label>
            <input
              id="email-address"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={INPUT_CLASS}
              placeholder="you@example.com"
              disabled={isLoading}
            />
          </div>

          <div className="pt-3">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full min-h-[44px] px-4 rounded-xl text-[14px] font-medium bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white shadow-none transition-colors disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />}
              <span>{isLoading ? 'Sending...' : 'Send reset email'}</span>
            </button>
          </div>
        </form>
      </div>
    </AuthSplitLayout>
  );
}
