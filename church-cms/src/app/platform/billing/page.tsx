import { EmptyState, PageHeader } from '@/app/_ekklesia/ui';

export default function PlatformBillingPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Church subscriptions"
        lede="Billing records for churches that subscribe to Ekklesia."
      />
      <EmptyState
        icon="chart"
        title="Church billing is not configured"
        description="No subscription plans, invoices, or payment records exist in this environment. Revenue figures are omitted until billing is connected."
      />
    </div>
  );
}
