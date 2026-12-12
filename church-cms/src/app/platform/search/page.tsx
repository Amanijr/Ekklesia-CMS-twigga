import { Suspense } from 'react';
import { Skeleton } from '@/app/_ekklesia/ui';
import { SearchClient } from './search-client';

type SearchParams = Promise<{ q?: string | string[] }>;

async function SearchResults({ searchParams }: { searchParams: SearchParams }) {
  const { q } = await searchParams;
  const query = typeof q === 'string' ? q.trim() : '';
  return <SearchClient key={query} initialQuery={query} />;
}

export default function PlatformSearchPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-40 rounded-card" />}>
      <SearchResults searchParams={searchParams} />
    </Suspense>
  );
}
