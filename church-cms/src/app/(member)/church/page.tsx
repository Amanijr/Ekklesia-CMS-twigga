import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ChurchClient } from './church-client';

export const metadata: Metadata = {
  title: 'My Church',
  description: 'Your church information and membership context.',
};

/**
 * My Church — thin member surface for church identity (Feature 03 shortcut).
 * Full parish directory / about experience can deepen later without changing
 * the Home contract.
 */
export default function MyChurchPage(): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <ChurchClient />
    </Suspense>
  );
}
