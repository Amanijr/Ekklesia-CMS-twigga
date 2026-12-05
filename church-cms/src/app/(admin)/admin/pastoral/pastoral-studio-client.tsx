'use client';

import { useCallback, useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch, useRole } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  Input,
  Menu,
  MenuItem,
  MenuSeparator,
  PageHeader,
  Panel,
  StatusPill,
  Tab,
  TabList,
  Tabs,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { FormDialog, ListState, useRowAction } from '../../_components/kit';
import { formatDateTime } from '../../_lib/format';
import { useApiList } from '../../_lib/use-api-list';
import { PastoralPostsClient } from './pastoral-posts-client';
import { PastoralPlannerClient } from './pastoral-planner-client';
import { PastoralTemplatesClient } from './pastoral-templates-client';
import { MemberPostsModerationClient } from './member-posts-moderation-client';

type StudioTab =
  | 'create'
  | 'posts'
  | 'planner'
  | 'templates'
  | 'programmes'
  | 'moderate'
  | 'analytics';

const MORE_TABS: StudioTab[] = [
  'templates',
  'programmes',
  'moderate',
  'analytics',
];

interface ProgrammeRow {
  id: string;
  title: string;
  description: string | null;
  status: string;
  durationDays: number | null;
  itemCount: number;
  updatedAt: string;
}

interface PastoralAnalytics {
  content: {
    publishedTotal: number;
    publishedByType: Record<string, number>;
  };
  engagement: {
    reactionsByCode: Record<string, number>;
    commentsByStatus: Record<string, number>;
    openReports: number;
  };
  programmes: { byStatus: Record<string, number> };
  notifications: { publicationNotices: number };
  note: string;
}

interface ModerationReportRow {
  id: string;
  status: string;
  reason: string;
  createdAt: string;
  reporter: { personId: string; displayName: string };
  comment: {
    id: string;
    contentId: string;
    contentTitle: string;
    body: string;
    status: string;
    authorDisplayName: string;
    createdAt: string;
  };
}
interface PastoralContentRow {
  id: string;
  title: string;
  contentType: string;
  status: string;
  sourceKind: string;
  updatedAt: string;
  scheduledPublishAt?: string | null;
}

export function PastoralStudioClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tp = useTranslations('AdminPastoral');
  const { can } = useRole();
  const { push } = useToast();
  const canUpload =
    can('pastoral_content:upload') ||
    can('pastoral_content:write') ||
    can('pastoral_media:manage');
  const canRead = can('pastoral_content:read') || canUpload;
  const canPublish = can('pastoral_content:publish');
  const canSchedule =
    can('pastoral_content:schedule') || can('pastoral_content:publish');
  const canModerate =
    can('pastoral_content:moderate') || can('pastoral_content:publish');
  const canModerateMemberPosts = can('member_posts:moderate');
  const canAnalytics =
    can('pastoral_analytics:read') ||
    can('pastoral_content:publish') ||
    can('pastoral_content:read');

  const [tab, setTab] = useState<StudioTab>(
    canUpload ? 'create' : canModerate && !canRead ? 'moderate' : 'posts',
  );
  const moreActive = MORE_TABS.includes(tab);
  const [programmeTitle, setProgrammeTitle] = useState('');
  const [programmeDuration, setProgrammeDuration] = useState('7');
  const [creatingProgramme, setCreatingProgramme] = useState(false);
  const [analytics, setAnalytics] = useState<PastoralAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [scheduleFor, setScheduleFor] = useState<PastoralContentRow | null>(
    null,
  );
  const { busyKey, run } = useRowAction();

  const openCreate = (): void => {
    window.location.assign('/admin/pastoral/quick');
  };

  const reports = useApiList<ModerationReportRow>(
    canModerate
      ? '/api/v1/pastoral/moderation/reports?status=open&limit=50'
      : null,
  );
  const programmes = useApiList<ProgrammeRow>(
    canRead ? '/api/v1/pastoral/programmes' : null,
  );

  const loadAnalytics = useCallback(async (): Promise<void> => {
    if (!canAnalytics) return;
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const row = await apiFetch<PastoralAnalytics>(
        '/api/v1/pastoral/analytics',
      );
      setAnalytics(row);
    } catch (err) {
      setAnalytics(null);
      setAnalyticsError(
        err instanceof ApiError ? err.message : tp('couldNotLoadAnalytics'),
      );
    } finally {
      setAnalyticsLoading(false);
    }
  }, [canAnalytics, tp]);

  useEffect(() => {
    if (tab === 'analytics') void loadAnalytics();
  }, [tab, loadAnalytics]);

  if (!canRead && !canModerate && !canModerateMemberPosts) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={t('pastoralContent')} lede={t('pastoralContentLede')} />
        <Panel title={tp('studio')}>
          <p className="text-sm text-muted-foreground">{tp('noAccess')}</p>
        </Panel>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('pastoralContent')}
        lede={t('pastoralContentLede')}
      />

      <div className="flex items-stretch gap-1 border-b border-border">
        <Tabs
          value={moreActive ? '' : tab}
          onValueChange={(v) => {
            if (v) setTab(v as StudioTab);
          }}
          className="min-w-0 flex-1 gap-0"
        >
          <TabList
            aria-label={tp('studioTabs')}
            className="border-b-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {canRead ? <Tab value="create">{tp('tabCreate')}</Tab> : null}
            {canRead ? <Tab value="posts">{tp('tabPosts')}</Tab> : null}
            {canRead ? <Tab value="planner">{tp('tabPlanner')}</Tab> : null}
          </TabList>
        </Tabs>
        {canRead || canModerate || canModerateMemberPosts || canAnalytics ? (
          <Menu
            align="end"
            label={tp('tabMore')}
            trigger={
              <button
                type="button"
                className={
                  'relative inline-flex shrink-0 items-center gap-1 px-3 py-2.5 text-sm font-medium focus-ring ' +
                  (moreActive
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground')
                }
              >
                {tp('tabMore')}
                <Icon name="chevron-down" size={14} />
                {moreActive ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[color:var(--brand-gold)]"
                  />
                ) : null}
              </button>
            }
          >
            {canRead ? (
              <MenuItem onClick={() => setTab('templates')}>
                {tp('tabTemplates')}
              </MenuItem>
            ) : null}
            {canRead ? (
              <MenuItem onClick={() => setTab('programmes')}>
                {tp('tabProgrammes')}
              </MenuItem>
            ) : null}
            {canModerate || canModerateMemberPosts ? (
              <>
                {canRead ? <MenuSeparator /> : null}
                <MenuItem onClick={() => setTab('moderate')}>
                  {tp('tabModerate')}
                </MenuItem>
              </>
            ) : null}
            {canAnalytics ? (
              <MenuItem onClick={() => setTab('analytics')}>
                {tp('tabAnalytics')}
              </MenuItem>
            ) : null}
          </Menu>
        ) : null}
      </div>

      {tab === 'create' ? (
        <section
          aria-labelledby="pastoral-create-title"
          className="mx-auto flex w-full max-w-lg flex-col items-stretch gap-8 px-1 py-8 sm:items-center sm:py-14"
        >
          <div className="flex flex-col gap-3 text-left sm:items-center sm:text-center">
            <h2
              id="pastoral-create-title"
              className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]"
            >
              {tp('createInviteTitle')}
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground sm:text-[0.95rem]">
              {tp('createInviteHint')}
            </p>
          </div>

          {canUpload ? (
            <div className="flex w-full max-w-sm flex-col items-stretch gap-4 sm:items-center">
              <Button
                size="lg"
                variant="gold"
                iconLeft="image"
                block
                className="sm:min-w-[14rem] sm:self-center"
                onClick={openCreate}
              >
                {tp('quickPost')}
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{tp('noAccess')}</p>
          )}

          {canRead ? (
            <div className="flex w-full flex-col gap-3 border-t border-border/70 pt-6 sm:items-center">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {tp('createOrientLabel')}
              </p>
              <nav
                aria-label={tp('createOrientLabel')}
                className="flex flex-wrap gap-x-4 gap-y-2 text-sm sm:justify-center"
              >
                {(
                  [
                    ['posts', 'tabPosts'],
                    ['planner', 'tabPlanner'],
                  ] as const
                ).map(([value, labelKey]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setTab(value)}
                    className="text-foreground/80 underline-offset-4 transition-colors hover:text-foreground hover:underline focus-ring"
                  >
                    {tp(labelKey)}
                  </button>
                ))}
              </nav>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === 'posts' && canRead ? (
        <PastoralPostsClient
          canPublish={canPublish}
          canSchedule={canSchedule}
          canDelete={canUpload}
          canSubmit={canUpload}
          canDuplicate={canUpload}
          showNewPost={canUpload}
          onNewPost={openCreate}
          onSchedule={(row) =>
            setScheduleFor({
              id: row.id,
              title: row.title,
              contentType: row.contentType,
              status: row.status,
              sourceKind: 'native',
              updatedAt: row.updatedAt,
              scheduledPublishAt: row.scheduledPublishAt,
            })
          }
        />
      ) : null}

      {tab === 'planner' && canRead ? (
        <PastoralPlannerClient canSchedule={canSchedule} />
      ) : null}

      {tab === 'templates' && canRead ? (
        <PastoralTemplatesClient canPublish={canPublish} />
      ) : null}

      {tab === 'programmes' && canRead ? (
        <Panel
          title={tp('programmesTitle')}
          subtitle={tp('programmesDesc')}
        >
          <div className="mb-4 flex flex-col gap-3 rounded-md border border-border px-3 py-3 sm:flex-row sm:items-end">
            <Field label={tp('programmeTitle')} className="flex-1">
              <Input
                value={programmeTitle}
                onChange={(e) => setProgrammeTitle(e.target.value)}
              />
            </Field>
            <Field label={tp('programmeDuration')}>
              <Input
                type="number"
                min={1}
                max={365}
                value={programmeDuration}
                onChange={(e) => setProgrammeDuration(e.target.value)}
              />
            </Field>
            <Button
              size="sm"
              loading={creatingProgramme}
              disabled={!programmeTitle.trim()}
              onClick={() => {
                void (async () => {
                  setCreatingProgramme(true);
                  try {
                    await apiFetch('/api/v1/pastoral/programmes', {
                      method: 'POST',
                      json: {
                        title: programmeTitle.trim(),
                        durationDays: Number.parseInt(programmeDuration, 10) || 7,
                      },
                    });
                    setProgrammeTitle('');
                    push({ tone: 'success', message: tp('programmeCreated') });
                    void programmes.reload();
                  } catch (err) {
                    push({
                      tone: 'danger',
                      message:
                        err instanceof ApiError
                          ? err.message
                          : tp('couldNotCreateProgramme'),
                    });
                  } finally {
                    setCreatingProgramme(false);
                  }
                })();
              }}
            >
              {tp('newProgramme')}
            </Button>
          </div>
          <ListState
            loading={programmes.loading}
            error={programmes.error}
            forbidden={programmes.forbidden}
            isEmpty={programmes.items.length === 0}
            onRetry={() => void programmes.reload()}
            empty={{
              icon: 'book',
              title: tp('noProgrammesYet'),
              description: tp('noProgrammesBody'),
            }}
          >
            <TableWrap>
              <Table>
                <THead>
                  <TR>
                    <TH>{tp('title')}</TH>
                    <TH>{tp('status')}</TH>
                    <TH>{tp('programmeDuration')}</TH>
                    <TH>{tp('actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {programmes.items.map((p) => (
                    <TR key={p.id}>
                      <TD>
                        <div className="font-medium">{p.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {tp('shownCount', { count: p.itemCount })}
                        </div>
                      </TD>
                      <TD>
                        <StatusPill
                          tone={p.status === 'published' ? 'success' : 'neutral'}
                        >
                          {p.status}
                        </StatusPill>
                      </TD>
                      <TD>{p.durationDays ?? '—'}</TD>
                      <TD>
                        {canPublish && p.status !== 'published' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyKey === `prog-${p.id}`}
                            onClick={() => {
                              void (async () => {
                                const ok = await run(
                                  `prog-${p.id}`,
                                  () =>
                                    apiFetch(
                                      `/api/v1/pastoral/programmes/${p.id}/publish`,
                                      { method: 'POST' },
                                    ),
                                  {
                                    success: tp('programmePublished'),
                                    failure: tp('couldNotPublishProgramme'),
                                  },
                                );
                                if (ok) void programmes.reload();
                              })();
                            }}
                          >
                            {tp('publishProgramme')}
                          </Button>
                        ) : null}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </ListState>
        </Panel>
      ) : null}

      {tab === 'analytics' && canAnalytics ? (
        <Panel
          title={tp('analyticsTitle')}
          subtitle={tp('analyticsDesc')}
          actions={
            <Button
              size="sm"
              variant="secondary"
              loading={analyticsLoading}
              onClick={() => void loadAnalytics()}
            >
              {tp('refreshQueue')}
            </Button>
          }
        >
          {analyticsError ? (
            <p className="text-sm text-[color:var(--danger-ink)]">
              {analyticsError}
            </p>
          ) : analyticsLoading && !analytics ? (
            <p className="text-sm text-muted-foreground">{tp('loading')}</p>
          ) : analytics ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-md border border-border px-3 py-3">
                <p className="text-xs text-muted-foreground">
                  {tp('analyticsPublished')}
                </p>
                <p className="text-2xl font-semibold">
                  {analytics.content.publishedTotal}
                </p>
              </div>
              <div className="rounded-md border border-border px-3 py-3">
                <p className="text-xs text-muted-foreground">
                  {tp('analyticsOpenReports')}
                </p>
                <p className="text-2xl font-semibold">
                  {analytics.engagement.openReports}
                </p>
              </div>
              <div className="rounded-md border border-border px-3 py-3">
                <p className="text-xs text-muted-foreground">
                  {tp('analyticsNotices')}
                </p>
                <p className="text-2xl font-semibold">
                  {analytics.notifications.publicationNotices}
                </p>
              </div>
              <div className="rounded-md border border-border px-3 py-3 sm:col-span-2">
                <p className="text-xs text-muted-foreground">
                  {tp('analyticsReactions')}
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {Object.entries(analytics.engagement.reactionsByCode)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ') || '—'}
                </p>
              </div>
              <div className="rounded-md border border-border px-3 py-3">
                <p className="text-xs text-muted-foreground">
                  {tp('analyticsComments')}
                </p>
                <p className="mt-1 text-sm text-foreground">
                  {Object.entries(analytics.engagement.commentsByStatus)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ') || '—'}
                </p>
              </div>
              <div className="rounded-md border border-border px-3 py-3 sm:col-span-2 lg:col-span-3">
                <p className="text-xs text-muted-foreground">
                  {tp('analyticsPrivacyNote')}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">{analytics.note}</p>
              </div>
            </div>
          ) : null}
        </Panel>
      ) : null}

      {tab === 'moderate' && (canModerate || canModerateMemberPosts) ? (
        <>
      {canModerateMemberPosts ? <MemberPostsModerationClient /> : null}
      {canModerate ? (
        <Panel
          title={tp('moderationQueue')}
          subtitle={tp('moderationQueueDesc')}
          actions={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void reports.reload()}
            >
              {tp('refreshQueue')}
            </Button>
          }
        >
          <ListState
            loading={reports.loading}
            error={reports.error}
            forbidden={reports.forbidden}
            isEmpty={reports.items.length === 0}
            onRetry={() => void reports.reload()}
            empty={{
              icon: 'shield',
              title: tp('noReportsTitle'),
              description: tp('noReportsBody'),
            }}
          >
            <div className="flex flex-col gap-4">
              {reports.items.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-3 rounded-md border border-border px-4 py-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {row.comment.contentTitle}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {tp('reportedBy', {
                          name: row.reporter.displayName,
                        })}{' '}
                        · {formatDateTime(row.createdAt)}
                      </p>
                    </div>
                    <StatusPill tone="pending">{tp('reportOpen')}</StatusPill>
                  </div>
                  <blockquote className="rounded-md bg-surface-muted/50 px-3 py-2 text-sm text-foreground">
                    <p className="text-xs text-muted-foreground">
                      {row.comment.authorDisplayName}
                    </p>
                    <p className="mt-1 whitespace-pre-wrap">{row.comment.body}</p>
                  </blockquote>
                  <p className="text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {tp('reportReason')}:
                    </span>{' '}
                    {row.reason}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      loading={busyKey === `hide-${row.id}`}
                      onClick={() => {
                        void (async () => {
                          const ok = await run(
                            `hide-${row.id}`,
                            () =>
                              apiFetch(
                                `/api/v1/pastoral/moderation/reports/${row.id}`,
                                {
                                  method: 'POST',
                                  json: {
                                    action: 'resolve',
                                    commentAction: 'hide',
                                  },
                                },
                              ),
                            {
                              success: tp('reportResolvedHidden'),
                              failure: tp('couldNotResolveReport'),
                            },
                          );
                          if (ok) void reports.reload();
                        })();
                      }}
                    >
                      {tp('hideAndResolve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      loading={busyKey === `rm-${row.id}`}
                      onClick={() => {
                        void (async () => {
                          const ok = await run(
                            `rm-${row.id}`,
                            () =>
                              apiFetch(
                                `/api/v1/pastoral/moderation/reports/${row.id}`,
                                {
                                  method: 'POST',
                                  json: {
                                    action: 'resolve',
                                    commentAction: 'remove',
                                  },
                                },
                              ),
                            {
                              success: tp('reportResolvedRemoved'),
                              failure: tp('couldNotResolveReport'),
                            },
                          );
                          if (ok) void reports.reload();
                        })();
                      }}
                    >
                      {tp('removeAndResolve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={busyKey === `dismiss-${row.id}`}
                      onClick={() => {
                        void (async () => {
                          const ok = await run(
                            `dismiss-${row.id}`,
                            () =>
                              apiFetch(
                                `/api/v1/pastoral/moderation/reports/${row.id}`,
                                {
                                  method: 'POST',
                                  json: { action: 'dismiss' },
                                },
                              ),
                            {
                              success: tp('reportDismissed'),
                              failure: tp('couldNotResolveReport'),
                            },
                          );
                          if (ok) void reports.reload();
                        })();
                      }}
                    >
                      {tp('dismissReport')}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </ListState>
        </Panel>
      ) : null}
        </>
      ) : null}

      {scheduleFor ? (
        <ScheduleContentDialog
          content={scheduleFor}
          onClose={() => setScheduleFor(null)}
          onScheduled={() => {
            setScheduleFor(null);
          }}
        />
      ) : null}
    </div>
  );
}

function ScheduleContentDialog({
  content,
  onClose,
  onScheduled,
}: {
  content: PastoralContentRow;
  onClose: () => void;
  onScheduled: () => void;
}): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const [whenLocal, setWhenLocal] = useState('');

  return (
    <FormDialog
      title={tp('scheduleContent')}
      submitLabel={tp('schedule')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!whenLocal.trim()) e.when = tp('scheduleRequired');
        else {
          const d = new Date(whenLocal);
          if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) {
            e.when = tp('scheduleMustBeFuture');
          }
        }
        return e;
      }}
      onSubmit={async () => {
        const iso = new Date(whenLocal).toISOString();
        await apiFetch(`/api/v1/pastoral/contents/${content.id}/schedule`, {
          method: 'POST',
          json: { scheduledPublishAt: iso },
        });
        onScheduled();
      }}
    >
      {(errors) => (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted-foreground">
            {tp('scheduleDesc', { title: content.title })}
          </p>
          <Field label={tp('scheduledPublishAt')} required error={errors.when}>
            <Input
              type="datetime-local"
              value={whenLocal}
              onChange={(e) => setWhenLocal(e.target.value)}
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}
