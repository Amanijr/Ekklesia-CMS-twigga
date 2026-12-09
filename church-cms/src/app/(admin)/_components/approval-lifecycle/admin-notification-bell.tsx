'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useLoadEffect, useSession } from '@/app/_ekklesia/session';
import { Icon } from '@/app/_ekklesia/icons';
import { Button, cn } from '@/app/_ekklesia/ui';
import { formatDate } from '../../_lib/format';
import { useOnWorkflowChanged } from './events';

interface WorkflowNotificationRow {
  id: string;
  kind: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
  title: string;
  body: string | null;
  href: string;
  readAt: string | null;
  createdAt: string;
}

interface WorkflowFeedPayload {
  unreadCount: number;
  actionRequiredCount: number;
  summary: {
    approvalsAwaitingMyDecision: number;
    offeringsAwaitingMyVerification: number;
    myNeedsAttentionCount: number;
    readyToSettleCount: number;
  };
  items: WorkflowNotificationRow[];
}

export function AdminNotificationBell(): React.ReactElement | null {
  const tl = useTranslations('ApprovalLifecycle');
  const { user } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [feed, setFeed] = useState<WorkflowFeedPayload | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async (): Promise<void> => {
    if (!user) return;
    try {
      const res = await apiFetch<WorkflowFeedPayload>(
        '/api/v1/workflow-notifications?limit=20',
      );
      setFeed(res);
    } catch {
      // Keep topbar silent on transient network issues.
    }
  }, [user]);

  useLoadEffect(load);

  useEffect(() => {
    const timer = window.setInterval(() => {
      void load();
    }, 45_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useOnWorkflowChanged(() => {
    void load();
  });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent): void => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const unread = feed?.unreadCount ?? 0;
  const actionCount = feed?.actionRequiredCount ?? 0;
  const badgeCount = unread > 0 ? unread : actionCount;

  const markAllRead = async (): Promise<void> => {
    try {
      await apiFetch('/api/v1/workflow-notifications/read', {
        method: 'POST',
        json: { all: true },
      });
      void load();
    } catch {
      // Ignore
    }
  };

  const openNotification = async (item: WorkflowNotificationRow): Promise<void> => {
    setOpen(false);
    if (!item.readAt) {
      try {
        await apiFetch('/api/v1/workflow-notifications/read', {
          method: 'POST',
          json: { ids: [item.id] },
        });
        void load();
      } catch {
        // Ignore
      }
    }
    router.push(item.href);
  };

  const summary = feed?.summary;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={tl('bellLabel')}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void load();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-foreground hover:bg-surface-muted focus-ring"
      >
        <Icon name="bell" size={18} />
        {badgeCount > 0 ? (
          <span
            className={cn(
              'absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none',
              unread > 0
                ? 'bg-brand-gold text-brand-charcoal'
                : 'bg-surface-muted text-foreground ring-1 ring-border',
            )}
          >
            {badgeCount > 99 ? '99+' : badgeCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={tl('inboxTitle')}
          className="absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-border bg-surface shadow-lg sm:w-96"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <p className="text-sm font-semibold text-foreground">
              {tl('inboxTitle')}
            </p>
            {unread > 0 ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {tl('markAllRead')}
              </button>
            ) : null}
          </div>

          {summary && actionCount > 0 ? (
            <div className="flex flex-col gap-1.5 border-b border-border bg-surface-muted/40 px-3 py-2.5">
              {summary.approvalsAwaitingMyDecision > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push('/admin/approvals');
                  }}
                  className="flex items-center justify-between rounded-lg bg-brand-gold-tint/70 px-3 py-1.5 text-left text-xs font-medium text-foreground hover:bg-brand-gold-tint"
                >
                  <span>
                    {tl('needsYourDecisionCount', {
                      count: summary.approvalsAwaitingMyDecision,
                    })}
                  </span>
                  <Icon name="chevron-right" size={14} />
                </button>
              ) : null}
              {summary.offeringsAwaitingMyVerification > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push('/admin/finance/offerings');
                  }}
                  className="flex items-center justify-between rounded-lg bg-brand-gold-tint/70 px-3 py-1.5 text-left text-xs font-medium text-foreground hover:bg-brand-gold-tint"
                >
                  <span>
                    {tl('needsYourVerifyCount', {
                      count: summary.offeringsAwaitingMyVerification,
                    })}
                  </span>
                  <Icon name="chevron-right" size={14} />
                </button>
              ) : null}
              {summary.myNeedsAttentionCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push('/admin/approvals?scope=mine');
                  }}
                  className="flex items-center justify-between rounded-lg bg-[color:var(--danger-soft)]/70 px-3 py-1.5 text-left text-xs font-medium text-[color:var(--danger-ink)] hover:opacity-90"
                >
                  <span>
                    {tl('needsYourRevisionCount', {
                      count: summary.myNeedsAttentionCount,
                    })}
                  </span>
                  <Icon name="chevron-right" size={14} />
                </button>
              ) : null}
              {summary.readyToSettleCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    router.push('/admin/finance/expenses');
                  }}
                  className="flex items-center justify-between rounded-lg bg-[color:var(--success-soft)]/70 px-3 py-1.5 text-left text-xs font-medium text-[color:var(--success-ink)] hover:opacity-90"
                >
                  <span>
                    {tl('readyToSettleCount', {
                      count: summary.readyToSettleCount,
                    })}
                  </span>
                  <Icon name="chevron-right" size={14} />
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="max-h-80 overflow-y-auto divide-y divide-border">
            {!feed || feed.items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <p className="text-sm font-medium text-foreground">
                  {tl('emptyInbox')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {tl('emptyInboxBody')}
                </p>
              </div>
            ) : (
              feed.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => void openNotification(item)}
                  className={cn(
                    'flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/60',
                    !item.readAt && 'bg-brand-gold-tint/25',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full',
                      item.tone === 'success' &&
                        'bg-[color:var(--success-soft)] text-[color:var(--success-ink)]',
                      item.tone === 'danger' &&
                        'bg-[color:var(--danger-soft)] text-[color:var(--danger-ink)]',
                      item.tone === 'warning' &&
                        'bg-brand-gold-tint text-foreground',
                      item.tone === 'info' &&
                        'bg-surface-muted text-muted-foreground',
                    )}
                  >
                    <Icon
                      name={
                        item.tone === 'success'
                          ? 'check-circle'
                          : item.tone === 'danger'
                            ? 'alert-circle'
                            : 'bell'
                      }
                      size={14}
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-foreground">
                        {item.title}
                      </span>
                      {!item.readAt ? (
                        <span className="h-2 w-2 shrink-0 rounded-full bg-brand-gold" />
                      ) : null}
                    </span>
                    {item.body ? (
                      <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">
                        {item.body}
                      </span>
                    ) : null}
                    <span className="mt-1 block text-[11px] text-muted-foreground">
                      {formatDate(item.createdAt)}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>

          <div className="border-t border-border bg-surface-muted/30 px-3 py-2">
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-center text-xs"
              onClick={() => {
                setOpen(false);
                router.push('/admin/approvals');
              }}
            >
              {tl('viewApprovals')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
