'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '../lib/auth/provider';
import { useSyncStatus } from '../lib/sync/hooks';
import { useClients, useInvoices, useProfile } from '../lib/data/hooks';
import { isOnboardingDone, markOnboardingDone } from '../lib/onboarding';

/**
 * Safe first-run onboarding redirect gate.
 * Returning users with the localStorage flag already set never mount the probe
 * and incur zero extra live-query subscriptions.
 */
export function OnboardingGate() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [shouldProbe, setShouldProbe] = useState(false);

  useEffect(() => {
    if (!userId || isOnboardingDone(userId)) {
      setShouldProbe(false);
      return;
    }
    setShouldProbe(true);
  }, [userId]);

  if (!shouldProbe || !userId) {
    return null;
  }

  return <OnboardingRedirectProbe userId={userId} />;
}

function OnboardingRedirectProbe({ userId }: { userId: string }) {
  const router = useRouter();
  const { hasSynced } = useSyncStatus();
  const { data: profile } = useProfile();
  const { data: clients } = useClients();
  const { data: invoices } = useInvoices();
  const hasHandledRef = useRef(false);

  useEffect(() => {
    if (hasHandledRef.current) return;
    // Never redirect during offline cold boots or before all initial reads settle
    if (!hasSynced || profile === undefined || profile === null || clients === undefined || invoices === undefined) {
      return;
    }

    hasHandledRef.current = true;

    const hasExistingData =
      Boolean(profile.business_name?.trim()) ||
      clients.length > 0 ||
      invoices.length > 0;

    if (hasExistingData) {
      // Protect existing users on brand-new devices or cleared storage
      markOnboardingDone(userId);
      return;
    }

    router.replace('/onboarding');
  }, [hasSynced, profile, clients, invoices, userId, router]);

  return null;
}
