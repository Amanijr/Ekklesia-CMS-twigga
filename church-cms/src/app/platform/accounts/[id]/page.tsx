import { AccountDetailClient } from './account-detail-client';

export default async function PlatformAccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AccountDetailClient accountId={id} />;
}
