'use client';

import { useState } from 'react';
import { Icon } from '@/app/_ekklesia/icons';

/** YouTube nocookie facade — thumbnail until tap (no autoplay). */
export function YouTubeLite({
  videoId,
  title,
  posterUrl,
  playLabel,
  interactive = true,
}: {
  videoId: string;
  title: string;
  posterUrl?: string | null;
  playLabel: string;
  interactive?: boolean;
}): React.ReactElement {
  const [active, setActive] = useState(false);
  const thumb =
    posterUrl ?? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  if (active && interactive) {
    return (
      <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
        <iframe
          title={title}
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
          className="h-full w-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  const inner = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={thumb}
        alt=""
        className="h-full w-full object-cover"
        loading="lazy"
        decoding="async"
      />
      <span className="absolute inset-0 flex items-center justify-center bg-black/35">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-[color:var(--brand-gold)] text-[color:var(--brand-ink)] pl-1">
          <Icon name="chevron-right" size={28} />
        </span>
      </span>
    </>
  );

  if (!interactive) {
    return (
      <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      className="relative aspect-video w-full overflow-hidden rounded-xl bg-black focus-ring"
      onClick={() => setActive(true)}
      aria-label={playLabel}
    >
      {inner}
    </button>
  );
}
