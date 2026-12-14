'use client';

import { useSession } from '@/app/_ekklesia/session';
import { Avatar } from '@/app/_ekklesia/ui/avatar';

type AuthorLike = {
  kind?: string | null;
  label?: string | null;
  avatarUrl?: string | null;
  initials?: string | null;
} | null | undefined;

/**
 * Feed/reader avatar: person/ministry keep their own mark; church-authored
 * posts use the tenant logo (not the Ekklesia system BrandMark).
 */
export function ChurchPostAvatar({
  author,
  fallbackLabel,
}: {
  author?: AuthorLike;
  fallbackLabel?: string | null;
}): React.ReactElement {
  const { church } = useSession();
  const kind = author?.kind;

  if (kind === 'ministry' || kind === 'person') {
    return (
      <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-muted text-xs font-semibold text-muted-foreground">
        {author?.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={author.avatarUrl}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <span aria-hidden>
            {author?.initials ?? (kind === 'person' ? 'P' : 'M')}
          </span>
        )}
      </span>
    );
  }

  const name =
    author?.label?.trim() ||
    fallbackLabel?.trim() ||
    church?.displayName?.trim() ||
    church?.name?.trim() ||
    'Church';

  return (
    <Avatar
      name={name}
      src={author?.avatarUrl || church?.logoUrl}
      size="sm"
      tone="charcoal"
      decorative
      className="!h-9 !w-9 shrink-0"
    />
  );
}
