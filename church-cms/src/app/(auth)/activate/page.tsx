import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ActivateMemberClient } from './activate-member-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Meta');
  return {
    title: t('activateMemberTitle'),
    description: t('activateMemberDescription'),
  };
}

export default function ActivateMemberPage(): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <ActivateMemberClient />
    </Suspense>
  );
}
