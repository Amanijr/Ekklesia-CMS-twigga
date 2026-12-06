'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Field,
  Input,
  Panel,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog } from '@/app/(admin)/_components/kit';
import { asList } from '../_shared/as-list';
import { formatMoney, formatRelativeToToday } from '../_shared/formatters';

interface PrivateNote {
  id: string;
  serviceDate: string;
  serviceLabel: string | null;
  amountMinor: number;
  currency: string;
  note: string | null;
  kind: 'private_personal_record';
}

function todayLocalIso(): string {
  const now = new Date();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

function toMinorUnits(value: string): number | null {
  const n = Number(value.replace(/,/g, '').trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * 100);
}

export function PrivateSundayNotesPanel(): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const { push } = useToast();
  const [items, setItems] = useState<PrivateNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [editNote, setEditNote] = useState<PrivateNote | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<PrivateNote[] | { data: PrivateNote[] }>(
        '/api/v1/member/giving/private-notes?limit=50',
      );
      setItems(asList(res));
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useLoadEffect(load);

  const remove = async (note: PrivateNote): Promise<void> => {
    if (busyId) return;
    setBusyId(note.id);
    try {
      await apiFetch(`/api/v1/member/giving/private-notes/${note.id}`, {
        method: 'DELETE',
      });
      push({
        tone: 'success',
        title: t('privateNoteDeleted'),
        message: t('privateNoteDeletedDetail'),
      });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        title: t('privateNoteDeleteFailed'),
        message: err instanceof Error ? err.message : t('connection'),
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Panel
      title={t('privateSundayTitle')}
      subtitle={t('privateSundaySubtitle')}
      actions={
        <Button size="sm" variant="secondary" onClick={() => setCreateOpen(true)}>
          {t('addPrivateNote')}
        </Button>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">{t('privateSundayDisclaimer')}</p>
      {loading ? (
        <p className="text-sm text-muted-foreground">{t('connection')}</p>
      ) : items.length === 0 ? (
        <EmptyState
          icon="coin"
          tone="gold"
          title={t('noPrivateNotesYet')}
          description={t('noPrivateNotesBody')}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {items.map((note) => (
            <li
              key={note.id}
              className="flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatMoney(note.amountMinor, note.currency)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatRelativeToToday(note.serviceDate)}
                  {note.serviceLabel ? ` · ${note.serviceLabel}` : null}
                </p>
                {note.note ? (
                  <p className="mt-1 text-xs text-muted-foreground">{note.note}</p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditNote(note)}
                >
                  {t('editPrivateNote')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  loading={busyId === note.id}
                  disabled={busyId !== null}
                  onClick={() => void remove(note)}
                >
                  {t('deletePrivateNote')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {createOpen ? (
        <PrivateNoteDialog
          title={t('addPrivateNoteTitle')}
          submitLabel={t('savePrivateNote')}
          onClose={() => setCreateOpen(false)}
          onSaved={() => {
            setCreateOpen(false);
            void load();
          }}
        />
      ) : null}
      {editNote ? (
        <PrivateNoteDialog
          title={t('editPrivateNoteTitle')}
          submitLabel={t('savePrivateNote')}
          initial={editNote}
          onClose={() => setEditNote(null)}
          onSaved={() => {
            setEditNote(null);
            void load();
          }}
        />
      ) : null}
    </Panel>
  );
}

function PrivateNoteDialog({
  title,
  submitLabel,
  initial,
  onClose,
  onSaved,
}: {
  title: string;
  submitLabel: string;
  initial?: PrivateNote;
  onClose: () => void;
  onSaved: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const { push } = useToast();
  const [serviceDate, setServiceDate] = useState(
    initial?.serviceDate ?? todayLocalIso(),
  );
  const [serviceLabel, setServiceLabel] = useState(initial?.serviceLabel ?? '');
  const [amount, setAmount] = useState(
    initial ? String(initial.amountMinor / 100) : '',
  );
  const [note, setNote] = useState(initial?.note ?? '');

  return (
    <FormDialog
      title={title}
      submitLabel={submitLabel}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!serviceDate) e.serviceDate = t('chooseServiceDate');
        if (toMinorUnits(amount) === null) e.amount = t('enterValidAmount');
        return e;
      }}
      onSubmit={async () => {
        const amountMinor = toMinorUnits(amount);
        if (amountMinor === null) return;
        const payload = {
          serviceDate,
          amountMinor,
          ...(serviceLabel.trim() ? { serviceLabel: serviceLabel.trim() } : {}),
          ...(note.trim()
            ? { note: note.trim() }
            : initial
              ? { note: null }
              : {}),
          ...(!serviceLabel.trim() && initial ? { serviceLabel: null } : {}),
        };
        if (initial) {
          await apiFetch(`/api/v1/member/giving/private-notes/${initial.id}`, {
            method: 'PATCH',
            json: payload,
          });
          push({
            tone: 'success',
            title: t('privateNoteSaved'),
            message: t('privateNoteSavedDetail'),
          });
        } else {
          await apiFetch('/api/v1/member/giving/private-notes', {
            method: 'POST',
            json: {
              serviceDate,
              amountMinor,
              ...(serviceLabel.trim()
                ? { serviceLabel: serviceLabel.trim() }
                : {}),
              ...(note.trim() ? { note: note.trim() } : {}),
            },
          });
          push({
            tone: 'success',
            title: t('privateNoteSaved'),
            message: t('privateNoteSavedDetail'),
          });
        }
        onSaved();
      }}
    >
      {(errors) => (
        <>
          <p className="text-xs text-muted-foreground">
            {t('privateSundayDisclaimer')}
          </p>
          <Field label={t('serviceDate')} required error={errors.serviceDate}>
            <Input
              type="date"
              data-autofocus
              value={serviceDate}
              onChange={(e) => setServiceDate(e.target.value)}
            />
          </Field>
          <Field label={t('serviceLabel')}>
            <Input
              value={serviceLabel}
              onChange={(e) => setServiceLabel(e.target.value)}
              placeholder={t('serviceLabelPlaceholder')}
            />
          </Field>
          <Field label={t('amountMajor')} required error={errors.amount}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="10000"
            />
          </Field>
          <Field label={t('personalNote')}>
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder={t('personalNotePlaceholder')}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
