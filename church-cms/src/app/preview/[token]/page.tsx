import type { Metadata } from 'next';
import { PastoralPreviewClient } from './preview-client';

export const metadata: Metadata = {
  title: 'Pastoral preview',
  robots: { index: false, follow: false },
};

export default async function PastoralPreviewPage({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<React.ReactElement> {
  const { token } = await params;
  return <PastoralPreviewClient token={token} />;
}
