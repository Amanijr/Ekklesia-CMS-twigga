'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import { Button, StatusPill, Textarea, useToast } from '@/app/_ekklesia/ui';

type MemberPostRow = {
  id: string;
  body: string;
  status: string;
  declineReason: string | null;
  holdReason: string | null;
  createdAt: string;
  publishedAt: string | null;
};

export function MyPostsPanel(): React.ReactElement {
  const t = useTranslations('MemberPosts');
  const { push } = useToast();
  const [rows, setRows] = useState<MemberPostRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editBody, setEditBody] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ data: MemberPostRow[] }>(
        '/api/v1/member/posts?limit=50',
      );
      setRows(res.data);
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('loadFailed'),
      });
    } finally {
      setLoading(false);
    }
  }, [push, t]);

  useLoadEffect(load);

  const resubmit = async (id: string) => {
    const trimmed = editBody.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/member/posts/${id}`, {
        method: 'PATCH',
        json: { body: trimmed },
      });
      setEditingId(null);
      push({ tone: 'success', message: t('resubmitted') });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('submitFailed'),
      });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm(t('deleteConfirm'))) return;
    setBusy(true);
    try {
      await apiFetch(`/api/v1/member/posts/${id}`, { method: 'DELETE' });
      push({ tone: 'success', message: t('deleted') });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('deleteFailed'),
      });
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-muted-foreground">{t('loading')}</p>;
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-2xl border border-border/70 px-4 py-6 text-center text-sm text-muted-foreground">
        {t('emptyMyPosts')}
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {rows.map((row) => (
        <li
          key={row.id}
          className="rounded-2xl border border-border/70 bg-surface px-4 py-3"
        >
          <div className="flex items-start justify-between gap-2">
            <StatusPill
              tone={
                row.status === 'published'
                  ? 'success'
                  : row.status === 'declined' || row.status === 'removed'
                    ? 'danger'
                    : 'pending'
              }
            >
              {t(`status.${row.status}` as 'status.pending')}
            </StatusPill>
            <button
              type="button"
              className="text-xs text-muted-foreground underline"
              disabled={busy}
              onClick={() => void remove(row.id)}
            >
              {t('delete')}
            </button>
          </div>
          {editingId === row.id ? (
            <div className="mt-3 flex flex-col gap-2">
              <Textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={4}
                maxLength={2000}
              />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  loading={busy}
                  onClick={() => void resubmit(row.id)}
                >
                  {t('resubmit')}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setEditingId(null)}
                >
                  {t('cancel')}
                </Button>
              </div>
            </div>
          ) : (
            <>
              <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">
                {row.body}
              </p>
              {row.declineReason ? (
                <p className="mt-2 text-xs text-danger">
                  {t('declineReason', { reason: row.declineReason })}
                </p>
              ) : null}
              {row.status === 'declined' ? (
                <Button
                  className="mt-3"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setEditingId(row.id);
                    setEditBody(row.body);
                  }}
                >
                  {t('editResubmit')}
                </Button>
              ) : null}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
