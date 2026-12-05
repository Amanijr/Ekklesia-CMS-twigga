'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Icon } from '@/app/_ekklesia/icons';
import type { NotificationRowItem } from './types';

/** Presentational pastoral notification inbox row. */
export function NotificationRowView({
  item,
  interactive = true,
  onOpen,
}: {
  item: NotificationRowItem;
  interactive?: boolean;
  onOpen?: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberNotifications');

  const inner = (
    <>
      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md tone-gold">
        <Icon name="book" size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground line-clamp-1">
          {item.title}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground line-clamp-2">
          {item.summary ?? t('pastoralNoticeFallback')}
        </span>
      </span>
      <Icon
        name="chevron-right"
        size={16}
        className="mt-1 text-muted-foreground"
      />
    </>
  );

  const className =
    'flex items-start gap-3 rounded-md border border-border bg-surface p-3 hover:bg-surface-muted/50 focus-ring';

  if (!interactive) {
    return <div className={className}>{inner}</div>;
  }

  return (
    <Link
      href={item.href}
      className={className}
      onClick={() => onOpen?.()}
    >
      {inner}
    </Link>
  );
}
