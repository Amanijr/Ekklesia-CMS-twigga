'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { MemberQuickPost } from '@/app/_ekklesia/compose';
import { useSession } from '@/app/_ekklesia/session';
import { Avatar, Dialog } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';

/**
 * Compact Home entry for member posts — opens Quick Post in a sheet so
 * compose does not sit inline and collide with the feed.
 */
export function MemberPostComposer({
  onSubmitted,
}: {
  onSubmitted?: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberPosts');
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const name = user?.displayName?.trim() || t('composerTitle');

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-3 rounded-2xl border border-border/60 bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-muted/60 focus-ring"
        aria-label={t('composerTitle')}
      >
        <Avatar name={name} size="sm" tone="brand" decorative />
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {t('bodyPlaceholder')}
        </span>
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-gold-tint)] text-[color:var(--brand-gold-ink)]">
          <Icon name="image" size={18} />
        </span>
      </button>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('composerTitle')}
        size="md"
        sheetOnMobile
      >
        <div className="-mx-1 max-h-[min(80vh,40rem)] overflow-y-auto">
          <MemberQuickPost
            onSubmitted={() => {
              setOpen(false);
              onSubmitted?.();
            }}
            onClosed={() => setOpen(false)}
          />
        </div>
      </Dialog>
    </>
  );
}
