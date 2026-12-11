import { EmptyState, PageHeader } from '@/app/_ekklesia/ui';

export default function PlatformVendorsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Vendor expenses"
        lede="Subscriptions and invoices that Ekklesia pays to external providers."
      />
      <EmptyState
        icon="file"
        title="Vendor expenses are not configured"
        description="No vendor directory, invoices, or expense records exist in this environment. Cost figures are omitted until vendor billing records are stored."
      />
    </div>
  );
}
