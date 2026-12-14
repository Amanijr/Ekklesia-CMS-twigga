'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import { Button, Textarea } from '@/app/_ekklesia/ui';

export type CommentReactionCode =
  | 'like'
  | 'amen'
  | 'encouraging'
  | 'inspired'
  | 'thankful';

export interface CommentItem {
  id: string;
  displayName: string;
  parentId: string | null;
  body: string | null;
  status: string;
  isMine: boolean;
  createdAt: string;
}

export interface EngagementPayload {
  reactionsEnabled: boolean;
  commentsEnabled: boolean;
  repliesEnabled: boolean;
  reactions: {
    counts: Record<CommentReactionCode, number>;
    mine: CommentReactionCode | null;
  };
  comments: CommentItem[];
}

export function CommentThread({
  contentId,
  engagement,
  onEngagement,
  href,
}: {
  contentId: string;
  engagement: EngagementPayload;
  onEngagement: (next: EngagementPayload) => void;
  href?: string;
}): React.ReactElement {
  const t = useTranslations('SpiritualGrowth');
  const [draft, setDraft] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const top = engagement.comments.filter(
    (c) => !c.parentId && c.status === 'visible',
  );
  const repliesOf = (parentId: string) =>
    engagement.comments.filter(
      (c) => c.parentId === parentId && c.status === 'visible',
    );

  const submitComment = async (): Promise<void> => {
    const body = draft.trim();
    if (!body) return;
    const parentId = replyTo;
    const optimistic: CommentItem = {
      id: `local-${Date.now()}`,
      displayName: t('you'),
      parentId,
      body,
      status: 'visible',
      isMine: true,
      createdAt: new Date().toISOString(),
    };
    const snapshot = engagement;
    onEngagement({
      ...engagement,
      comments: [...engagement.comments, optimistic],
    });
    setDraft('');
    setReplyTo(null);
    setBusy('comment');
    try {
      const next = await apiFetch<EngagementPayload>(
        `/api/v1/member/pastoral/contents/${contentId}/comments`,
        {
          method: 'POST',
          json: parentId ? { body, parentId } : { body },
        },
      );
      onEngagement(next);
    } catch {
      onEngagement(snapshot);
      setDraft(body);
      setReplyTo(parentId);
    } finally {
      setBusy(null);
    }
  };

  const deleteComment = async (commentId: string): Promise<void> => {
    setBusy(`del-${commentId}`);
    try {
      const next = await apiFetch<EngagementPayload>(
        `/api/v1/member/pastoral/contents/${contentId}/comments/${commentId}`,
        { method: 'DELETE' },
      );
      onEngagement(next);
    } finally {
      setBusy(null);
    }
  };

  const submitReport = async (): Promise<void> => {
    if (!reportFor || reportReason.trim().length < 3) return;
    setBusy(`report-${reportFor}`);
    try {
      await apiFetch(
        `/api/v1/member/pastoral/contents/${contentId}/comments/${reportFor}/report`,
        {
          method: 'POST',
          json: { reason: reportReason.trim() },
        },
      );
      setReportFor(null);
      setReportReason('');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        {replyTo ? (
          <p className="text-xs text-muted-foreground">
            {t('replying')}{' '}
            <button
              type="button"
              className="underline focus-ring rounded-sm"
              onClick={() => setReplyTo(null)}
            >
              {t('cancelReply')}
            </button>
          </p>
        ) : null}
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          maxLength={2_000}
          placeholder={
            replyTo ? t('replyPlaceholder') : t('commentPlaceholder')
          }
        />
        <Button
          type="button"
          size="sm"
          loading={busy === 'comment'}
          disabled={!draft.trim()}
          onClick={() => void submitComment()}
        >
          {replyTo ? t('postReply') : t('postComment')}
        </Button>
      </div>

      {top.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('noComments')}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {top.map((comment) => (
            <li key={comment.id} className="flex flex-col gap-2">
              <div className="rounded-xl border border-border/70 bg-surface px-3 py-3">
                <p className="text-xs font-medium text-foreground">
                  {comment.displayName}
                  {comment.isMine ? (
                    <span className="ml-2 text-muted-foreground">{t('you')}</span>
                  ) : null}
                </p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                  {comment.body}
                </p>
                <div className="mt-2 flex flex-wrap gap-3 text-xs">
                  {engagement.repliesEnabled ? (
                    <button
                      type="button"
                      className="text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
                      onClick={() => {
                        setReplyTo(comment.id);
                        setReportFor(null);
                      }}
                    >
                      {t('reply')}
                    </button>
                  ) : null}
                  {comment.isMine ? (
                    <button
                      type="button"
                      className="text-muted-foreground focus-ring rounded-sm"
                      disabled={busy === `del-${comment.id}`}
                      onClick={() => void deleteComment(comment.id)}
                    >
                      {t('deleteComment')}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="text-muted-foreground focus-ring rounded-sm"
                      onClick={() => {
                        setReportFor(comment.id);
                        setReplyTo(null);
                      }}
                    >
                      {t('report')}
                    </button>
                  )}
                </div>
              </div>

              {repliesOf(comment.id).map((reply) => (
                <div
                  key={reply.id}
                  className="ml-4 rounded-xl border border-border/50 bg-surface/70 px-3 py-2"
                >
                  <p className="text-xs font-medium text-foreground">
                    {reply.displayName}
                    {reply.isMine ? (
                      <span className="ml-2 text-muted-foreground">
                        {t('you')}
                      </span>
                    ) : null}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                    {reply.body}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {reply.isMine ? (
                      <button
                        type="button"
                        className="text-muted-foreground focus-ring rounded-sm"
                        disabled={busy === `del-${reply.id}`}
                        onClick={() => void deleteComment(reply.id)}
                      >
                        {t('deleteComment')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="text-muted-foreground focus-ring rounded-sm"
                        onClick={() => {
                          setReportFor(reply.id);
                          setReplyTo(null);
                        }}
                      >
                        {t('report')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}

      {reportFor ? (
        <div className="flex flex-col gap-2 rounded-xl border border-border px-3 py-3">
          <p className="text-sm font-medium text-foreground">{t('reportTitle')}</p>
          <Textarea
            value={reportReason}
            onChange={(e) => setReportReason(e.target.value)}
            rows={3}
            maxLength={500}
            placeholder={t('reportPlaceholder')}
          />
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              loading={busy === `report-${reportFor}`}
              disabled={reportReason.trim().length < 3}
              onClick={() => void submitReport()}
            >
              {t('submitReport')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                setReportFor(null);
                setReportReason('');
              }}
            >
              {t('cancel')}
            </Button>
          </div>
        </div>
      ) : null}

      {href ? (
        <a
          href={href}
          className="text-sm font-medium text-[color:var(--brand-gold-ink)] focus-ring rounded-sm"
        >
          {t('openFullPost')}
        </a>
      ) : null}
    </div>
  );
}
