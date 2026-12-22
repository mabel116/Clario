import React from 'react';
import { ProtectedRoute } from '../../components/ProtectedRoute';
import { AppShell } from '../../components/AppShell';
import { OnboardingGate } from '../../components/OnboardingGate';

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ProtectedRoute>
      <OnboardingGate />
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}
