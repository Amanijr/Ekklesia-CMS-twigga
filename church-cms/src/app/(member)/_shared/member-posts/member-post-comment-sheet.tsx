'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import { Button, Dialog, Skeleton, Textarea, useToast } from '@/app/_ekklesia/ui';

type MemberComment = {
  id: string;
  displayName: string;
  parentId: string | null;
  body: string;
  status?: string;
  isMine: boolean;
  createdAt: string;
};

type MemberEngagement = {
  comments: MemberComment[];
  commentTotal: number;
};

export function MemberPostCommentSheet({
  open,
  onClose,
  postId,
}: {
  open: boolean;
  onClose: () => void;
  postId: string;
}): React.ReactElement | null {
  const t = useTranslations('Home');
  const { push } = useToast();
  const [engagement, setEngagement] = useState<MemberEngagement | null>(null);
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const data = await apiFetch<MemberEngagement>(
        `/api/v1/member/posts/${postId}/comments`,
      );
      setEngagement(data);
    } catch {
      push({ tone: 'danger', message: t('commentsLoadError') });
    } finally {
      setLoading(false);
    }
  }, [open, postId, push, t]);

  useLoadEffect(load);

  if (!open) return null;

  const comments = (engagement?.comments ?? []).filter(
    (c) => (c.status ?? 'visible') === 'visible',
  );
  const top = comments.filter((c) => !c.parentId);
  const repliesOf = (parentId: string) =>
    comments.filter((c) => c.parentId === parentId);

  const submit = async () => {
    const body = draft.trim();
    if (!body) return;
    const parentId = replyTo;
    const optimistic: MemberComment = {
      id: `local-${Date.now()}`,
      displayName: t('you'),
      parentId,
      body,
      status: 'visible',
      isMine: true,
      createdAt: new Date().toISOString(),
    };
    const snapshot = engagement;
    setEngagement((prev) =>
      prev
        ? {
            comments: [...prev.comments, optimistic],
            commentTotal: prev.commentTotal + 1,
          }
        : { comments: [optimistic], commentTotal: 1 },
    );
    setDraft('');
    setReplyTo(null);
    setBusy(true);
    try {
      const next = await apiFetch<MemberEngagement>(
        `/api/v1/member/posts/${postId}/comments`,
        {
          method: 'POST',
          json: parentId ? { body, parentId } : { body },
        },
      );
      setEngagement(next);
    } catch (err) {
      setEngagement(snapshot);
      setDraft(body);
      setReplyTo(parentId);
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('commentsLoadError'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('commentsTitle')}
      sheetOnMobile
    >
      {loading ? (
        <div className="flex flex-col gap-3 py-2">
          <Skeleton size="line" className="w-full" />
          <Skeleton size="block" className="h-24 w-full" />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <ul className="flex flex-col gap-3">
            {top.map((c) => (
              <li key={c.id} className="rounded-md bg-surface-muted/40 px-3 py-2">
                <p className="text-xs font-medium text-foreground">
                  {c.displayName}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                  {c.body}
                </p>
                <button
                  type="button"
                  className="mt-1 text-xs font-medium text-[color:var(--brand-gold-ink)]"
                  onClick={() => setReplyTo(c.id)}
                >
                  {t('discuss')}
                </button>
                <ul className="mt-2 flex flex-col gap-2 border-l border-border pl-3">
                  {repliesOf(c.id).map((r) => (
                    <li key={r.id}>
                      <p className="text-xs font-medium text-foreground">
                        {r.displayName}
                      </p>
                      <p className="mt-0.5 whitespace-pre-wrap text-sm">
                        {r.body}
                      </p>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {top.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('feedEmptyBody')}</p>
            ) : null}
          </ul>
          <div className="flex flex-col gap-2">
            {replyTo ? (
              <p className="text-xs text-muted-foreground">
                {t('discuss')} ·{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={() => setReplyTo(null)}
                >
                  {t('tryAgain')}
                </button>
              </p>
            ) : null}
            <Textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              maxLength={1000}
            />
            <Button
              size="sm"
              loading={busy}
              disabled={!draft.trim()}
              onClick={() => void submit()}
            >
              {t('discuss')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
