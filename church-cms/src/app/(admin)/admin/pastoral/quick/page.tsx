import type { Metadata } from 'next';
import { PastoralQuickPost } from '@/app/_ekklesia/compose';

export const metadata: Metadata = {
  title: 'Quick post',
};

export default function PastoralQuickPostPage(): React.ReactElement {
  return <PastoralQuickPost canPublish />;
}
