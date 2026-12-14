'use client';

import { useTranslations } from 'next-intl';
import { shouldShowEditedLabel } from '@/modules/pastoral/live-edit';
import { ChurchPostAvatar } from './church-post-avatar';
import { YouTubeLite } from './youtube-lite';
import type { SurfaceMedia, SurfacePost } from './types';

function isPlayable(m: SurfaceMedia): boolean {
  const ct = (m.contentType ?? '').toLowerCase();
  const kind = (m.kind ?? '').toLowerCase();
  return (
    m.external?.provider === 'youtube' ||
    ct.startsWith('audio/') ||
    ct.startsWith('video/') ||
    kind.includes('audio') ||
    kind.includes('video') ||
    m.role === 'audio' ||
    m.role === 'video' ||
    m.role === 'primary'
  );
}

function mediaKind(m: SurfaceMedia): 'audio' | 'video' | 'youtube' {
  if (m.external?.provider === 'youtube') return 'youtube';
  const ct = (m.contentType ?? '').toLowerCase();
  if (ct.startsWith('video/') || m.role === 'video' || (m.kind ?? '').includes('video')) {
    return 'video';
  }
  return 'audio';
}

function formatSeconds(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

function relativeTime(iso: string): string {
  try {
    const then = new Date(iso).getTime();
    const now = Date.now();
    const sec = Math.round((now - then) / 1000);
    const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
    if (Math.abs(sec) < 60) return rtf.format(-sec, 'second');
    const min = Math.round(sec / 60);
    if (Math.abs(min) < 60) return rtf.format(-min, 'minute');
    const hr = Math.round(min / 60);
    if (Math.abs(hr) < 48) return rtf.format(-hr, 'hour');
    const day = Math.round(hr / 24);
    return rtf.format(-day, 'day');
  } catch {
    return iso;
  }
}

function typeLabel(
  th: ReturnType<typeof useTranslations<'Home'>>,
  t: ReturnType<typeof useTranslations<'SpiritualGrowth'>>,
  contentType: string,
): string {
  switch (contentType) {
    case 'bible_verse':
      return th('dailyVerse');
    case 'sermon':
      return th('sermons');
    case 'devotional':
      return t('typeDevotional');
    case 'pastoral_message':
      return t('typePastoral');
    default:
      return th('postChurch');
  }
}

function coverAspectClass(aspect: SurfaceMedia['aspect']): string | null {
  if (aspect === '1:1') return 'aspect-square';
  if (aspect === '4:5') return 'aspect-[4/5]';
  if (aspect === '16:9') return 'aspect-video';
  // Unknown — do not force a frame (avoids chopping faces).
  return null;
}

/**
 * Pastoral reader body shared by live member reader, composer preview, and
 * staff preview links. Meta-style: header → media → caption, then long-form.
 */
export function ReaderBodyView({
  item,
  interactive = false,
  className = 'flex flex-col gap-0 p-0',
  actions,
  verseActions,
  footer,
  resumeFromSeconds = 0,
  onPlayMedia,
}: {
  item: SurfacePost;
  /** When false (preview), media controls are inert / YouTube stays facade. */
  interactive?: boolean;
  className?: string;
  actions?: React.ReactNode;
  /** e.g. copy-verse control after the verse block (live only). */
  verseActions?: React.ReactNode;
  footer?: React.ReactNode;
  resumeFromSeconds?: number;
  onPlayMedia?: (media: SurfaceMedia, kind: 'audio' | 'video') => void;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const th = useTranslations('Home');
  const playables = (item.media ?? []).filter(isPlayable);
  const images = (item.media ?? []).filter(
    (m) => m.kind === 'image' || Boolean(m.variants),
  );
  const coverMedia =
    images[0] ??
    item.media?.find((m) => m.kind === 'image') ??
    item.media?.find((m) => m.posterUrl);
  const coverSrc =
    coverMedia?.variants?.card ||
    coverMedia?.posterUrl ||
    item.coverUrl ||
    coverMedia?.url ||
    null;
  const coverSrcSet = coverMedia?.variants
    ? `${coverMedia.variants.thumb} 320w, ${coverMedia.variants.card} 720w, ${coverMedia.variants.full} 1440w`
    : undefined;
  const aspectClass = coverAspectClass(coverMedia?.aspect ?? null);
  const objectPosition =
    coverMedia?.focal != null
      ? `${coverMedia.focal.x * 100}% ${coverMedia.focal.y * 100}%`
      : '50% 35%';
  const textBg = !coverSrc && playables.length === 0
    ? (item.textBackground ?? null)
    : null;
  const statusText = (
    item.bodyPreview ||
    item.summary ||
    item.body ||
    item.title ||
    ''
  ).trim();
  const author =
    item.author?.label ?? item.authorLabel ?? item.speakerName ?? th('postChurch');
  const badge = typeLabel(th, t, item.contentType);

  return (
    <article className={className}>
      {/* Meta header */}
      <header className="flex items-center gap-3 px-3 py-2.5">
        <ChurchPostAvatar author={item.author} fallbackLabel={author} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">
            {author}
            <span className="mx-1.5 font-normal text-muted-foreground">·</span>
            <span className="font-normal text-muted-foreground">
              {relativeTime(item.publishedAt)}
            </span>
            {shouldShowEditedLabel(item.editedAt, item.publishedAt) ? (
              <>
                <span className="mx-1 font-normal text-muted-foreground">·</span>
                <span
                  className="font-normal text-[color:var(--brand-gold-ink)]"
                  title={new Date(item.editedAt!).toLocaleString()}
                >
                  {th('edited')}
                </span>
              </>
            ) : null}
          </p>
          <p className="truncate text-xs text-muted-foreground">{badge}</p>
        </div>
      </header>

      {/* Media — full bleed; no forced 16:9 crop */}
      {playables.length > 0 ? (
        <section className="flex flex-col gap-3 px-3 py-2">
          {playables.map((m) => {
            const kind = mediaKind(m);
            return (
              <div key={m.id} className="flex flex-col gap-2">
                {kind === 'youtube' && m.external?.id ? (
                  <YouTubeLite
                    videoId={m.external.id}
                    title={item.title}
                    posterUrl={m.posterUrl}
                    playLabel={t('play')}
                    interactive={interactive}
                  />
                ) : kind === 'video' && m.url ? (
                  interactive ? (
                    <video
                      controls
                      playsInline
                      className="w-full bg-black"
                      src={m.url}
                      poster={m.posterUrl ?? undefined}
                      preload="metadata"
                      onPlay={() => onPlayMedia?.(m, 'video')}
                    />
                  ) : (
                    <div className="relative aspect-video w-full overflow-hidden bg-black">
                      {m.posterUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={m.posterUrl}
                          alt={m.altText ?? ''}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full min-h-[10rem] items-center justify-center text-sm text-white/80">
                          {t('play')}
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
                        {m.originalFileName || t('audioTrack')}
                      </p>
                      {interactive && resumeFromSeconds > 0 ? (
                        <p className="text-xs text-muted-foreground">
                          {t('resumeFrom', {
                            time: formatSeconds(resumeFromSeconds),
                          })}
                        </p>
                      ) : null}
                    </div>
                    {interactive ? (
                      <button
                        type="button"
                        className="rounded-md bg-[color:var(--brand-gold)] px-3 py-1.5 text-xs font-medium text-[color:var(--brand-ink)] focus-ring"
                        onClick={() => onPlayMedia?.(m, 'audio')}
                      >
                        {t('play')}
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">{t('play')}</span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ) : coverSrc ? (
        <div
          className={[
            'w-full overflow-hidden bg-surface-muted',
            aspectClass ?? '',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={coverSrc}
            srcSet={coverSrcSet}
            sizes="(max-width: 640px) 100vw, 720px"
            alt={coverMedia?.altText ?? ''}
            loading="lazy"
            decoding="async"
            className={
              aspectClass
                ? 'h-full w-full object-cover'
                : 'h-auto w-full object-contain'
            }
            style={
              aspectClass ? { objectPosition } : undefined
            }
          />
        </div>
      ) : textBg && statusText ? (
        <div
          className="flex aspect-[4/5] w-full items-center justify-center overflow-hidden px-6 text-center"
          style={{ backgroundColor: textBg.color, color: textBg.ink }}
        >
          <p className="line-clamp-8 whitespace-pre-wrap text-lg font-medium leading-snug sm:text-xl">
            {statusText}
          </p>
        </div>
      ) : null}

      {actions ? <div className="px-3 pt-3">{actions}</div> : null}

      {/* Caption / long-form under media */}
      <div className="flex flex-col gap-4 px-3 py-3">
        <div>
          <h1 className="text-base font-semibold leading-snug text-foreground sm:text-lg">
            <span className="font-semibold">{author}</span>
            {item.title ? (
              <>
                {' '}
                <span className="font-medium">{item.title}</span>
              </>
            ) : null}
          </h1>
          {item.summary ? (
            <p className="mt-1 text-sm text-muted-foreground">{item.summary}</p>
          ) : null}
        </div>

        {item.verseText ? (
          <div className="flex flex-col gap-3">
            <blockquote className="rounded-2xl border border-border/70 bg-surface px-4 py-4 font-[family-name:var(--font-scripture)] text-base italic leading-relaxed text-foreground sm:px-5 sm:py-5 sm:text-lg">
              {item.verseText}
              {item.bibleTranslation ? (
                <span className="mt-2 block text-sm not-italic text-muted-foreground sm:mt-3">
                  {item.bibleTranslation}
                </span>
              ) : null}
            </blockquote>
            {verseActions}
          </div>
        ) : null}

        {item.body ? (
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {item.body}
          </div>
        ) : item.bodyPreview ? (
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {item.bodyPreview}
          </div>
        ) : null}

        {(item.scriptureReferences?.length ?? 0) > 0 ? (
          <section>
            <h2 className="text-sm font-medium text-foreground">{t('scripture')}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {item.scriptureReferences!.map((ref) => (
                <li key={ref}>{ref}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {(item.prayerPoints?.length ?? 0) > 0 ? (
          <section>
            <h2 className="text-sm font-medium text-foreground">{t('prayer')}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {item.prayerPoints!.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {(item.reflectionQuestions?.length ?? 0) > 0 ? (
          <section>
            <h2 className="text-sm font-medium text-foreground">{t('reflect')}</h2>
            <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm text-muted-foreground">
              {item.reflectionQuestions!.map((q) => (
                <li key={q}>{q}</li>
              ))}
            </ol>
          </section>
        ) : null}

        {footer}
      </div>
    </article>
  );
}
