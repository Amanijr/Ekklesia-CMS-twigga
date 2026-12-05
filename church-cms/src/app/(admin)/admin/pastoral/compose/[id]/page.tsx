import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PastoralComposerClient } from './composer-client';

export const metadata: Metadata = {
  title: 'Compose post',
};

export default async function PastoralComposePage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  return (
    <Suspense fallback={null}>
      <PastoralComposerClient contentId={id} />
    </Suspense>
  );
}
