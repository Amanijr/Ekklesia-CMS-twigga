import type { Metadata } from 'next';
import { GivingQueriesClient } from './giving-queries-client';

export const metadata: Metadata = {
  title: 'Giving queries',
  description: 'Resolve member giving correction requests.',
};

export default function GivingQueriesPage(): React.ReactElement {
  return <GivingQueriesClient />;
}
