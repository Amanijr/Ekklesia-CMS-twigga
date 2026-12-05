'use client';

import { useTranslations } from 'next-intl';

import { useId, useState, type FormEvent } from 'react';
import { apiFetch, ApiError } from '@/app/_ekklesia/session';
import {
  Button,
  Dialog,
  DialogFooter,
  Field,
  FilePickerButton,
  Input,
  Select,
  Textarea,
  useObjectUrl,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import type { EventRow, EventType } from '../../_lib/api-types';

interface CreateEventDialogProps {
  open: boolean;
  types: readonly EventType[];
  onClose: () => void;
  onCreated: (event: EventRow) => void;
}

/**
 * Create an event + optionally upload a poster in the same pass.
 *
 * Two-step flow when a poster is attached:
 *   1. POST /api/v1/media/uploads  → `{ id }`
 *   2. POST /api/v1/events         → includes `posterMediaId`
 *
 * This preserves the exact workflow from the legacy /events page, but uses
 * `apiFetch` so dev-auth headers live in one place.
 */
export function CreateEventDialog({
  open,
  types,
  onClose,
  onCreated,
}: CreateEventDialogProps): React.ReactElement {
  const te = useTranslations('AdminEvents');
  const tc = useTranslations('Common');
  const formId = useId();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  // Empty until the dialog opens: reading the clock during render breaks
  // Cache Components prerendering of /admin/events.
  const [serviceDate, setServiceDate] = useState('');
  const [eventTypeCode, setEventTypeCode] = useState('');
  const [posterFile, setPosterFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Preselect sunday_service when present, otherwise first available type,
  // until the user picks one (derived — no state sync needed).
  const preferredTypeCode =
    (types.find((t) => t.code === 'sunday_service') ?? types[0])?.code ?? '';
  const selectedTypeCode = eventTypeCode || preferredTypeCode;

  const previewUrl = useObjectUrl(posterFile);

  // Default the service date to today each time the dialog opens (client
  // only, adjusted during render).
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && !serviceDate) {
      setServiceDate(new Date().toISOString().slice(0, 10));
    }
  }

  const reset = (): void => {
    setTitle('');
    setDescription('');
    setLocation('');
    setServiceDate('');
    setEventTypeCode('');
    setPosterFile(null);
    setFieldErrors({});
    setFormError(null);
    setSubmitting(false);
  };

  const handleClose = (): void => {
    if (submitting) return;
    reset();
    onClose();
  };

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);
    try {
      let posterMediaId: string | undefined;
      if (posterFile) {
        const form = new FormData();
        form.append('file', posterFile);
        form.append('kind', 'event_poster');
        const uploaded = await apiFetch<{ id: string }>(
          '/api/v1/media/uploads',
          {
            method: 'POST',
            body: form,
          },
        );
        posterMediaId = uploaded.id;
      }
      const payload: Record<string, unknown> = {
        title: title.trim(),
        serviceDate,
        eventTypeCode: selectedTypeCode,
      };
      if (description.trim()) payload.description = description.trim();
      if (location.trim()) payload.location = location.trim();
      if (posterMediaId) payload.posterMediaId = posterMediaId;

      const created = await apiFetch<EventRow>('/api/v1/events', {
        method: 'POST',
        json: payload,
      });
      reset();
      onCreated(created);
    } catch (err) {
      if (err instanceof ApiError) {
        const body = err.body as
          | {
              details?: Array<{ field: string; message: string }>;
              error?: string;
            }
          | null;
        if (body?.details?.length) {
          const next: Record<string, string> = {};
          for (const d of body.details) {
            if (d.field && d.message) next[d.field] = d.message;
          }
          setFieldErrors(next);
        }
        setFormError(body?.error ?? err.message);
      } else {
        setFormError(
          err instanceof Error ? err.message : te('couldNotCreateEvent'),
        );
      }
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={te('newEventTitle')}
      description={te('newEventDesc')}
      size="lg"
      footer={
        <DialogFooter>
          <Button variant="secondary" onClick={handleClose} disabled={submitting}>
            {tc('cancel')}
          </Button>
          <Button type="submit" form={formId} loading={submitting}>
            {submitting ? tc('saving') : te('saveEvent')}
          </Button>
        </DialogFooter>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="grid gap-4 md:grid-cols-[1fr_260px]"
      >
        <div className="flex flex-col gap-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-md border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]"
            >
              {formError}
            </div>
          ) : null}

          {types.length === 0 ? (
            <div
              role="alert"
              className="rounded-md border border-[color:var(--warning-soft)] bg-[color:var(--warning-soft)] px-3 py-2 text-sm text-[color:var(--warning-ink)]"
            >
              {te('noEventTypesConfigured')}
            </div>
          ) : (
            <Field label={te('type')} required error={fieldErrors.eventTypeCode}>
              <Select
                value={selectedTypeCode}
                onChange={(e) => setEventTypeCode(e.target.value)}
                required
              >
                {types.map((t) => (
                  <option key={t.id} value={t.code}>
                    {t.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}

          <Field label={te('title')} required error={fieldErrors.title}>
            <Input
              data-autofocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                selectedTypeCode === 'sunday_service'
                  ? te('sundayServiceDefault')
                  : te('eventTitlePlaceholder')
              }
              maxLength={300}
            />
          </Field>

          <Field label={te('serviceDate')} required error={fieldErrors.serviceDate}>
            <Input
              type="date"
              value={serviceDate}
              onChange={(e) => setServiceDate(e.target.value)}
              required
            />
          </Field>

          <Field
            label={te('location')}
            hint={te('locationHint')}
            error={fieldErrors.location}
          >
            <Input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={300}
              placeholder={te('locationPlaceholder')}
            />
          </Field>

          <Field
            label={te('description')}
            hint={te('descriptionHint')}
            error={fieldErrors.description}
          >
            <Textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={5000}
              placeholder={te('descriptionPlaceholder')}
            />
          </Field>
        </div>

        <div className="flex flex-col gap-3">
          <Field
            label={te('posterImage')}
            hint={te('posterHint')}
          >
            <FilePickerButton
              onFiles={(files) => setPosterFile(files[0] ?? null)}
            />
          </Field>
          <div className="aspect-[3/4] w-full overflow-hidden rounded-md border border-dashed border-border bg-surface-muted">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={te('posterPreviewAlt')}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center p-3 text-center text-xs text-muted-foreground">
                <span className="inline-flex flex-col items-center gap-2">
                  <Icon name="image" size={24} />
                  {te('previewAppearsHere')}
                </span>
              </div>
            )}
          </div>
          {posterFile ? (
            <Button
              variant="ghost"
              size="sm"
              iconLeft="trash"
              onClick={() => setPosterFile(null)}
            >
              {te('removePoster')}
            </Button>
          ) : null}
        </div>
      </form>
    </Dialog>
  );
}
