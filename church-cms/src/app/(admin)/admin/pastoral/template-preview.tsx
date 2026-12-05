'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/app/_ekklesia/ui';
import { cn } from '@/app/_ekklesia/ui/utils';

export type BuiltinTemplatePreview = {
  id: string;
  nameKey: string;
  descriptionKey: string;
  contentType: string;
  aspect?: string | null;
  fieldPrompts?: string[];
  showInHome?: boolean;
  showInSpiritualGrowth?: boolean;
  reactionsEnabled?: boolean;
  commentsEnabled?: boolean;
  repliesEnabled?: boolean;
  shareEnabled?: boolean;
  suggestVerseCard?: boolean;
  preferMinistryAuthor?: boolean;
  suggestEventLink?: boolean;
  suggestCarousel?: boolean;
};

const FIELD_LABEL_KEYS: Record<string, string> = {
  title: 'templateFieldTitle',
  summary: 'templateFieldSummary',
  body: 'templateFieldBody',
  verseText: 'templateFieldVerse',
  bibleTranslation: 'templateFieldTranslation',
  speakerName: 'templateFieldSpeaker',
  sermonDate: 'templateFieldSermonDate',
  prayerPoints: 'templateFieldPrayerPoints',
  reflectionQuestions: 'templateFieldReflection',
  scriptureReferences: 'templateFieldScripture',
  authoringUnitId: 'templateFieldMinistry',
  eventId: 'templateFieldEvent',
};

function aspectRatioCss(aspect: string | null | undefined): string {
  if (aspect === '1:1') return '1 / 1';
  if (aspect === '4:5') return '4 / 5';
  return '16 / 9';
}

function Chip({ children }: { children: React.ReactNode }): React.ReactElement {
  return (
    <span className="rounded-full border border-border/70 bg-surface-muted/60 px-2 py-0.5 text-[0.65rem] font-medium text-foreground">
      {children}
    </span>
  );
}

/** Visual mock of how a built-in template shapes the post. */
export function BuiltinTemplatePreviewPanel({
  template,
  onUse,
  useLabel,
  className,
  compact = false,
}: {
  template: BuiltinTemplatePreview;
  onUse: () => void;
  useLabel: string;
  className?: string;
  /** Stack media + details (for narrow composer center column). */
  compact?: boolean;
}): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const aspect = template.aspect ?? '16:9';
  const prompts = template.fieldPrompts ?? [];

  return (
    <div
      className={cn(
        'flex flex-col gap-4 overflow-hidden rounded-xl border border-border/70 bg-surface p-4',
        !compact && 'sm:flex-row sm:items-start',
        className,
      )}
    >
      <div
        className={cn(
          'w-full shrink-0',
          compact ? 'max-w-[11rem]' : 'mx-auto max-w-[14rem] sm:mx-0',
        )}
      >
        <div
          className="relative overflow-hidden rounded-lg border border-border/60 bg-[color:var(--brand-forest)]/10"
          style={{ aspectRatio: aspectRatioCss(aspect) }}
        >
          <div className="absolute inset-0 flex flex-col justify-between p-3">
            <span className="self-start rounded bg-black/45 px-1.5 py-0.5 text-[0.6rem] font-medium uppercase tracking-wide text-white">
              {aspect}
            </span>
            <div className="space-y-1">
              <div className="h-2 w-2/3 max-w-[70%] rounded bg-white/50" />
              <div className="h-2 w-full rounded bg-white/35" />
              <div className="h-2 w-1/2 max-w-[50%] rounded bg-white/25" />
            </div>
          </div>
          {template.suggestVerseCard ? (
            <span className="absolute right-2 top-2 rounded bg-brand-gold/95 px-1.5 py-0.5 text-[0.55rem] font-semibold uppercase tracking-wide text-foreground">
              {tp('templatePreviewVerseCard')}
            </span>
          ) : null}
          {template.suggestCarousel ? (
            <span className="absolute bottom-2 right-2 flex gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-white" />
              <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
              <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
            </span>
          ) : null}
        </div>
        <p className="mt-2 text-center text-[0.65rem] text-muted-foreground">
          {tp('templatePreviewMediaHint', { aspect })}
        </p>
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            {tp(template.nameKey as never)}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">
            {tp(template.descriptionKey as never)}
          </p>
          <p className="mt-1 text-[0.65rem] uppercase tracking-wide text-muted-foreground">
            {template.contentType}
          </p>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-foreground">
            {tp('templatePreviewAffects')}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {template.showInHome ? (
              <Chip>{tp('templatePreviewHome')}</Chip>
            ) : null}
            {template.showInSpiritualGrowth ? (
              <Chip>{tp('templatePreviewGrowth')}</Chip>
            ) : null}
            {template.reactionsEnabled ? (
              <Chip>{tp('templatePreviewReactions')}</Chip>
            ) : null}
            {template.commentsEnabled ? (
              <Chip>{tp('templatePreviewComments')}</Chip>
            ) : null}
            {template.shareEnabled ? (
              <Chip>{tp('templatePreviewShare')}</Chip>
            ) : null}
            {template.preferMinistryAuthor ? (
              <Chip>{tp('templatePreviewMinistry')}</Chip>
            ) : null}
            {template.suggestEventLink ? (
              <Chip>{tp('templatePreviewEvent')}</Chip>
            ) : null}
            {template.suggestVerseCard ? (
              <Chip>{tp('templatePreviewVerseCard')}</Chip>
            ) : null}
            {template.suggestCarousel ? (
              <Chip>{tp('templatePreviewCarousel')}</Chip>
            ) : null}
          </div>
        </div>

        {prompts.length > 0 ? (
          <div>
            <p className="mb-1.5 text-xs font-medium text-foreground">
              {tp('templatePreviewFields')}
            </p>
            <ul className="flex flex-col gap-1">
              {prompts.map((field) => (
                <li
                  key={field}
                  className="flex items-center gap-2 text-sm text-muted-foreground"
                >
                  <span
                    aria-hidden
                    className="h-1 w-1 shrink-0 rounded-full bg-brand-gold"
                  />
                  {FIELD_LABEL_KEYS[field]
                    ? tp(FIELD_LABEL_KEYS[field] as never)
                    : field}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <Button type="button" variant="gold" onClick={onUse}>
          {useLabel}
        </Button>
      </div>
    </div>
  );
}

/** Compact selectable card in a template gallery. */
export function BuiltinTemplatePickCard({
  template,
  selected,
  onSelect,
}: {
  template: BuiltinTemplatePreview;
  selected: boolean;
  onSelect: () => void;
}): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const aspect = template.aspect ?? '16:9';
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={cn(
        'flex w-full items-start gap-3 rounded-xl border bg-surface p-3 text-left transition-colors focus-ring',
        selected
          ? 'border-[color:var(--brand-gold)] ring-1 ring-[color:var(--brand-gold)]'
          : 'border-border/70 hover:border-[color:var(--brand-gold-soft)]',
      )}
    >
      <span
        className="flex w-12 shrink-0 items-center justify-center rounded-md border border-border/60 bg-[color:var(--brand-forest)]/10 text-[10px] font-medium text-[color:var(--brand-forest)]"
        style={{ aspectRatio: aspectRatioCss(aspect) }}
        aria-hidden
      >
        {aspect}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-foreground">
          {tp(template.nameKey as never)}
        </span>
        <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
          {tp(template.descriptionKey as never)}
        </span>
      </span>
    </button>
  );
}
