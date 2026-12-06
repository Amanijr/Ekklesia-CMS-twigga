import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getTranslations } from 'next-intl/server';
import { ResetPinClient } from './reset-pin-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Meta');
  return {
    title: t('resetPinTitle'),
    description: t('resetPinDescription'),
  };
}

export default function ResetPinPage(): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <ResetPinClient />
    </Suspense>
  );
}
