'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { SpiritualGrowthTileItem } from './types';

function typeBadge(
  t: ReturnType<typeof useTranslations<'SpiritualGrowth'>>,
  contentType: string,
): string {
  switch (contentType) {
    case 'bible_verse':
      return t('typeVerse');
    case 'sermon':
      return t('typeSermon');
    case 'devotional':
      return t('typeDevotional');
    case 'pastoral_message':
      return t('typePastoral');
    case 'prayer_resource':
      return t('typePrayer');
    case 'bible_study':
      return t('typeStudy');
    default:
      return t('typeResource');
  }
}

function formatPublished(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Presentational Spiritual Growth list tile (props only). */
export function SpiritualGrowthTileView({
  item,
  interactive = true,
}: {
  item: SpiritualGrowthTileItem;
  interactive?: boolean;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const thumb =
    item.coverUrl ||
    (item.contentType === 'bible_verse'
      ? '/brand/imagery/worship-cross.jpg'
      : '/brand/imagery/hero-church.jpg');
  const meta = [
    typeBadge(t, item.contentType),
    item.authorLabel || item.speakerName,
    item.publishedAt ? formatPublished(item.publishedAt) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const inner = (
    <>
      <span className="inline-flex h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-surface-muted">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={thumb}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
        />
      </span>
      <span className="min-w-0 flex-1 py-0.5">
        <span className="block text-sm font-medium text-foreground line-clamp-1">
          {item.title}
        </span>
        {(item.summary || item.bodyPreview || item.verseText) && (
          <span className="mt-1 block text-xs text-muted-foreground line-clamp-2">
            {item.summary || item.verseText || item.bodyPreview}
          </span>
        )}
        <span className="mt-1 block text-xs text-muted-foreground">{meta}</span>
      </span>
    </>
  );

  const className =
    'flex gap-3 overflow-hidden rounded-2xl bg-surface p-3 transition-colors hover:bg-surface-muted/50 focus-ring';

  if (!interactive) {
    return <div className={className}>{inner}</div>;
  }

  return (
    <Link href={item.href} className={className}>
      {inner}
    </Link>
  );
}
