import type { Metadata } from 'next';
import { Suspense } from 'react';
import { GivingClient } from './giving-client';

export const instant = false;

export const metadata: Metadata = {
  title: 'Giving',
  description:
    'Overview, private Sunday notes, tithes, partnerships, contributions, and statements.',
};

/**
 * Member Giving hub — tabbed IA (Overview · Sunday · Tithes · Partnerships ·
 * Contributions · Statements). Not on Home or bottom nav.
 */
export default function GivingPage(): React.ReactElement {
  return (
    <Suspense fallback={null}>
      <GivingClient />
    </Suspense>
  );
}
