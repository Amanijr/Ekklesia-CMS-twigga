import type { Metadata } from 'next';
import { AnnouncementsClient } from './announcements-client';

export const metadata: Metadata = {
  title: 'Announcements',
  description: 'News and notices from your church.',
};

export default function AnnouncementsPage(): React.ReactElement {
  return <AnnouncementsClient />;
}
