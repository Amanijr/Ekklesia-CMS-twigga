import type { Metadata } from 'next';
import { AnnouncementDetailClient } from './announcement-detail-client';

export const metadata: Metadata = {
  title: 'Announcement',
  description: 'Church announcement details.',
};

export default async function AnnouncementDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  return <AnnouncementDetailClient id={id} />;
}
