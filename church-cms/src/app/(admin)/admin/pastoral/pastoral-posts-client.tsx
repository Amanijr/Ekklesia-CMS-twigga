'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, useToast } from '@/app/_ekklesia/ui';
import { ListState, useRowAction } from '../../_components/kit';
import { useApiList } from '../../_lib/use-api-list';
import { PostLightbox, type PostLightboxPost } from './post-lightbox';

export type PostsBucket =
  | 'drafts'
  | 'pending'
  | 'scheduled'
  | 'published'
  | 'archived';

const BUCKET_STATUS: Record<PostsBucket, string> = {
  drafts: 'draft,rejected',
  pending: 'pending_approval,approved',
  scheduled: 'scheduled',
  published: 'published',
  archived: 'archived,unpublished',
};

const DEFAULT_BUCKETS: PostsBucket[] = [
  'published',
  'drafts',
  'pending',
  'scheduled',
  'archived',
];

export interface PastoralPostRow {
  id: string;
  title: string;
  contentType: string;
  status: string;
  authorLabel: string | null;
  authoringUnitId: string | null;
  updatedAt: string;
  publishedAt: string | null;
  scheduledPublishAt: string | null;
  coverThumbUrl?: string | null;
  coverMediaId?: string | null;
  summary?: string | null;
  body?: string | null;
  media?: Array<{
    id: string;
    mediaAssetId?: string | null;
    altText?: string | null;
    role?: string;
  }>;
  audienceSummary?: {
    kind: 'all_members' | 'units' | 'unset';
    unitCount: number;
  };
}

function toLightbox(row: PastoralPostRow): PostLightboxPost {
  const fromMedia =
    row.media
      ?.filter((m) => m.mediaAssetId)
      .map((m) => ({
        id: m.id,
        url: `/api/v1/media/${m.mediaAssetId}/content?size=card`,
        altText: m.altText,
      })) ?? [];
  if (fromMedia.length === 0 && row.coverMediaId) {
    fromMedia.push({
      id: row.coverMediaId,
      url: `/api/v1/media/${row.coverMediaId}/content?size=card`,
      altText: null,
    });
  }
  if (fromMedia.length === 0 && row.coverThumbUrl) {
    fromMedia.push({
      id: 'cover',
      url: row.coverThumbUrl.replace('size=thumb', 'size=card'),
      altText: null,
    });
  }
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    contentType: row.contentType,
    authorLabel: row.authorLabel,
    summary: row.summary,
    body: row.body,
    publishedAt: row.publishedAt,
    updatedAt: row.updatedAt,
    media: fromMedia,
  };
}

function bucketLabelKey(
  b: PostsBucket,
):
  | 'postsStatusDrafts'
  | 'postsStatusPending'
  | 'postsStatusScheduled'
  | 'postsStatusPublished'
  | 'postsStatusArchived' {
  if (b === 'drafts') return 'postsStatusDrafts';
  if (b === 'pending') return 'postsStatusPending';
  if (b === 'scheduled') return 'postsStatusScheduled';
  if (b === 'published') return 'postsStatusPublished';
  return 'postsStatusArchived';
}

export function PastoralPostsClient({
  canPublish,
  canSchedule,
  canDelete = false,
  canSubmit = false,
  canDuplicate = false,
  initialBucket = 'published',
  buckets = DEFAULT_BUCKETS,
  showNewPost = false,
  onNewPost,
  onSchedule,
}: {
  canPublish: boolean;
  canSchedule: boolean;
  canDelete?: boolean;
  canSubmit?: boolean;
  canDuplicate?: boolean;
  initialBucket?: PostsBucket;
  buckets?: PostsBucket[];
  showNewPost?: boolean;
  onNewPost?: () => void;
  onSchedule: (row: PastoralPostRow) => void;
}): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const router = useRouter();
  const { push } = useToast();
  const { busyKey, run } = useRowAction();
  const [bucket, setBucket] = useState<PostsBucket>(initialBucket);
  const [lightbox, setLightbox] = useState<PostLightboxPost | null>(null);
  const [selectedRow, setSelectedRow] = useState<PastoralPostRow | null>(null);

  const url = useMemo(() => {
    const params = new URLSearchParams();
    params.set('status', BUCKET_STATUS[bucket]);
    params.set('limit', '50');
    return `/api/v1/pastoral/contents?${params.toString()}`;
  }, [bucket]);

  const list = useApiList<PastoralPostRow>(url);

  const openPost = async (row: PastoralPostRow) => {
    setSelectedRow(row);
    setLightbox(toLightbox(row));
    try {
      const full = await apiFetch<PastoralPostRow>(
        `/api/v1/pastoral/contents/${row.id}`,
      );
      const merged = { ...row, ...full };
      setSelectedRow(merged);
      setLightbox(toLightbox(merged));
    } catch {
      /* keep thumb-based lightbox */
    }
  };

  const closeLightbox = () => {
    setLightbox(null);
    setSelectedRow(null);
  };

  return (
    <section
      aria-label={tp('tabPosts')}
      className="mx-auto flex w-full max-w-[42rem] flex-col gap-0 sm:max-w-[54rem]"
    >
      <div className="flex items-center gap-3 border-b border-border/70 px-1 pb-0">
        <div
          className="flex min-w-0 flex-1 gap-0 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label={tp('tabPosts')}
        >
          {buckets.map((b) => {
            const selected = bucket === b;
            return (
              <button
                key={b}
                type="button"
                role="tab"
                aria-selected={selected}
                className={
                  'relative shrink-0 px-3 py-3 text-sm font-medium transition-colors focus-ring ' +
                  (selected
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground')
                }
                onClick={() => setBucket(b)}
              >
                {tp(bucketLabelKey(b))}
                {selected ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
        {showNewPost && onNewPost ? (
          <Button
            size="sm"
            variant="gold"
            iconLeft="plus"
            className="shrink-0"
            onClick={onNewPost}
          >
            {tp('quickPost')}
          </Button>
        ) : null}
      </div>

      <ListState
        loading={list.loading}
        error={list.error}
        forbidden={list.forbidden}
        isEmpty={list.items.length === 0}
        onRetry={() => void list.reload()}
        empty={{
          icon: 'image',
          title:
            bucket === 'drafts' ? tp('noDraftsYet') : tp('postsEmptyTitle'),
          description:
            bucket === 'drafts' ? tp('noDraftsBody') : tp('postsEmptyBody'),
        }}
      >
        <div className="grid grid-cols-3 gap-px bg-border/50">
          {list.items.map((row) => (
            <button
              key={row.id}
              type="button"
              className="group relative aspect-square overflow-hidden bg-surface-muted focus-ring active:opacity-90"
              onClick={() => void openPost(row)}
              aria-label={row.title}
            >
              {row.coverThumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={row.coverThumbUrl}
                  alt=""
                  className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                />
              ) : (
                <span className="flex h-full w-full items-center justify-center px-2 text-center text-[0.65rem] leading-tight text-muted-foreground sm:text-xs">
                  {row.title}
                </span>
              )}
              {row.status !== 'published' ? (
                <span className="pointer-events-none absolute left-1.5 top-1.5 rounded bg-black/55 px-1.5 py-0.5 text-[0.6rem] font-medium uppercase tracking-wide text-white">
                  {row.status === 'draft'
                    ? tp('postsStatusDrafts')
                    : row.status === 'scheduled'
                      ? tp('postsStatusScheduled')
                      : row.status === 'pending_approval' ||
                          row.status === 'approved'
                        ? tp('postsStatusPending')
                        : row.status}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </ListState>

      {lightbox && selectedRow ? (
        <PostLightbox
          post={lightbox}
          busy={Boolean(busyKey)}
          onClose={closeLightbox}
          onEdit={() => {
            router.push(`/admin/pastoral/compose/${selectedRow.id}`);
          }}
          onPreview={() => {
            void (async () => {
              try {
                const link = await apiFetch<{ url: string }>(
                  `/api/v1/pastoral/contents/${selectedRow.id}/preview-links`,
                  { method: 'POST' },
                );
                window.open(link.url, '_blank', 'noopener,noreferrer');
              } catch (err) {
                push({
                  tone: 'danger',
                  message:
                    err instanceof ApiError
                      ? err.message
                      : tp('postsPreviewFailed'),
                });
              }
            })();
          }}
          onPublish={
            canPublish &&
            (selectedRow.status === 'draft' ||
              selectedRow.status === 'scheduled' ||
              selectedRow.status === 'unpublished' ||
              selectedRow.status === 'approved')
              ? () => {
                  void run(
                    `pub-${selectedRow.id}`,
                    async () => {
                      await apiFetch(
                        `/api/v1/pastoral/contents/${selectedRow.id}/publish`,
                        { method: 'POST' },
                      );
                      closeLightbox();
                      void list.reload();
                    },
                    {
                      success: tp('contentPublished'),
                      failure: tp('couldNotPublish'),
                    },
                  );
                }
              : undefined
          }
          onSubmit={
            canSubmit &&
            (selectedRow.status === 'draft' ||
              selectedRow.status === 'rejected')
              ? () => {
                  void run(
                    `submit-${selectedRow.id}`,
                    async () => {
                      await apiFetch(
                        `/api/v1/pastoral/contents/${selectedRow.id}/submit`,
                        { method: 'POST' },
                      );
                      closeLightbox();
                      setBucket('pending');
                      void list.reload();
                    },
                    {
                      success: tp('submittedForApproval'),
                      failure: tp('couldNotSubmit'),
                    },
                  );
                }
              : undefined
          }
          onSchedule={
            canSchedule &&
            (selectedRow.status === 'draft' ||
              selectedRow.status === 'approved' ||
              selectedRow.status === 'scheduled' ||
              selectedRow.status === 'unpublished')
              ? () => {
                  onSchedule(selectedRow);
                  closeLightbox();
                }
              : undefined
          }
          onDuplicate={
            canDuplicate
              ? () => {
                  void run(
                    `dup-${selectedRow.id}`,
                    async () => {
                      await apiFetch(
                        `/api/v1/pastoral/contents/${selectedRow.id}/duplicate`,
                        { method: 'POST' },
                      );
                      closeLightbox();
                      setBucket('drafts');
                      void list.reload();
                    },
                    {
                      success: tp('draftDuplicated'),
                      failure: tp('couldNotDuplicate'),
                    },
                  );
                }
              : undefined
          }
          onUnpublish={
            canPublish &&
            (selectedRow.status === 'published' ||
              selectedRow.status === 'scheduled')
              ? () => {
                  void run(
                    `unpub-${selectedRow.id}`,
                    async () => {
                      await apiFetch(
                        `/api/v1/pastoral/contents/${selectedRow.id}/unpublish`,
                        { method: 'POST' },
                      );
                      closeLightbox();
                      void list.reload();
                    },
                    {
                      success: tp('contentUnpublished'),
                      failure: tp('couldNotUnpublish'),
                    },
                  );
                }
              : undefined
          }
          onDelete={
            canDelete
              ? () => {
                  if (
                    !window.confirm(
                      tp('deleteContentConfirm', {
                        title: selectedRow.title,
                      }),
                    )
                  ) {
                    return;
                  }
                  void run(
                    `del-${selectedRow.id}`,
                    async () => {
                      await apiFetch(
                        `/api/v1/pastoral/contents/${selectedRow.id}`,
                        { method: 'DELETE' },
                      );
                      closeLightbox();
                      void list.reload();
                    },
                    {
                      success: tp('contentDeleted'),
                      failure: tp('couldNotDeleteContent'),
                    },
                  );
                }
              : undefined
          }
        />
      ) : null}
    </section>
  );
}
