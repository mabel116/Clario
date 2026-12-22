'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Check, CheckCircle2, Circle, Eye, EyeOff, Loader2 } from 'lucide-react';
import { AuthActions } from '../../lib/auth/client';
import { UnprotectedRoute } from '../../components/UnprotectedRoute';
import { AuthSplitLayout } from '../../components/AuthSplitLayout';
import { cn } from '../../lib/utils';

const INPUT_CLASS =
  'w-full min-h-[44px] rounded-xl bg-[#F9FAFB] dark:bg-[#1c1c21] border border-[#ECEDF0] dark:border-[#2e2e35] px-3.5 text-base sm:text-[14px] font-medium text-gray-900 dark:text-white placeholder:font-normal placeholder:text-gray-400 dark:placeholder:text-zinc-500 shadow-none focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 dark:focus:border-blue-500 dark:focus:ring-blue-500/20 transition-colors disabled:opacity-50';

function GoogleMark() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export default function SignUpPage() {
  return (
    <UnprotectedRoute>
      <SignUpForm />
    </UnprotectedRoute>
  );
}

function SignUpForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isPasswordLongEnough = password.length >= 8;
  const hasConfirmInput = confirmPassword.length > 0;
  const passwordsMatch = password === confirmPassword;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg(null);

    if (typeof window !== 'undefined' && !navigator.onLine) {
      setErrorMsg(
        'Account registration requires an active network connection. Please check your network and try again.'
      );
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      setIsLoading(false);
      return;
    }

    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      setIsLoading(false);
      return;
    }

    try {
      await AuthActions.signUpWithPassword(email, password);
      setSuccess(true);
    } catch (err: any) {
      setErrorMsg(err.message);
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsLoading(true);
    setErrorMsg(null);

    if (typeof window !== 'undefined' && !navigator.onLine) {
      setErrorMsg(
        'Google Sign-In requires an active network connection. Please check your network and try again.'
      );
      setIsLoading(false);
      return;
    }

    try {
      await AuthActions.signInWithGoogle();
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
            <h2 className="text-[24px] leading-[30px] font-semibold tracking-[-0.025em] text-gray-900 dark:text-white">
              Check your email
            </h2>
            <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400">
              We sent a verification link to{' '}
              <span className="font-medium text-gray-900 dark:text-white break-all">{email}</span>.
              Click the link to confirm your account and sign in.
            </p>
          </div>
          <div className="pt-2">
            <Link
              href="/sign-in"
              prefetch={false}
              className="w-full min-h-[44px] px-4 rounded-xl text-[14px] font-medium bg-white dark:bg-[#18181b] border border-gray-200/90 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-800 dark:text-zinc-100 shadow-none transition-colors inline-flex items-center justify-center no-underline"
            >
              Go to sign in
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
          <h2 className="text-[28px] leading-[34px] font-semibold tracking-[-0.025em] text-gray-900 dark:text-white">
            Get Started Now
          </h2>
          <p className="text-[14px] leading-[20px] text-gray-500 dark:text-zinc-400 mt-1.5">
            Create your free account in less than a minute.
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

        <div className="space-y-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full min-h-[44px] px-4 rounded-xl text-[14px] font-medium bg-white dark:bg-[#18181b] border border-gray-200/90 dark:border-[#27272a] hover:bg-gray-50 dark:hover:bg-[#222226] text-gray-800 dark:text-zinc-100 shadow-none transition-colors disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <GoogleMark />
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-3">
            <div className="flex-1 border-t border-gray-200 dark:border-[#27272a]" />
            <span className="text-[11px] font-medium tracking-wider uppercase text-gray-400 dark:text-zinc-500">
              OR
            </span>
            <div className="flex-1 border-t border-gray-200 dark:border-[#27272a]" />
          </div>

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

            <div>
              <label
                htmlFor="password"
                className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  aria-describedby="password-length-hint"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`${INPUT_CLASS} pr-11`}
                  placeholder="Enter your password"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 bottom-0 w-11 inline-flex items-center justify-center text-gray-400 hover:text-gray-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={2} />
                  )}
                </button>
              </div>
              <p
                id="password-length-hint"
                className={cn(
                  'mt-1.5 flex items-center gap-1.5 text-[12px]',
                  isPasswordLongEnough
                    ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                    : 'text-gray-500 dark:text-zinc-400'
                )}
              >
                {isPasswordLongEnough ? (
                  <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                ) : (
                  <Circle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                )}
                <span>At least 8 characters</span>
              </p>
            </div>

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-[13px] font-medium text-gray-700 dark:text-zinc-300 mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className={`${INPUT_CLASS} pr-11`}
                  placeholder="Re-enter your password"
                  disabled={isLoading}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-0 top-0 bottom-0 w-11 inline-flex items-center justify-center text-gray-400 hover:text-gray-700 dark:text-zinc-500 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" strokeWidth={2} />
                  ) : (
                    <Eye className="h-4 w-4" strokeWidth={2} />
                  )}
                </button>
              </div>
              {hasConfirmInput && (
                <p
                  className={cn(
                    'mt-1.5 flex items-center gap-1.5 text-[12px]',
                    passwordsMatch
                      ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                      : 'text-rose-600 dark:text-rose-400'
                  )}
                >
                  {passwordsMatch ? (
                    <>
                      <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} aria-hidden="true" />
                      <span>Passwords match</span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
                      <span>Passwords do not match</span>
                    </>
                  )}
                </p>
              )}
            </div>

            <div className="pt-3">
              <button
                type="submit"
                disabled={isLoading}
                className="w-full min-h-[44px] px-4 rounded-xl text-[14px] font-medium bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white shadow-none transition-colors disabled:opacity-50 disabled:pointer-events-none inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {isLoading && <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} />}
                <span>{isLoading ? 'Creating account...' : 'Create Account'}</span>
              </button>
            </div>
          </form>
        </div>

        <p className="text-center text-[13px] text-gray-500 dark:text-zinc-400">
          Already have an account?{' '}
          <Link
            href="/sign-in"
            prefetch={false}
            className="font-medium text-gray-700 dark:text-zinc-300 hover:text-gray-950 dark:hover:text-white transition-colors no-underline"
          >
            Log in
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
