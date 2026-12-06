'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  Dialog,
  DialogFooter,
  Field,
  Input,
  Select,
  Textarea,
} from '@/app/_ekklesia/ui';

const CONTENT_TYPES = [
  'devotional',
  'bible_verse',
  'sermon',
  'pastoral_message',
  'prayer_resource',
  'bible_study',
  'ministry_publication',
] as const;

type ContentType = (typeof CONTENT_TYPES)[number];

export interface PastoralContentDetail {
  id: string;
  contentType: string;
  title: string;
  summary: string | null;
  body: string | null;
  bodyFormat: string;
  scriptureReferences: string[];
  reflectionQuestions: string[];
  prayerPoints: string[];
  verseText: string | null;
  bibleTranslation: string | null;
  speakerName: string | null;
  sermonDate: string | null;
  authorLabel: string | null;
  estimatedReadMinutes: number | null;
  durationSeconds: number | null;
  status: string;
  showInHome: boolean;
  showInSpiritualGrowth: boolean;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  updatedAt: string;
  media?: Array<{
    id: string;
    mediaAssetId: string | null;
    role: string;
    posterMediaAssetId?: string | null;
    external?: { provider: string; id: string; url: string | null } | null;
  }>;
}

interface VersionRow {
  id: string;
  versionNo: number;
  createdAt: string;
}

interface EditorForm {
  contentType: ContentType;
  title: string;
  summary: string;
  body: string;
  bodyFormat: 'plain' | 'markdown';
  scriptureReferences: string;
  reflectionQuestions: string;
  prayerPoints: string;
  verseText: string;
  bibleTranslation: string;
  speakerName: string;
  sermonDate: string;
  authorLabel: string;
  estimatedReadMinutes: string;
  durationSeconds: string;
  showInHome: boolean;
  showInSpiritualGrowth: boolean;
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
}

const EMPTY_FORM: EditorForm = {
  contentType: 'devotional',
  title: '',
  summary: '',
  body: '',
  bodyFormat: 'markdown',
  scriptureReferences: '',
  reflectionQuestions: '',
  prayerPoints: '',
  verseText: '',
  bibleTranslation: '',
  speakerName: '',
  sermonDate: '',
  authorLabel: '',
  estimatedReadMinutes: '',
  durationSeconds: '',
  showInHome: true,
  showInSpiritualGrowth: true,
  reactionsEnabled: true,
  commentsEnabled: true,
  repliesEnabled: true,
};

function linesToList(value: string): string[] | undefined {
  const items = value
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
  return items.length > 0 ? items : undefined;
}

function listToLines(value: string[] | null | undefined): string {
  return (value ?? []).join('\n');
}

function formFromContent(content: PastoralContentDetail | null): EditorForm {
  if (!content) return { ...EMPTY_FORM };
  const type = CONTENT_TYPES.includes(content.contentType as ContentType)
    ? (content.contentType as ContentType)
    : 'devotional';
  return {
    contentType: type,
    title: content.title,
    summary: content.summary ?? '',
    body: content.body ?? '',
    bodyFormat: content.bodyFormat === 'plain' ? 'plain' : 'markdown',
    scriptureReferences: listToLines(content.scriptureReferences),
    reflectionQuestions: listToLines(content.reflectionQuestions),
    prayerPoints: listToLines(content.prayerPoints),
    verseText: content.verseText ?? '',
    bibleTranslation: content.bibleTranslation ?? '',
    speakerName: content.speakerName ?? '',
    sermonDate: content.sermonDate ?? '',
    authorLabel: content.authorLabel ?? '',
    estimatedReadMinutes:
      content.estimatedReadMinutes != null
        ? String(content.estimatedReadMinutes)
        : '',
    durationSeconds:
      content.durationSeconds != null ? String(content.durationSeconds) : '',
    showInHome: content.showInHome,
    showInSpiritualGrowth: content.showInSpiritualGrowth,
    reactionsEnabled: content.reactionsEnabled ?? true,
    commentsEnabled: content.commentsEnabled ?? true,
    repliesEnabled: content.repliesEnabled ?? true,
  };
}

function buildPayload(form: EditorForm, includeType: boolean) {
  const estimated = form.estimatedReadMinutes.trim()
    ? Number.parseInt(form.estimatedReadMinutes, 10)
    : undefined;
  const duration = form.durationSeconds.trim()
    ? Number.parseInt(form.durationSeconds, 10)
    : undefined;

  return {
    ...(includeType ? { contentType: form.contentType } : {}),
    title: form.title.trim(),
    summary: form.summary.trim() || undefined,
    body: form.body.trim() || undefined,
    bodyFormat: form.bodyFormat,
    scriptureReferences: linesToList(form.scriptureReferences),
    reflectionQuestions: linesToList(form.reflectionQuestions),
    prayerPoints: linesToList(form.prayerPoints),
    verseText: form.verseText.trim() || undefined,
    bibleTranslation: form.bibleTranslation.trim() || undefined,
    speakerName: form.speakerName.trim() || undefined,
    sermonDate: form.sermonDate.trim() || undefined,
    authorLabel: form.authorLabel.trim() || undefined,
    estimatedReadMinutes:
      estimated != null && Number.isFinite(estimated) ? estimated : undefined,
    durationSeconds:
      duration != null && Number.isFinite(duration) ? duration : undefined,
    showInHome: form.showInHome,
    showInSpiritualGrowth: form.showInSpiritualGrowth,
    reactionsEnabled: form.reactionsEnabled,
    commentsEnabled: form.commentsEnabled,
    repliesEnabled: form.repliesEnabled,
    sourceKind: 'native' as const,
  };
}

interface ContentEditorDialogProps {
  open: boolean;
  contentId: string | null;
  onClose: () => void;
  onSaved: (row: PastoralContentDetail) => void;
}

/**
 * Native create/edit dialog with type-specific fields, live preview,
 * autosave for existing drafts, and revision restore.
 */
export function ContentEditorDialog({
  open,
  contentId,
  onClose,
  onSaved,
}: ContentEditorDialogProps): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const tc = useTranslations('Common');
  const formId = useId();
  const [form, setForm] = useState<EditorForm>(EMPTY_FORM);
  const [content, setContent] = useState<PastoralContentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [autosaving, setAutosaving] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'error'>('idle');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(true);
  const [versions, setVersions] = useState<VersionRow[]>([]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const dirtyRef = useRef(false);
  const formRef = useRef(form);
  const contentIdRef = useRef(contentId);
  formRef.current = form;
  contentIdRef.current = contentId;

  const [resetKey, setResetKey] = useState({ open: false, contentId });
  if (resetKey.open !== open || resetKey.contentId !== contentId) {
    setResetKey({ open, contentId });
    if (open) {
      setFieldErrors({});
      setFormError(null);
      setSubmitting(false);
      setAutosaving(false);
      setSaveState('idle');
      setDirty(false);
      dirtyRef.current = false;
      setVersions([]);
      setVersionsOpen(false);
      if (!contentId) {
        setContent(null);
        setForm({ ...EMPTY_FORM });
        setLoading(false);
      } else {
        setLoading(true);
      }
    }
  }

  useEffect(() => {
    if (!open || !contentId) return;
    let cancelled = false;
    void (async () => {
      try {
        const row = await apiFetch<PastoralContentDetail>(
          `/api/v1/pastoral/contents/${contentId}`,
        );
        if (cancelled) return;
        setContent(row);
        setForm(formFromContent(row));
        setDirty(false);
        dirtyRef.current = false;
      } catch (err) {
        if (cancelled) return;
        setFormError(
          err instanceof Error ? err.message : tp('couldNotLoadContent'),
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, contentId, tp]);

  const loadVersions = useCallback(async () => {
    if (!contentIdRef.current) return;
    try {
      const res = await apiFetch<{ data: VersionRow[] }>(
        `/api/v1/pastoral/contents/${contentIdRef.current}/versions`,
      );
      setVersions(res.data);
    } catch {
      /* non-blocking */
    }
  }, []);

  const patchField = <K extends keyof EditorForm>(
    key: K,
    value: EditorForm[K],
  ): void => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirty(true);
    dirtyRef.current = true;
    setSaveState('idle');
  };

  const persist = useCallback(
    async (mode: 'manual' | 'auto'): Promise<PastoralContentDetail | null> => {
      const current = formRef.current;
      if (!current.title.trim()) {
        if (mode === 'manual') {
          setFieldErrors({ title: tp('titleRequired') });
        }
        return null;
      }
      if (mode === 'manual') {
        setSubmitting(true);
        setFieldErrors({});
        setFormError(null);
      } else {
        setAutosaving(true);
      }

      try {
        let saved: PastoralContentDetail;
        if (contentIdRef.current) {
          saved = await apiFetch<PastoralContentDetail>(
            `/api/v1/pastoral/contents/${contentIdRef.current}`,
            {
              method: 'PATCH',
              json: buildPayload(current, true),
            },
          );
        } else {
          saved = await apiFetch<PastoralContentDetail>(
            '/api/v1/pastoral/contents',
            {
              method: 'POST',
              json: buildPayload(current, true),
            },
          );
          contentIdRef.current = saved.id;
        }
        setContent(saved);
        setDirty(false);
        dirtyRef.current = false;
        setSaveState('saved');
        onSaved(saved);
        if (mode === 'manual') void loadVersions();
        return saved;
      } catch (err) {
        setSaveState('error');
        if (err instanceof ApiError) {
          const problem = err.body as
            | {
                detail?: string;
                errors?: Array<{ field: string; message?: string }>;
              }
            | null;
          if (problem?.errors?.length) {
            const next: Record<string, string> = {};
            for (const d of problem.errors) {
              if (d.field && d.message) next[d.field] = d.message;
            }
            setFieldErrors(next);
          }
          if (mode === 'manual') {
            setFormError(problem?.detail ?? err.message);
          }
        } else if (mode === 'manual') {
          setFormError(
            err instanceof Error ? err.message : tp('couldNotSaveContent'),
          );
        }
        return null;
      } finally {
        setSubmitting(false);
        setAutosaving(false);
      }
    },
    [loadVersions, onSaved, tp],
  );

  // Autosave existing drafts every 1.5s while dirty.
  useEffect(() => {
    if (!open || !contentId || !dirty) return;
    const timer = window.setTimeout(() => {
      if (!dirtyRef.current) return;
      void persist('auto');
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [open, contentId, dirty, form, persist]);

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (submitting || loading) return;
    const saved = await persist('manual');
    if (saved && !contentId) {
      // Stay open after first create so autosave + versions kick in.
    }
  };

  const handleRestore = async (versionId: string): Promise<void> => {
    if (!contentIdRef.current || submitting) return;
    setSubmitting(true);
    setFormError(null);
    try {
      const restored = await apiFetch<PastoralContentDetail>(
        `/api/v1/pastoral/contents/${contentIdRef.current}/versions/${versionId}/restore`,
        { method: 'POST' },
      );
      setContent(restored);
      setForm(formFromContent(restored));
      setDirty(false);
      dirtyRef.current = false;
      setSaveState('saved');
      onSaved(restored);
      await loadVersions();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : tp('couldNotRestoreVersion'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = (): void => {
    if (submitting || autosaving) return;
    onClose();
  };

  const type = form.contentType;
  const showVerse = type === 'bible_verse';
  const showSermon = type === 'sermon';
  const showPrayer = type === 'prayer_resource';
  const showStudy =
    type === 'devotional' ||
    type === 'bible_study' ||
    type === 'pastoral_message' ||
    type === 'ministry_publication';

  const saveLabel =
    autosaving
      ? tp('autosaving')
      : saveState === 'saved' && !dirty
        ? tp('allChangesSaved')
        : dirty
          ? tp('unsavedChanges')
          : contentId
            ? tp('readyToEdit')
            : tp('newDraft');

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={contentId ? tp('editContent') : tp('createContent')}
      description={tp('editorDesc')}
      size="lg"
      footer={
        <DialogFooter className="w-full justify-between sm:justify-between">
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {saveLabel}
          </span>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {contentId ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setVersionsOpen((v) => !v);
                  if (!versionsOpen) void loadVersions();
                }}
              >
                {tp('revisions')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowPreview((v) => !v)}
            >
              {showPreview ? tp('hidePreview') : tp('showPreview')}
            </Button>
            <Button
              variant="secondary"
              onClick={handleClose}
              disabled={submitting || autosaving}
            >
              {tc('close')}
            </Button>
            <Button
              type="submit"
              form={formId}
              loading={submitting}
              disabled={loading}
            >
              {contentId ? tp('save') : tp('createDraft')}
            </Button>
          </div>
        </DialogFooter>
      }
    >
      {loading ? (
        <p className="text-sm text-muted-foreground">{tp('loading')}</p>
      ) : (
        <form
          id={formId}
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="flex flex-col gap-4"
        >
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]"
            >
              {formError}
            </div>
          ) : null}

          <div
            className={
              showPreview
                ? 'grid gap-4 lg:grid-cols-2'
                : 'flex flex-col gap-4'
            }
          >
            <div className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={tp('type')} required>
                  <Select
                    data-autofocus
                    value={form.contentType}
                    onChange={(e) =>
                      patchField('contentType', e.target.value as ContentType)
                    }
                  >
                    {CONTENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {tp(`types.${t}`)}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label={tp('bodyFormat')}>
                  <Select
                    value={form.bodyFormat}
                    onChange={(e) =>
                      patchField(
                        'bodyFormat',
                        e.target.value === 'plain' ? 'plain' : 'markdown',
                      )
                    }
                  >
                    <option value="markdown">{tp('formatMarkdown')}</option>
                    <option value="plain">{tp('formatPlain')}</option>
                  </Select>
                </Field>
              </div>

              <Field label={tp('title')} required error={fieldErrors.title}>
                <Input
                  value={form.title}
                  onChange={(e) => patchField('title', e.target.value)}
                  maxLength={200}
                />
              </Field>

              <Field label={tp('summary')} error={fieldErrors.summary}>
                <Textarea
                  value={form.summary}
                  onChange={(e) => patchField('summary', e.target.value)}
                  rows={2}
                  maxLength={1000}
                />
              </Field>

              {showVerse ? (
                <>
                  <Field label={tp('verseText')} required>
                    <Textarea
                      value={form.verseText}
                      onChange={(e) => patchField('verseText', e.target.value)}
                      rows={4}
                    />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={tp('bibleTranslation')}>
                      <Input
                        value={form.bibleTranslation}
                        onChange={(e) =>
                          patchField('bibleTranslation', e.target.value)
                        }
                        placeholder="NIV"
                      />
                    </Field>
                    <Field
                      label={tp('scriptureReferences')}
                      hint={tp('onePerLine')}
                    >
                      <Textarea
                        value={form.scriptureReferences}
                        onChange={(e) =>
                          patchField('scriptureReferences', e.target.value)
                        }
                        rows={2}
                      />
                    </Field>
                  </div>
                </>
              ) : null}

              {showSermon ? (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={tp('speakerName')}>
                      <Input
                        value={form.speakerName}
                        onChange={(e) =>
                          patchField('speakerName', e.target.value)
                        }
                      />
                    </Field>
                    <Field label={tp('sermonDate')}>
                      <Input
                        type="date"
                        value={form.sermonDate}
                        onChange={(e) =>
                          patchField('sermonDate', e.target.value)
                        }
                      />
                    </Field>
                  </div>
                  {!(content?.media ?? []).some(
                    (m) =>
                      m.role === 'video' ||
                      m.external?.provider === 'youtube' ||
                      m.posterMediaAssetId,
                  ) ? (
                    <Field label={tp('durationSeconds')}>
                      <Input
                        type="number"
                        min={1}
                        value={form.durationSeconds}
                        onChange={(e) =>
                          patchField('durationSeconds', e.target.value)
                        }
                      />
                    </Field>
                  ) : (
                    <p className="text-sm text-muted">
                      {tp('durationFromVideo')}
                    </p>
                  )}
                </>
              ) : null}

              {showPrayer ? (
                <Field label={tp('prayerPoints')} hint={tp('onePerLine')}>
                  <Textarea
                    value={form.prayerPoints}
                    onChange={(e) => patchField('prayerPoints', e.target.value)}
                    rows={4}
                  />
                </Field>
              ) : null}

              {!showVerse ? (
                <Field label={tp('body')}>
                  <Textarea
                    value={form.body}
                    onChange={(e) => patchField('body', e.target.value)}
                    rows={8}
                  />
                </Field>
              ) : null}

              {showStudy || showPrayer ? (
                <>
                  <Field
                    label={tp('scriptureReferences')}
                    hint={tp('onePerLine')}
                  >
                    <Textarea
                      value={form.scriptureReferences}
                      onChange={(e) =>
                        patchField('scriptureReferences', e.target.value)
                      }
                      rows={2}
                    />
                  </Field>
                  {showStudy ? (
                    <Field
                      label={tp('reflectionQuestions')}
                      hint={tp('onePerLine')}
                    >
                      <Textarea
                        value={form.reflectionQuestions}
                        onChange={(e) =>
                          patchField('reflectionQuestions', e.target.value)
                        }
                        rows={3}
                      />
                    </Field>
                  ) : null}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label={tp('authorLabel')}>
                      <Input
                        value={form.authorLabel}
                        onChange={(e) =>
                          patchField('authorLabel', e.target.value)
                        }
                      />
                    </Field>
                    <Field label={tp('estimatedReadMinutes')}>
                      <Input
                        type="number"
                        min={1}
                        value={form.estimatedReadMinutes}
                        onChange={(e) =>
                          patchField('estimatedReadMinutes', e.target.value)
                        }
                      />
                    </Field>
                  </div>
                </>
              ) : null}

              <div className="flex flex-col gap-2 rounded-md border border-border px-3 py-3">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.showInHome}
                    onChange={(e) => patchField('showInHome', e.target.checked)}
                  />
                  {tp('showInHome')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.showInSpiritualGrowth}
                    onChange={(e) =>
                      patchField('showInSpiritualGrowth', e.target.checked)
                    }
                  />
                  {tp('showInSpiritualGrowth')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.reactionsEnabled}
                    onChange={(e) =>
                      patchField('reactionsEnabled', e.target.checked)
                    }
                  />
                  {tp('reactionsEnabled')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.commentsEnabled}
                    onChange={(e) =>
                      patchField('commentsEnabled', e.target.checked)
                    }
                  />
                  {tp('commentsEnabled')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.repliesEnabled}
                    disabled={!form.commentsEnabled}
                    onChange={(e) =>
                      patchField('repliesEnabled', e.target.checked)
                    }
                  />
                  {tp('repliesEnabled')}
                </label>
              </div>
            </div>

            {showPreview ? (
              <aside className="rounded-md border border-border bg-surface-muted/40 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {tp('preview')}
                </p>
                <h3 className="mt-2 text-lg font-semibold text-foreground">
                  {form.title.trim() || tp('untitledPreview')}
                </h3>
                {form.summary.trim() ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {form.summary}
                  </p>
                ) : null}
                {showVerse && form.verseText.trim() ? (
                  <blockquote className="mt-4 border-l-2 border-brand-gold pl-3 text-base italic text-foreground">
                    {form.verseText}
                    {form.bibleTranslation.trim() ? (
                      <span className="mt-1 block text-xs not-italic text-muted-foreground">
                        {form.bibleTranslation}
                      </span>
                    ) : null}
                  </blockquote>
                ) : null}
                {showSermon && (form.speakerName || form.sermonDate) ? (
                  <p className="mt-2 text-sm text-muted-foreground">
                    {[form.speakerName, form.sermonDate]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                ) : null}
                {form.body.trim() ? (
                  <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-foreground">
                    {form.body}
                  </pre>
                ) : null}
                {linesToList(form.prayerPoints)?.length ? (
                  <ul className="mt-4 list-disc space-y-1 pl-5 text-sm">
                    {linesToList(form.prayerPoints)!.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                ) : null}
                {linesToList(form.reflectionQuestions)?.length ? (
                  <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm">
                    {linesToList(form.reflectionQuestions)!.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ol>
                ) : null}
              </aside>
            ) : null}
          </div>

          {versionsOpen && contentId ? (
            <div className="rounded-md border border-border p-3">
              <p className="text-sm font-medium">{tp('revisions')}</p>
              {versions.length === 0 ? (
                <p className="mt-2 text-sm text-muted-foreground">
                  {tp('noRevisionsYet')}
                </p>
              ) : (
                <ul className="mt-2 flex flex-col gap-2">
                  {versions.map((v) => (
                    <li
                      key={v.id}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span>
                        {tp('versionLabel', { n: v.versionNo })} ·{' '}
                        {new Date(v.createdAt).toLocaleString()}
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={submitting}
                        onClick={() => void handleRestore(v.id)}
                      >
                        {tp('restore')}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          {content ? (
            <p className="text-xs text-muted-foreground">
              {tp('lastUpdated', {
                at: new Date(content.updatedAt).toLocaleString(),
              })}
            </p>
          ) : null}
        </form>
      )}
    </Dialog>
  );
}
