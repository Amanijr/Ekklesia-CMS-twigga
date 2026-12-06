'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  Dialog,
  DialogFooter,
  Input,
  Skeleton,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import {
  uploadFile,
  uploadVideoWithPoster,
} from '@/app/(admin)/_lib/media-upload';
import { ComposerPreviewPane } from './composer-preview-pane';
import { VerseCardDesigner } from '../../verse-card/verse-card-designer';
import {
  BuiltinTemplatePickCard,
  BuiltinTemplatePreviewPanel,
  type BuiltinTemplatePreview,
} from '../../template-preview';

type StepId =
  | 'start'
  | 'media'
  | 'words'
  | 'where'
  | 'interactions'
  | 'review';

const STEPS: StepId[] = [
  'start',
  'media',
  'words',
  'where',
  'interactions',
  'review',
];

type ContentType =
  | 'sermon'
  | 'devotional'
  | 'bible_verse'
  | 'pastoral_message'
  | 'prayer_resource'
  | 'bible_study'
  | 'ministry_publication';

const COMPOSER_TYPES: ContentType[] = [
  'sermon',
  'devotional',
  'bible_verse',
  'pastoral_message',
  'prayer_resource',
  'bible_study',
  'ministry_publication',
];

type TemplateAspect = '16:9' | '4:5' | '1:1';

type ComposerState = {
  contentType: ContentType;
  title: string;
  summary: string;
  body: string;
  verseText: string;
  bibleTranslation: string;
  speakerName: string;
  sermonDate: string;
  prayerPoints: string;
  reflectionQuestions: string;
  authoringUnitId: string;
  eventId: string;
  venueId: string;
  aspect: TemplateAspect;
  fieldPrompts: string[];
  preferMinistryAuthor: boolean;
  suggestEventLink: boolean;
  suggestCarousel: boolean;
  showInHome: boolean;
  showInSpiritualGrowth: boolean;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  shareEnabled: boolean;
  primaryLanguage: 'en' | 'sw';
  addSw: boolean;
  swTitle: string;
  swSummary: string;
  swBody: string;
  swVerseText: string;
  youtubeUrl: string;
  mediaAssetIds: string[];
  coverMediaId: string;
  altByAsset: Record<string, string>;
};

const EMPTY: ComposerState = {
  contentType: 'sermon',
  title: '',
  summary: '',
  body: '',
  verseText: '',
  bibleTranslation: '',
  speakerName: '',
  sermonDate: '',
  prayerPoints: '',
  reflectionQuestions: '',
  authoringUnitId: '',
  eventId: '',
  venueId: '',
  aspect: '16:9',
  fieldPrompts: [],
  preferMinistryAuthor: false,
  suggestEventLink: false,
  suggestCarousel: false,
  showInHome: true,
  showInSpiritualGrowth: true,
  reactionsEnabled: true,
  commentsEnabled: true,
  repliesEnabled: true,
  shareEnabled: true,
  primaryLanguage: 'en',
  addSw: false,
  swTitle: '',
  swSummary: '',
  swBody: '',
  swVerseText: '',
  youtubeUrl: '',
  mediaAssetIds: [],
  coverMediaId: '',
  altByAsset: {},
};

function listToLines(values: unknown): string {
  if (!Array.isArray(values)) return '';
  return values.map((v) => String(v)).join('\n');
}

function linesToList(text: string): string[] | undefined {
  const items = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length ? items : undefined;
}

function aspectForType(type: string): TemplateAspect {
  if (type === 'bible_verse') return '1:1';
  if (
    type === 'devotional' ||
    type === 'prayer_resource' ||
    type === 'bible_study'
  ) {
    return '4:5';
  }
  return '16:9';
}

function TemplateThumb({
  aspect,
  label,
}: {
  aspect: string;
  label: string;
}): React.ReactElement {
  const ratio =
    aspect === '1:1' ? '1 / 1' : aspect === '4:5' ? '4 / 5' : '16 / 9';
  return (
    <span
      className="flex w-14 shrink-0 items-center justify-center rounded-md border border-border/60 bg-[color:var(--brand-forest)]/10 text-[10px] font-medium text-[color:var(--brand-forest)]"
      style={{ aspectRatio: ratio }}
      aria-hidden
    >
      {label}
    </span>
  );
}

type PreflightWarning = { code: string; field: string; message: string };

function offlineKey(id: string): string {
  return `ekklesia.composer.draft.${id}`;
}

export function PastoralComposerClient({
  contentId,
}: {
  contentId: string;
}): React.ReactElement {
  const t = useTranslations('PastoralComposer');
  const tp = useTranslations('AdminPastoral');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { push } = useToast();
  const isNew = contentId === 'new';
  const [step, setStep] = useState<StepId>('start');
  const [form, setForm] = useState<ComposerState>(EMPTY);
  const [realId, setRealId] = useState<string | null>(isNew ? null : contentId);
  const [loading, setLoading] = useState(!isNew);
  const [saving, setSaving] = useState(false);
  const [savedAgo, setSavedAgo] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [previewRevision, setPreviewRevision] = useState(0);
  const [reach, setReach] = useState<number | null>(null);
  const [warnings, setWarnings] = useState<PreflightWarning[]>([]);
  const [venues, setVenues] = useState<Array<{ id: string; name: string }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; title: string }>>([]);
  const [units, setUnits] = useState<Array<{ id: string; name: string }>>([]);
  const queryTemplateApplied = useRef(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [notifyOnPublish, setNotifyOnPublish] = useState(true);
  const [contentStatus, setContentStatus] = useState<string | null>(null);
  const [requestChangeOpen, setRequestChangeOpen] = useState(false);
  const [versions, setVersions] = useState<
    Array<{ id: string; versionNo: number; createdAt: string }>
  >([]);
  const [diffFields, setDiffFields] = useState<
    Array<{ field: string; before: unknown; after: unknown }>
  >([]);
  const [diffA, setDiffA] = useState('');
  const [diffB, setDiffB] = useState('');
  const [restoreVersionId, setRestoreVersionId] = useState('');
  const [templateTab, setTemplateTab] = useState<'builtin' | 'church'>(
    'builtin',
  );
  const [builtins, setBuiltins] = useState<BuiltinTemplatePreview[]>([]);
  const [selectedBuiltinId, setSelectedBuiltinId] = useState<string | null>(
    null,
  );
  const [churchTemplates, setChurchTemplates] = useState<
    Array<{
      id: string;
      name: string;
      contentType: string;
      payload: Record<string, unknown>;
    }>
  >([]);
  const [verseCardOpen, setVerseCardOpen] = useState(false);
  const [saveTemplateOpen, setSaveTemplateOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const debounceRef = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isLive =
    contentStatus === 'published' || contentStatus === 'scheduled';

  const patch = useCallback((partial: Partial<ComposerState>) => {
    setForm((prev) => ({ ...prev, ...partial }));
    setDirty(true);
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  useEffect(() => {
    void (async () => {
      try {
        const [v, e, u, templates] = await Promise.all([
          apiFetch<{ data: Array<{ id: string; name: string }> }>(
            '/api/v1/church/venues?activeOnly=true',
          ).catch(() => ({ data: [] })),
          apiFetch<{ data: Array<{ id: string; title: string }> }>(
            '/api/v1/events?limit=50',
          ).catch(() => ({ data: [] })),
          apiFetch<{ data: Array<{ id: string; name: string }> }>(
            '/api/v1/organisational-units?limit=100',
          ).catch(() => ({ data: [] })),
          apiFetch<{
            data: Array<{
              id: string;
              name: string;
              contentType: string;
              payload: Record<string, unknown>;
            }>;
            meta: {
              builtins: BuiltinTemplatePreview[];
            };
          }>('/api/v1/pastoral/templates?limit=50').catch(() => ({
            data: [],
            meta: { builtins: [] },
          })),
        ]);
        setVenues(v.data ?? []);
        setEvents(e.data ?? []);
        setUnits(u.data ?? []);
        setChurchTemplates(templates.data ?? []);
        const nextBuiltins = templates.meta?.builtins ?? [];
        setBuiltins(nextBuiltins);
        setSelectedBuiltinId((prev) => prev ?? nextBuiltins[0]?.id ?? null);
      } catch {
        /* pickers degrade */
      }
    })();
  }, []);

  const selectedBuiltin =
    builtins.find((item) => item.id === selectedBuiltinId) ??
    builtins[0] ??
    null;

  const applyBuiltin = async (id: string): Promise<void> => {
    try {
      const applied = await apiFetch<{
        contentType: ContentType;
        title: string;
        summary: string;
        body: string;
        verseText: string;
        speakerName: string;
        sermonDate: string;
        prayerPoints: string[];
        reflectionQuestions: string[];
        showInHome: boolean;
        showInSpiritualGrowth: boolean;
        reactionsEnabled: boolean;
        commentsEnabled: boolean;
        repliesEnabled: boolean;
        shareEnabled: boolean;
        aspect: TemplateAspect;
        fieldPrompts: string[];
        suggestVerseCard: boolean;
        preferMinistryAuthor: boolean;
        suggestEventLink: boolean;
        suggestCarousel: boolean;
      }>(`/api/v1/pastoral/templates/builtins/${id}/apply`);
      patch({
        contentType: applied.contentType,
        title: applied.title,
        summary: applied.summary,
        body: applied.body,
        verseText: applied.verseText,
        speakerName: applied.speakerName,
        sermonDate: applied.sermonDate,
        prayerPoints: listToLines(applied.prayerPoints),
        reflectionQuestions: listToLines(applied.reflectionQuestions),
        showInHome: applied.showInHome,
        showInSpiritualGrowth: applied.showInSpiritualGrowth,
        reactionsEnabled: applied.reactionsEnabled,
        commentsEnabled: applied.commentsEnabled,
        repliesEnabled: applied.repliesEnabled,
        shareEnabled: applied.shareEnabled,
        aspect: applied.aspect,
        fieldPrompts: applied.fieldPrompts ?? [],
        preferMinistryAuthor: applied.preferMinistryAuthor,
        suggestEventLink: applied.suggestEventLink,
        suggestCarousel: applied.suggestCarousel,
      });
      setStep('media');
      if (applied.suggestVerseCard) setVerseCardOpen(true);
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('loadFailed'),
      });
    }
  };

  const applyChurchTemplate = (row: {
    contentType: string;
    payload: Record<string, unknown>;
  }): void => {
    const p = row.payload;
    const type = (row.contentType as ContentType) || 'sermon';
    patch({
      contentType: type,
      title: String(p.title ?? ''),
      summary: String(p.summary ?? ''),
      body: String(p.body ?? ''),
      verseText: String(p.verseText ?? ''),
      bibleTranslation: String(p.bibleTranslation ?? ''),
      speakerName: String(p.speakerName ?? ''),
      sermonDate: String(p.sermonDate ?? ''),
      prayerPoints: listToLines(p.prayerPoints),
      reflectionQuestions: listToLines(p.reflectionQuestions),
      showInHome: Boolean(p.showInHome ?? true),
      showInSpiritualGrowth: Boolean(p.showInSpiritualGrowth ?? true),
      reactionsEnabled: Boolean(p.reactionsEnabled ?? true),
      commentsEnabled: Boolean(p.commentsEnabled ?? true),
      repliesEnabled: Boolean(p.repliesEnabled ?? true),
      shareEnabled: Boolean(p.shareEnabled ?? true),
      coverMediaId: String(p.coverMediaId ?? ''),
      aspect: aspectForType(type),
      fieldPrompts: [],
      preferMinistryAuthor: false,
      suggestEventLink: Boolean(p.eventId),
      suggestCarousel: false,
    });
    setStep('media');
    if (type === 'bible_verse') setVerseCardOpen(true);
  };

  // Apply ?builtin= / ?churchTemplate= from Templates → Use
  useEffect(() => {
    if (!isNew || queryTemplateApplied.current) return;
    const builtin = searchParams.get('builtin')?.trim();
    if (builtin) {
      queryTemplateApplied.current = true;
      void (async () => {
        await applyBuiltin(builtin);
        router.replace('/admin/pastoral/compose/new', { scroll: false });
      })();
      return;
    }
    const churchId = searchParams.get('churchTemplate')?.trim();
    if (!churchId) return;
    if (churchTemplates.length === 0) return;
    const row = churchTemplates.find((item) => item.id === churchId);
    queryTemplateApplied.current = true;
    if (row) applyChurchTemplate(row);
    router.replace('/admin/pastoral/compose/new', { scroll: false });
    // applyBuiltin/applyChurchTemplate intentionally omitted — run once per query
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNew, searchParams, churchTemplates, router]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      if (isNew) {
        if (
          searchParams.get('builtin')?.trim() ||
          searchParams.get('churchTemplate')?.trim()
        ) {
          return;
        }
        try {
          const raw = window.localStorage.getItem(offlineKey('new'));
          if (raw && !cancelled) {
            const parsed = JSON.parse(raw) as ComposerState;
            setForm({ ...EMPTY, ...parsed });
            setDirty(true);
          }
        } catch {
          /* ignore */
        }
        return;
      }
      setLoading(true);
      try {
        const row = await apiFetch<Record<string, unknown>>(
          `/api/v1/pastoral/contents/${contentId}`,
        );
        if (cancelled) return;
        const translations = row.translations as
          | { sw?: { title?: string; summary?: string; body?: string; verseText?: string } }
          | undefined;
        const sw = translations?.sw;
        const mediaItems = Array.isArray(row.media)
          ? (row.media as Array<{
              mediaAssetId?: string | null;
              altText?: string | null;
              external?: { url?: string | null } | null;
            }>)
          : [];
        const youtube = mediaItems.find((m) => m.external?.url)?.external?.url;
        const altByAsset: Record<string, string> = {};
        for (const m of mediaItems) {
          if (m.mediaAssetId && m.altText) altByAsset[m.mediaAssetId] = m.altText;
        }
        const loadedType = (row.contentType as ContentType) || 'sermon';
        setForm({
          ...EMPTY,
          contentType: loadedType,
          title: String(row.title ?? ''),
          summary: String(row.summary ?? ''),
          body: String(row.body ?? ''),
          verseText: String(row.verseText ?? ''),
          bibleTranslation: String(row.bibleTranslation ?? ''),
          speakerName: String(row.speakerName ?? ''),
          sermonDate: String(row.sermonDate ?? ''),
          prayerPoints: listToLines(row.prayerPoints),
          reflectionQuestions: listToLines(row.reflectionQuestions),
          authoringUnitId: String(
            row.authoringUnitId ?? row.organisationalUnitId ?? '',
          ),
          eventId: String(row.eventId ?? ''),
          venueId: String(row.venueId ?? ''),
          aspect: aspectForType(loadedType),
          showInHome: Boolean(row.showInHome ?? true),
          showInSpiritualGrowth: Boolean(row.showInSpiritualGrowth ?? true),
          reactionsEnabled: Boolean(row.reactionsEnabled ?? true),
          commentsEnabled: Boolean(row.commentsEnabled ?? true),
          repliesEnabled: Boolean(row.repliesEnabled ?? true),
          shareEnabled: Boolean(row.shareEnabled ?? true),
          primaryLanguage: (row.primaryLanguage as 'en' | 'sw') || 'en',
          addSw: Boolean(sw?.title),
          swTitle: String(sw?.title ?? ''),
          swSummary: String(sw?.summary ?? ''),
          swBody: String(sw?.body ?? ''),
          swVerseText: String(sw?.verseText ?? ''),
          youtubeUrl: String(youtube ?? ''),
          coverMediaId: String(row.coverMediaId ?? ''),
          mediaAssetIds: mediaItems
            .map((m) => m.mediaAssetId)
            .filter((id): id is string => Boolean(id)),
          altByAsset,
        });
        setContentStatus(String(row.status ?? ''));
        setRealId(contentId);
        try {
          const ver = await apiFetch<
            | Array<{ id: string; versionNo: number; createdAt: string }>
            | {
                data: Array<{
                  id: string;
                  versionNo: number;
                  createdAt: string;
                }>;
              }
          >(`/api/v1/pastoral/contents/${contentId}/versions`);
          if (!cancelled) {
            setVersions(Array.isArray(ver) ? ver : (ver.data ?? []));
          }
        } catch {
          /* versions optional */
        }
      } catch (err) {
        push({
          tone: 'danger',
          message:
            err instanceof ApiError ? err.message : t('loadFailed'),
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [contentId, isNew, push, t]);

  const buildBody = useCallback(() => {
    const media: Array<Record<string, unknown>> = form.mediaAssetIds.map(
      (id, i) => ({
        mediaAssetId: id,
        role:
          id === form.coverMediaId || (i === 0 && !form.coverMediaId)
            ? 'cover'
            : 'attachment',
        sortOrder: i,
        altText: form.altByAsset[id] || undefined,
      }),
    );
    if (form.youtubeUrl.trim()) {
      media.push({
        role: 'video',
        sortOrder: media.length,
        external: { url: form.youtubeUrl.trim() },
      });
    }
    return {
      contentType: form.contentType,
      title: form.title.trim() || t('untitled'),
      summary: form.summary.trim() || undefined,
      body: form.body.trim() || undefined,
      verseText: form.verseText.trim() || undefined,
      bibleTranslation: form.bibleTranslation.trim() || undefined,
      speakerName: form.speakerName.trim() || undefined,
      sermonDate: form.sermonDate || undefined,
      prayerPoints: linesToList(form.prayerPoints),
      reflectionQuestions: linesToList(form.reflectionQuestions),
      authoringUnitId: form.authoringUnitId || null,
      eventId: form.eventId || null,
      venueId: form.venueId || null,
      shareEnabled: form.shareEnabled,
      primaryLanguage: form.primaryLanguage,
      showInHome: form.showInHome,
      showInSpiritualGrowth: form.showInSpiritualGrowth,
      reactionsEnabled: form.reactionsEnabled,
      commentsEnabled: form.commentsEnabled,
      repliesEnabled: form.repliesEnabled,
      coverMediaId: form.coverMediaId || form.mediaAssetIds[0] || undefined,
      audiences: form.authoringUnitId
        ? [
            {
              audienceType: 'organisational_unit' as const,
              organisationalUnitId: form.authoringUnitId,
            },
          ]
        : [{ audienceType: 'all_members' as const }],
      media: media.length
        ? media.map((m, i) =>
            i === 0 ? { ...m, aspect: form.aspect } : m,
          )
        : undefined,
      translations: form.addSw
        ? {
            sw: {
              title: form.swTitle.trim() || form.title.trim() || t('untitled'),
              summary: form.swSummary.trim() || undefined,
              body: form.swBody.trim() || undefined,
              verseText: form.swVerseText.trim() || undefined,
            },
          }
        : undefined,
    };
  }, [form, t]);

  const saveDraft = useCallback(async (): Promise<string | null> => {
    if (!form.title.trim() && form.mediaAssetIds.length === 0 && !form.body.trim()) {
      return realId;
    }
    setSaving(true);
    try {
      const body = buildBody();
      let id = realId;
      if (!id) {
        const created = await apiFetch<{ id: string }>(
          '/api/v1/pastoral/contents',
          { method: 'POST', json: body },
        );
        id = created.id;
        setRealId(id);
        router.replace(`/admin/pastoral/compose/${id}`);
        try {
          window.localStorage.removeItem(offlineKey('new'));
        } catch {
          /* ignore */
        }
      } else if (isLive) {
        await apiFetch(`/api/v1/pastoral/contents/${id}/live`, {
          method: 'PATCH',
          json: body,
        });
        push({ tone: 'success', message: tp('liveEditSaved') });
      } else {
        await apiFetch(`/api/v1/pastoral/contents/${id}`, {
          method: 'PATCH',
          json: body,
        });
      }
      setDirty(false);
      setSavedAgo(t('savedJustNow'));
      setPreviewRevision((n) => n + 1);
      try {
        window.localStorage.setItem(offlineKey(id), JSON.stringify(form));
      } catch {
        /* ignore */
      }
      return id;
    } catch (err) {
      try {
        window.localStorage.setItem(
          offlineKey(realId ?? 'new'),
          JSON.stringify(form),
        );
      } catch {
        /* ignore */
      }
      if (
        err instanceof ApiError &&
        err.status === 409 &&
        err.code === 'requires_approval'
      ) {
        setRequestChangeOpen(true);
        push({
          tone: 'danger',
          message: tp('liveEditRequiresApproval'),
        });
      } else {
        push({
          tone: 'danger',
          message: err instanceof ApiError ? err.message : t('saveFailed'),
        });
      }
      return null;
    } finally {
      setSaving(false);
    }
  }, [buildBody, form, isLive, push, realId, router, t, tp]);

  useEffect(() => {
    // Live posts require an explicit save — never autosave to /live.
    if (!dirty || isLive) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      void saveDraft();
    }, 1500);
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [dirty, form, isLive, saveDraft]);

  useEffect(() => {
    if (step !== 'review' || !realId) return;
    let cancelled = false;
    const run = async () => {
      await Promise.resolve();
      if (cancelled) return;
      try {
        const [r, p] = await Promise.all([
          apiFetch<{ estimatedMembers: number }>(
            `/api/v1/pastoral/contents/${realId}/reach`,
          ),
          apiFetch<{ warnings: PreflightWarning[] }>(
            `/api/v1/pastoral/contents/${realId}/preflight`,
            { method: 'POST' },
          ),
        ]);
        if (cancelled) return;
        setReach(r.estimatedMembers);
        setWarnings(p.warnings ?? []);
      } catch {
        /* review degrades */
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [step, realId]);

  const onUploadFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files).slice(0, 10)) {
      try {
        if (file.type.startsWith('video/')) {
          const packed = await uploadVideoWithPoster(file);
          patch({
            mediaAssetIds: [...form.mediaAssetIds, packed.video.id],
            coverMediaId: form.coverMediaId || packed.poster.id,
          });
        } else {
          const uploaded = await uploadFile(file);
          patch({
            mediaAssetIds: [...form.mediaAssetIds, uploaded.id],
            coverMediaId: form.coverMediaId || uploaded.id,
          });
        }
      } catch (err) {
        push({
          tone: 'danger',
          message: err instanceof ApiError ? err.message : tp('uploadFailed'),
        });
      }
    }
  };

  const publishOrSubmit = async (mode: 'publish' | 'submit') => {
    const id = await saveDraft();
    if (!id) return;
    try {
      if (mode === 'publish') {
        await apiFetch(`/api/v1/pastoral/contents/${id}/publish`, {
          method: 'POST',
          json: {},
        });
        push({ tone: 'success', message: t('published') });
      } else {
        await apiFetch(`/api/v1/pastoral/contents/${id}/submit`, {
          method: 'POST',
          json: {},
        });
        push({ tone: 'success', message: t('submitted') });
      }
      setConfirmOpen(false);
      setDirty(false);
      router.push('/admin/pastoral');
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('publishFailed'),
      });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4">
        <Skeleton size="heading" className="w-48" />
        <Skeleton size="block" className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 pb-28 pt-4 px-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <Link
            href="/admin/pastoral"
            className="text-sm text-muted-foreground hover:text-foreground focus-ring rounded-sm"
          >
            {t('backStudio')}
          </Link>
          <h1 className="mt-1 text-xl font-semibold text-foreground">
            {t('title')}
          </h1>
          <p className="text-xs text-muted-foreground">
            {saving
              ? t('saving')
              : savedAgo
                ? savedAgo
                : dirty
                  ? t('unsaved')
                  : t('idle')}
          </p>
        </div>
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[12rem_minmax(0,1fr)_16rem] xl:grid-cols-[14rem_minmax(0,1fr)_18rem]">
        <nav className="flex flex-col gap-1" aria-label={t('stepsAria')}>
          {STEPS.map((id) => (
            <button
              key={id}
              type="button"
              className={[
                'rounded-lg px-3 py-2 text-left text-sm focus-ring',
                step === id
                  ? 'bg-[color:var(--brand-gold)] text-[color:var(--brand-ink)]'
                  : 'text-muted-foreground hover:bg-surface-muted',
              ].join(' ')}
              onClick={() => setStep(id)}
            >
              {t(`step.${id}`)}
            </button>
          ))}
        </nav>

        <section className="min-w-0 overflow-hidden rounded-2xl border border-border/70 bg-surface p-4">
          {step === 'start' ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-muted-foreground">{t('startLede')}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={templateTab === 'builtin' ? 'primary' : 'secondary'}
                  aria-pressed={templateTab === 'builtin'}
                  onClick={() => setTemplateTab('builtin')}
                >
                  {tp('templatesBuiltin')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={templateTab === 'church' ? 'primary' : 'secondary'}
                  aria-pressed={templateTab === 'church'}
                  onClick={() => setTemplateTab('church')}
                >
                  {tp('templatesOurs')}
                </Button>
              </div>
              {templateTab === 'builtin' ? (
                <div className="flex min-w-0 flex-col gap-4 overflow-hidden">
                  <p className="text-sm text-muted-foreground">
                    {tp('templatesPreviewHint')}
                  </p>
                  <ul className="flex min-w-0 flex-col gap-2">
                    {builtins.map((item) => (
                      <li key={item.id} className="min-w-0">
                        <BuiltinTemplatePickCard
                          template={item}
                          selected={selectedBuiltin?.id === item.id}
                          onSelect={() => setSelectedBuiltinId(item.id)}
                        />
                      </li>
                    ))}
                  </ul>
                  {selectedBuiltin ? (
                    <BuiltinTemplatePreviewPanel
                      compact
                      template={selectedBuiltin}
                      useLabel={tp('templatesUse')}
                      onUse={() => void applyBuiltin(selectedBuiltin.id)}
                    />
                  ) : null}
                </div>
              ) : (
                <ul className="grid gap-2 sm:grid-cols-2">
                  {churchTemplates.length === 0 ? (
                    <li className="text-sm text-muted-foreground">
                      {tp('templatesEmpty')}
                    </li>
                  ) : (
                    churchTemplates.map((item) => {
                      const aspect = aspectForType(item.contentType);
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            className="flex h-full w-full items-start gap-3 rounded-xl border border-border/70 bg-background p-3 text-left focus-ring hover:border-[color:var(--brand-gold)]"
                            onClick={() => applyChurchTemplate(item)}
                          >
                            <TemplateThumb aspect={aspect} label={aspect} />
                            <span className="flex min-w-0 flex-col gap-1">
                              <span className="text-sm font-medium text-foreground">
                                {item.name}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                {item.contentType}
                              </span>
                            </span>
                          </button>
                        </li>
                      );
                    })
                  )}
                </ul>
              )}
              <label className="text-sm font-medium">
                {t('contentType')}
                <select
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2"
                  value={form.contentType}
                  onChange={(e) =>
                    patch({ contentType: e.target.value as ContentType })
                  }
                >
                  {COMPOSER_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {tp(`types.${type}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="button" onClick={() => setStep('media')}>
                {t('continueMedia')}
              </Button>
            </div>
          ) : null}

          {step === 'media' ? (
            <div className="flex flex-col gap-4">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                multiple
                className="hidden"
                onChange={(e) => void onUploadFiles(e.target.files)}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => fileRef.current?.click()}
                >
                  {t('uploadMedia')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setVerseCardOpen(true)}
                >
                  {tp('verseCardOpen')}
                </Button>
              </div>
              {form.suggestCarousel ? (
                <p className="rounded-lg border border-[color:var(--brand-gold)]/40 bg-[color:var(--brand-gold)]/10 px-3 py-2 text-sm text-foreground">
                  {tp('templateHintCarousel')}
                </p>
              ) : null}
              {verseCardOpen ? (
                <VerseCardDesigner
                  initialVerse={form.verseText}
                  initialReference={form.title}
                  initialTranslation={form.bibleTranslation}
                  onClose={() => setVerseCardOpen(false)}
                  onExported={({ mediaAssetId, altText }) => {
                    patch({
                      mediaAssetIds: form.mediaAssetIds.includes(mediaAssetId)
                        ? form.mediaAssetIds
                        : [...form.mediaAssetIds, mediaAssetId],
                      coverMediaId: mediaAssetId,
                      altByAsset: {
                        ...form.altByAsset,
                        [mediaAssetId]: altText,
                      },
                    });
                    setVerseCardOpen(false);
                  }}
                />
              ) : null}
              <label className="text-sm font-medium">
                {t('youtubeUrl')}
                <Input
                  className="mt-1"
                  value={form.youtubeUrl}
                  onChange={(e) => patch({ youtubeUrl: e.target.value })}
                  placeholder="https://youtube.com/…"
                />
              </label>
              <ul className="flex flex-col gap-2">
                {form.mediaAssetIds.map((id, index) => (
                  <li
                    key={id}
                    className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 px-3 py-2"
                  >
                    <span className="text-xs text-muted-foreground">
                      #{index + 1}
                    </span>
                    <Input
                      value={form.altByAsset[id] ?? ''}
                      placeholder={t('altText')}
                      onChange={(e) =>
                        patch({
                          altByAsset: {
                            ...form.altByAsset,
                            [id]: e.target.value,
                          },
                        })
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={index === 0}
                      onClick={() => {
                        const next = [...form.mediaAssetIds];
                        const tmp = next[index - 1]!;
                        next[index - 1] = next[index]!;
                        next[index] = tmp;
                        patch({ mediaAssetIds: next });
                      }}
                    >
                      ↑
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={index === form.mediaAssetIds.length - 1}
                      onClick={() => {
                        const next = [...form.mediaAssetIds];
                        const tmp = next[index + 1]!;
                        next[index + 1] = next[index]!;
                        next[index] = tmp;
                        patch({ mediaAssetIds: next });
                      }}
                    >
                      ↓
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {step === 'words' ? (
            <div className="flex flex-col gap-3">
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={!form.addSw || form.primaryLanguage === 'en' ? 'primary' : 'secondary'}
                  onClick={() => patch({ primaryLanguage: 'en' })}
                >
                  English
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={form.addSw ? 'primary' : 'secondary'}
                  onClick={() => patch({ addSw: true })}
                >
                  {t('addSwahili')}
                </Button>
              </div>
              <label className="text-sm font-medium">
                {t('titleField')}
                <Input
                  className="mt-1"
                  value={form.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  maxLength={200}
                />
                <span className="text-xs text-muted-foreground">
                  {form.title.length}/80 {t('cardHint')}
                </span>
              </label>
              <label className="text-sm font-medium">
                {t('summaryField')}
                <Textarea
                  className="mt-1"
                  rows={2}
                  value={form.summary}
                  onChange={(e) => patch({ summary: e.target.value })}
                />
              </label>
              {form.fieldPrompts.length > 0 ? (
                <p className="text-xs text-muted-foreground">
                  {tp('templateFieldPrompts')}:{' '}
                  {form.fieldPrompts
                    .map((key) => {
                      try {
                        return tp(key as never);
                      } catch {
                        return key;
                      }
                    })
                    .join(' · ')}
                </p>
              ) : null}
              {form.contentType === 'bible_verse' ? (
                <>
                  <label className="text-sm font-medium">
                    {t('verseField')}
                    <Textarea
                      className="mt-1"
                      rows={4}
                      value={form.verseText}
                      onChange={(e) => patch({ verseText: e.target.value })}
                    />
                  </label>
                  <label className="text-sm font-medium">
                    {tp('bibleTranslation')}
                    <Input
                      className="mt-1"
                      value={form.bibleTranslation}
                      onChange={(e) =>
                        patch({ bibleTranslation: e.target.value })
                      }
                      placeholder="NIV, ESV…"
                    />
                  </label>
                </>
              ) : (
                <label className="text-sm font-medium">
                  {t('bodyField')}
                  <Textarea
                    className="mt-1"
                    rows={8}
                    value={form.body}
                    onChange={(e) => patch({ body: e.target.value })}
                  />
                </label>
              )}
              {form.contentType === 'sermon' ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm font-medium">
                    {tp('speakerName')}
                    <Input
                      className="mt-1"
                      value={form.speakerName}
                      onChange={(e) => patch({ speakerName: e.target.value })}
                    />
                  </label>
                  <label className="text-sm font-medium">
                    {tp('sermonDate')}
                    <Input
                      className="mt-1"
                      type="date"
                      value={form.sermonDate}
                      onChange={(e) => patch({ sermonDate: e.target.value })}
                    />
                  </label>
                </div>
              ) : null}
              {form.contentType === 'prayer_resource' ||
              form.fieldPrompts.includes('prayerPoints') ? (
                <label className="text-sm font-medium">
                  {tp('prayerPoints')}
                  <Textarea
                    className="mt-1"
                    rows={4}
                    value={form.prayerPoints}
                    onChange={(e) => patch({ prayerPoints: e.target.value })}
                    placeholder={tp('onePerLine')}
                  />
                </label>
              ) : null}
              {form.contentType === 'bible_study' ||
              form.fieldPrompts.includes('reflectionQuestions') ? (
                <label className="text-sm font-medium">
                  {tp('reflectionQuestions')}
                  <Textarea
                    className="mt-1"
                    rows={4}
                    value={form.reflectionQuestions}
                    onChange={(e) =>
                      patch({ reflectionQuestions: e.target.value })
                    }
                    placeholder={tp('onePerLine')}
                  />
                </label>
              ) : null}
              {form.addSw ? (
                <div className="mt-2 flex flex-col gap-3 border-t border-border/60 pt-3">
                  <p className="text-sm font-medium">{t('swahiliVersion')}</p>
                  <Input
                    value={form.swTitle}
                    placeholder={t('titleField')}
                    onChange={(e) => patch({ swTitle: e.target.value })}
                  />
                  <Textarea
                    rows={2}
                    value={form.swSummary}
                    placeholder={t('summaryField')}
                    onChange={(e) => patch({ swSummary: e.target.value })}
                  />
                  <Textarea
                    rows={6}
                    value={form.swBody || form.swVerseText}
                    placeholder={t('bodyField')}
                    onChange={(e) =>
                      form.contentType === 'bible_verse'
                        ? patch({ swVerseText: e.target.value })
                        : patch({ swBody: e.target.value })
                    }
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 'where' ? (
            <div className="flex flex-col gap-3">
              <label className="text-sm font-medium">
                {t('postAs')}
                <select
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2"
                  value={form.authoringUnitId}
                  onChange={(e) => patch({ authoringUnitId: e.target.value })}
                >
                  <option value="">{t('postAsChurch')}</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </label>
              {form.preferMinistryAuthor && !form.authoringUnitId ? (
                <p className="text-sm text-[color:var(--brand-forest)]">
                  {tp('templateHintMinistryAuthor')}
                </p>
              ) : null}
              {form.suggestEventLink && !form.eventId ? (
                <p className="text-sm text-[color:var(--brand-forest)]">
                  {tp('templateHintEventLink')}
                </p>
              ) : null}
              <fieldset className="flex flex-col gap-2">
                <legend className="text-sm font-medium">{t('surfaces')}</legend>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.showInHome}
                    onChange={(e) => patch({ showInHome: e.target.checked })}
                  />
                  {t('surfaceHome')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.showInSpiritualGrowth}
                    onChange={(e) =>
                      patch({ showInSpiritualGrowth: e.target.checked })
                    }
                  />
                  {t('surfaceGrowth')}
                </label>
              </fieldset>
              <label className="text-sm font-medium">
                {t('event')}
                <select
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2"
                  value={form.eventId}
                  onChange={(e) => patch({ eventId: e.target.value })}
                >
                  <option value="">{t('none')}</option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium">
                {t('venue')}
                <select
                  className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2"
                  value={form.venueId}
                  onChange={(e) => patch({ venueId: e.target.value })}
                >
                  <option value="">{t('none')}</option>
                  {venues.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}

          {step === 'interactions' ? (
            <div className="flex flex-col gap-3">
              {(
                [
                  ['reactionsEnabled', 'reactions'],
                  ['commentsEnabled', 'comments'],
                  ['repliesEnabled', 'replies'],
                  ['shareEnabled', 'share'],
                ] as const
              ).map(([key, labelKey]) => (
                <label key={key} className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form[key]}
                    onChange={(e) => patch({ [key]: e.target.checked })}
                  />
                  <span>
                    <span className="font-medium">{t(`toggle.${labelKey}`)}</span>
                    <span className="mt-0.5 block text-muted-foreground">
                      {t(`toggle.${labelKey}Hint`)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          ) : null}

          {step === 'review' ? (
            <div className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                {t('reachLabel', { count: reach ?? '—' })}
              </p>
              {warnings.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('noWarnings')}</p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {warnings.map((w) => (
                    <li
                      key={`${w.code}-${w.field}`}
                      className="rounded-lg border border-border/70 px-3 py-2 text-sm"
                    >
                      <button
                        type="button"
                        className="font-medium text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
                        onClick={() => {
                          if (w.code.includes('media') || w.code.includes('cover') || w.code.includes('alt') || w.code.includes('video') || w.code.includes('aspect') || w.code.includes('image')) {
                            setStep('media');
                          } else if (w.code.includes('translation')) {
                            setStep('words');
                          } else {
                            setStep('words');
                          }
                        }}
                      >
                        {t(`warning.${w.code}`)}
                      </button>
                      <p className="text-muted-foreground">{w.message}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}
        </section>

        <div className="flex flex-col gap-4">
          <ComposerPreviewPane contentId={realId} revision={previewRevision} />
          {realId && versions.length > 0 ? (
            <section className="rounded-xl border border-border/70 bg-surface p-4">
              <h2 className="text-sm font-medium text-foreground">
                {tp('versionsTitle')}
              </h2>
              <ul className="mt-2 max-h-40 space-y-1 overflow-auto text-xs text-muted-foreground">
                {versions.map((v) => (
                  <li key={v.id}>
                    #{v.versionNo} · {new Date(v.createdAt).toLocaleString()}
                  </li>
                ))}
              </ul>
              {versions.length >= 2 ? (
                <div className="mt-3 flex flex-wrap items-end gap-2">
                  <label className="text-xs">
                    A
                    <Input
                      className="mt-1 w-20"
                      value={diffA}
                      onChange={(e) => setDiffA(e.target.value)}
                      placeholder={String(versions[1]?.versionNo ?? 1)}
                    />
                  </label>
                  <label className="text-xs">
                    B
                    <Input
                      className="mt-1 w-20"
                      value={diffB}
                      onChange={(e) => setDiffB(e.target.value)}
                      placeholder={String(versions[0]?.versionNo ?? 2)}
                    />
                  </label>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void (async () => {
                        const a = Number(diffA || versions[1]?.versionNo);
                        const b = Number(diffB || versions[0]?.versionNo);
                        try {
                          const diff = await apiFetch<{
                            fields: Array<{
                              field: string;
                              before: unknown;
                              after: unknown;
                            }>;
                          }>(
                            `/api/v1/pastoral/contents/${realId}/versions/${a}/diff/${b}`,
                          );
                          setDiffFields(diff.fields ?? []);
                        } catch (err) {
                          push({
                            tone: 'danger',
                            message:
                              err instanceof ApiError
                                ? err.message
                                : tp('versionsDiffEmpty'),
                          });
                        }
                      })();
                    }}
                  >
                    {tp('versionsCompare')}
                  </Button>
                  {!isLive ? (
                    <>
                      <label className="text-xs">
                        {tp('versionsRestore')}
                        <select
                          className="mt-1 block w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
                          value={restoreVersionId || versions[0]?.id || ''}
                          onChange={(e) => setRestoreVersionId(e.target.value)}
                        >
                          {versions.map((v) => (
                            <option key={v.id} value={v.id}>
                              #{v.versionNo} ·{' '}
                              {new Date(v.createdAt).toLocaleString()}
                            </option>
                          ))}
                        </select>
                      </label>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const versionId =
                            restoreVersionId || versions[0]?.id;
                          if (!versionId || !realId) return;
                          void (async () => {
                            try {
                              await apiFetch(
                                `/api/v1/pastoral/contents/${realId}/versions/${versionId}/restore`,
                                { method: 'POST' },
                              );
                              push({
                                tone: 'success',
                                message: tp('versionsRestore'),
                              });
                              window.location.reload();
                            } catch (err) {
                              push({
                                tone: 'danger',
                                message:
                                  err instanceof ApiError
                                    ? err.message
                                    : t('saveFailed'),
                              });
                            }
                          })();
                        }}
                      >
                        {tp('versionsRestore')}
                      </Button>
                    </>
                  ) : null}
                </div>
              ) : null}
              {diffFields.length > 0 ? (
                <ul className="mt-3 space-y-2 text-xs">
                  {diffFields.map((f) => (
                    <li
                      key={f.field}
                      className="rounded-md border border-border/60 px-2 py-1"
                    >
                      <p className="font-medium text-foreground">{f.field}</p>
                      <p className="text-muted-foreground">
                        {tp('versionsBefore')}: {JSON.stringify(f.before)}
                      </p>
                      <p className="text-muted-foreground">
                        {tp('versionsAfter')}: {JSON.stringify(f.after)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : realId ? (
            <p className="text-xs text-muted-foreground">{tp('versionsEmpty')}</p>
          ) : null}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-3">
          <Button
            type="button"
            variant={isLive ? 'primary' : 'secondary'}
            loading={saving}
            onClick={() => void saveDraft()}
          >
            {isLive ? tp('saveLiveEdit') : t('saveDraft')}
          </Button>
          {!isLive ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setTemplateName(form.title.trim() || tp('templateUntitled'));
                setSaveTemplateOpen(true);
              }}
            >
              {tp('saveAsTemplate')}
            </Button>
          ) : null}
          {realId && !isLive ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (
                  !window.confirm(
                    tp('deleteContentConfirm', {
                      title: form.title.trim() || t('untitled'),
                    }),
                  )
                ) {
                  return;
                }
                void (async () => {
                  try {
                    await apiFetch(`/api/v1/pastoral/contents/${realId}`, {
                      method: 'DELETE',
                    });
                    push({ tone: 'success', message: tp('contentDeleted') });
                    setDirty(false);
                    router.push('/admin/pastoral');
                  } catch (err) {
                    push({
                      tone: 'danger',
                      message:
                        err instanceof ApiError
                          ? err.message
                          : tp('couldNotDeleteContent'),
                    });
                  }
                })();
              }}
            >
              {tp('delete')}
            </Button>
          ) : null}
          <span className="flex-1" />
          <Button
            type="button"
            variant="secondary"
            disabled={step === 'start'}
            onClick={() =>
              setStep(STEPS[Math.max(0, STEPS.indexOf(step) - 1)]!)
            }
          >
            {t('back')}
          </Button>
          {step !== 'review' ? (
            <Button
              type="button"
              onClick={() =>
                setStep(STEPS[Math.min(STEPS.length - 1, STEPS.indexOf(step) + 1)]!)
              }
            >
              {t('next')}
            </Button>
          ) : (
            <Button type="button" onClick={() => setConfirmOpen(true)}>
              {t('publish')}
            </Button>
          )}
        </div>
      </div>

      {confirmOpen ? (
        <Dialog
          open={confirmOpen}
          onClose={() => setConfirmOpen(false)}
          title={t('confirmTitle')}
          footer={
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => void publishOrSubmit('submit')}
              >
                {t('submit')}
              </Button>
              <Button type="button" onClick={() => void publishOrSubmit('publish')}>
                {t('publish')}
              </Button>
            </DialogFooter>
          }
        >
          <p className="text-sm text-muted-foreground">
            {t('confirmBody', {
              home: form.showInHome ? t('yes') : t('no'),
              growth: form.showInSpiritualGrowth ? t('yes') : t('no'),
              reach: reach ?? '—',
            })}
          </p>
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={notifyOnPublish}
              onChange={(e) => setNotifyOnPublish(e.target.checked)}
            />
            {t('notifyMembers')}
          </label>
        </Dialog>
      ) : null}

      {saveTemplateOpen ? (
        <Dialog
          open={saveTemplateOpen}
          onClose={() => setSaveTemplateOpen(false)}
          title={tp('saveAsTemplate')}
          footer={
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSaveTemplateOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  void (async () => {
                    try {
                      const id = realId ?? (await saveDraft());
                      const body = buildBody() as Record<string, unknown>;
                      const {
                        audiences: _audiences,
                        eventId: _eventId,
                        venueId: _venueId,
                        authoringUnitId: _authoringUnitId,
                        ...payload
                      } = body;
                      void _audiences;
                      void _eventId;
                      void _venueId;
                      void _authoringUnitId;
                      await apiFetch('/api/v1/pastoral/templates?saveAs=1', {
                        method: 'POST',
                        json: id
                          ? { name: templateName.trim(), contentId: id }
                          : {
                              name: templateName.trim(),
                              payload: {
                                ...payload,
                                contentType: form.contentType,
                                title:
                                  form.title.trim() || tp('templateUntitled'),
                              },
                            },
                      });
                      setSaveTemplateOpen(false);
                      push({
                        tone: 'success',
                        message: tp('templateSaved'),
                      });
                      const templates = await apiFetch<{
                        data: typeof churchTemplates;
                      }>('/api/v1/pastoral/templates?limit=50');
                      setChurchTemplates(
                        Array.isArray(templates)
                          ? templates
                          : (templates.data ?? []),
                      );
                    } catch (err) {
                      push({
                        tone: 'danger',
                        message:
                          err instanceof ApiError
                            ? err.message
                            : tp('templateSaveFailed'),
                      });
                    }
                  })();
                }}
              >
                {tp('saveAsTemplate')}
              </Button>
            </DialogFooter>
          }
        >
          <label className="text-sm font-medium">
            {tp('templateName')}
            <Input
              className="mt-1"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
            />
          </label>
        </Dialog>
      ) : null}

      {requestChangeOpen ? (
        <Dialog
          open={requestChangeOpen}
          onClose={() => setRequestChangeOpen(false)}
          title={tp('requestChange')}
          footer={
            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRequestChangeOpen(false)}
              >
                {t('cancel')}
              </Button>
              <Button
                type="button"
                onClick={() => {
                  void (async () => {
                    if (!realId) return;
                    try {
                      await apiFetch(
                        `/api/v1/pastoral/contents/${realId}/unpublish`,
                        { method: 'POST' },
                      );
                      setContentStatus('unpublished');
                      setRequestChangeOpen(false);
                      push({
                        tone: 'success',
                        message: tp('contentUnpublished'),
                      });
                      await apiFetch(`/api/v1/pastoral/contents/${realId}`, {
                        method: 'PATCH',
                        json: buildBody(),
                      });
                      setDirty(false);
                      push({
                        tone: 'success',
                        message: tp('requestChangeHint'),
                      });
                    } catch (err) {
                      push({
                        tone: 'danger',
                        message:
                          err instanceof ApiError
                            ? err.message
                            : tp('couldNotUnpublish'),
                      });
                    }
                  })();
                }}
              >
                {tp('requestChangeUnpublish')}
              </Button>
            </DialogFooter>
          }
        >
          <p className="text-sm text-muted-foreground">
            {tp('requestChangeHint')}
          </p>
        </Dialog>
      ) : null}
    </div>
  );
}
