import { Suspense } from 'react';
import { CreateInvoiceClient, CreateInvoiceSkeleton } from './CreateInvoiceClient';

export const metadata = {
  title: 'Create Invoice — Clario',
  description: 'Create, preview, and issue invoices offline-first.',
};

export default function NewInvoicePage() {
  return (
    <Suspense fallback={<CreateInvoiceSkeleton />}>
      <CreateInvoiceClient />
    </Suspense>
  );
}
