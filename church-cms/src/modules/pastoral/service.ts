import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import {
  conflict,
  forbidden,
  notFound,
  requiresApproval,
  validationFailed,
} from '@/platform/errors';
import {
  approverPermissionsForSubject,
  emitWorkflowNotifications,
  findUsersWithAnyPermission,
} from '@/modules/governance/workflow-notifications';
import {
  cancelApprovalRequest,
  findPendingApprovalBySubject,
  insertApprovalRequest,
  recordApprovalDecision,
} from '@/modules/governance/repository';
import {
  PASTORAL_AUDIENCE_TYPES,
  PASTORAL_BODY_FORMATS,
  PASTORAL_CONTENT_TYPES,
  PASTORAL_MEDIA_ROLES,
  isPastoralEditableStatus,
  type PastoralAudienceType,
  type PastoralBodyFormat,
  type PastoralContentType,
  type PastoralMediaRole,
} from './constants';
import { toPastoralContentResponse } from './mappers';
import {
  assertCanApprovePastoralContent,
  assertCanPublishPastoralContent,
  assertCanReadPastoralContent,
  assertCanSchedulePastoralContent,
  assertCanWritePastoralContent,
} from './policies';
import { assertCanPostAs } from './post-as';
import { getActiveVenueOrThrow } from './venues';
import * as repo from './repository';
import type {
  CreatePastoralContentBody,
  ListPastoralContentsQuery,
  LiveEditPastoralContentBody,
  SchedulePastoralContentBody,
  UpdatePastoralContentBody,
} from './schemas';
import { detectLiveEditRisks, diffPastoralSnapshots } from './live-edit';
import { isTextPostBackgroundId } from './text-post-backgrounds';

function isChurchWideAudience(
  audiences: { audienceType: string }[],
): boolean {
  if (audiences.length === 0) return true;
  return audiences.some((a) => a.audienceType === 'all_members');
}

function asContentType(value: string): PastoralContentType {
  return (PASTORAL_CONTENT_TYPES as readonly string[]).includes(value)
    ? (value as PastoralContentType)
    : 'devotional';
}

function asBodyFormat(value: string | null | undefined): PastoralBodyFormat | undefined {
  if (!value) return undefined;
  return (PASTORAL_BODY_FORMATS as readonly string[]).includes(value)
    ? (value as PastoralBodyFormat)
    : undefined;
}

function asAudienceType(value: string): PastoralAudienceType {
  return (PASTORAL_AUDIENCE_TYPES as readonly string[]).includes(value)
    ? (value as PastoralAudienceType)
    : 'all_members';
}

function asMediaRole(value: string): PastoralMediaRole | undefined {
  return (PASTORAL_MEDIA_ROLES as readonly string[]).includes(value)
    ? (value as PastoralMediaRole)
    : undefined;
}

async function contentResponse(ctx: Ctx, id: string) {
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  const [audiences, media, translations, ministryTags] = await Promise.all([
    repo.listPastoralContentAudiences(db, ctx, id),
    repo.listPastoralContentMedia(db, ctx, id),
    repo.listPastoralContentTranslations(db, ctx, id),
    repo.listPastoralContentMinistryTags(db, ctx, id),
  ]);
  return toPastoralContentResponse(row, audiences, media, {
    translations,
    ministryTags,
  });
}

function audienceSummary(
  audiences: Array<{ audienceType: string; organisationalUnitId: string | null }>,
): { kind: 'all_members' | 'units' | 'unset'; unitCount: number } {
  if (audiences.length === 0) return { kind: 'unset', unitCount: 0 };
  if (audiences.some((a) => a.audienceType === 'all_members')) {
    return { kind: 'all_members', unitCount: 0 };
  }
  return {
    kind: 'units',
    unitCount: audiences.filter((a) => a.audienceType === 'organisational_unit')
      .length,
  };
}

export async function listPastoralContents(
  ctx: Ctx,
  query: ListPastoralContentsQuery,
) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const rows = await repo.listPastoralContents(db, ctx, query);
  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  const ids = page.map((r) => r.id);
  const audiences = await repo.listAudiencesForContents(db, ctx, ids);
  const byContent = new Map<string, typeof audiences>();
  for (const a of audiences) {
    const list = byContent.get(a.contentId) ?? [];
    list.push(a);
    byContent.set(a.contentId, list);
  }

  const data = page.map((row) => {
    const rowAudiences = byContent.get(row.id) ?? [];
    const base = toPastoralContentResponse(row, rowAudiences);
    return {
      ...base,
      coverThumbUrl: row.coverMediaId
        ? `/api/v1/media/${row.coverMediaId}/content?size=thumb`
        : null,
      audienceSummary: audienceSummary(rowAudiences),
      surfaces: {
        home: row.showInHome,
        spiritualGrowth: row.showInSpiritualGrowth,
        notification: row.showInHome,
      },
    };
  });

  const last = page[page.length - 1];
  return {
    data,
    meta: {
      nextCursor:
        hasMore && last
          ? repo.encodeListCursor({ updatedAt: last.updatedAt, id: last.id })
          : null,
    },
  };
}

export async function getPastoralContent(ctx: Ctx, id: string) {
  assertCanReadPastoralContent(ctx);
  return contentResponse(ctx, id);
}

async function validateComposerLinks(
  ctx: Ctx,
  body: CreatePastoralContentBody | UpdatePastoralContentBody,
) {
  const authoring =
    body.authoringUnitId !== undefined
      ? body.authoringUnitId
      : body.organisationalUnitId;
  if (authoring !== undefined) {
    await assertCanPostAs(ctx, authoring);
  }
  if (body.venueId) {
    await getActiveVenueOrThrow(ctx, body.venueId);
  }
  if (body.eventId) {
    const { getEnv } = await import('@/platform/config/env');
    const { eventExistsTwigga } = await import('./studio-twigga');
      if (!(await eventExistsTwigga(ctx, body.eventId))) {
        throw validationFailed([
          {
            field: 'eventId',
            code: 'invalid',
            message: 'Event not found in this church',
          },
        ]);
      }
  }
  if (body.ministryTagIds && body.ministryTagIds.length > 0) {
    const { getEnv } = await import('@/platform/config/env');
    const { unitsExistTwigga } = await import('./studio-twigga');
      if (!(await unitsExistTwigga(ctx, body.ministryTagIds))) {
        throw validationFailed([
          {
            field: 'ministryTagIds',
            code: 'invalid',
            message: 'One or more ministry tags are invalid for this church',
          },
        ]);
      }
  }
}

export async function createPastoralContent(
  ctx: Ctx,
  body: CreatePastoralContentBody,
) {
  assertCanWritePastoralContent(ctx);
  await validateComposerLinks(ctx, body);
  const db = getDb();
  const id = await repo.insertPastoralContent(db, ctx, body);
  await writeAudit(db, ctx, {
    action: 'pastoral.content.created',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: {
      contentType: body.contentType,
      sourceKind: body.sourceKind ?? 'native',
    },
  });
  return contentResponse(ctx, id);
}

export async function updatePastoralContent(
  ctx: Ctx,
  id: string,
  body: UpdatePastoralContentBody,
) {
  assertCanWritePastoralContent(ctx);
  await validateComposerLinks(ctx, body);
  const db = getDb();
  const existing = await repo.getPastoralContent(db, ctx, id);
  if (!existing) throw notFound();
  if (!isPastoralEditableStatus(existing.status)) {
    throw conflict(
      'Only draft, rejected, or unpublished pastoral content can be edited before publish workflows run. Use live edit for published posts.',
    );
  }

  const [audiences, media, translations, ministryTags] = await Promise.all([
    repo.listPastoralContentAudiences(db, ctx, id),
    repo.listPastoralContentMedia(db, ctx, id),
    repo.listPastoralContentTranslations(db, ctx, id),
    repo.listPastoralContentMinistryTags(db, ctx, id),
  ]);
  const version = await repo.insertContentVersion(
    db,
    ctx,
    id,
    repo.snapshotFromContent(existing, audiences, media, {
      translations,
      ministryTags,
    }),
  );

  await repo.updatePastoralContent(db, ctx, id, body);
  if (existing.status === 'rejected') {
    await repo.setPastoralContentStatus(db, ctx, id, 'draft');
  }
  await writeAudit(db, ctx, {
    action: 'pastoral.content.updated',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { fields: Object.keys(body), versionNo: version.versionNo },
  });
  return contentResponse(ctx, id);
}

export async function listPastoralContentVersions(ctx: Ctx, id: string) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const existing = await repo.getPastoralContent(db, ctx, id);
  if (!existing) throw notFound();
  const rows = await repo.listContentVersions(db, ctx, id);
  return {
    data: rows.map((row) => ({
      id: row.id,
      versionNo: row.versionNo,
      createdAt: row.createdAt.toISOString(),
      createdBy: row.createdBy,
    })),
  };
}

/**
 * Publisher live-edit for published/scheduled posts. Risky changes → 409
 * requires_approval. Never sends a member notification.
 */
export async function liveEditPastoralContent(
  ctx: Ctx,
  id: string,
  body: LiveEditPastoralContentBody,
) {
  assertCanPublishPastoralContent(ctx);
  await validateComposerLinks(ctx, body);
  const db = getDb();
  const existing = await repo.getPastoralContent(db, ctx, id);
  if (!existing) throw notFound();
  if (existing.status !== 'published' && existing.status !== 'scheduled') {
    throw conflict(
      'Live edit is only available for published or scheduled pastoral content.',
    );
  }

  const [audiences, media, translations, ministryTags] = await Promise.all([
    repo.listPastoralContentAudiences(db, ctx, id),
    repo.listPastoralContentMedia(db, ctx, id),
    repo.listPastoralContentTranslations(db, ctx, id),
    repo.listPastoralContentMinistryTags(db, ctx, id),
  ]);

  const risks = detectLiveEditRisks({
    existing: {
      contentType: existing.contentType,
      authoringUnitId: existing.authoringUnitId,
      organisationalUnitId: existing.organisationalUnitId,
      showInHome: existing.showInHome,
    },
    existingAudiences: audiences,
    body,
  });
  if (risks.length > 0) {
    throw requiresApproval(
      'This change requires approval. Unpublish, apply the change, then submit again.',
      risks.map((r) => ({
        field: r.field,
        code: r.code,
        message: r.message,
      })),
    );
  }

  const version = await repo.insertContentVersion(
    db,
    ctx,
    id,
    repo.snapshotFromContent(existing, audiences, media, {
      translations,
      ministryTags,
    }),
  );

  await repo.updatePastoralContent(db, ctx, id, body, { markLiveEdited: true });
  await writeAudit(db, ctx, {
    action: 'pastoral_content.live_edited',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: {
      fields: Object.keys(body),
      versionNo: version.versionNo,
      status: existing.status,
    },
  });
  if (existing.status === 'published') {
    void import('@/modules/member-home/feed-cards').then(({ syncMemberFeedCard }) =>
      syncMemberFeedCard(ctx, 'pastoral', id),
    );
  }
  return contentResponse(ctx, id);
}

export async function diffPastoralContentVersions(
  ctx: Ctx,
  id: string,
  versionA: number,
  versionB: number,
) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const existing = await repo.getPastoralContent(db, ctx, id);
  if (!existing) throw notFound();
  if (
    !Number.isInteger(versionA) ||
    !Number.isInteger(versionB) ||
    versionA < 1 ||
    versionB < 1
  ) {
    throw validationFailed([
      {
        field: 'version',
        code: 'invalid',
        message: 'Version numbers must be positive integers',
      },
    ]);
  }
  const [a, b] = await Promise.all([
    repo.getContentVersionByNo(db, ctx, id, versionA),
    repo.getContentVersionByNo(db, ctx, id, versionB),
  ]);
  if (!a || !b) throw notFound();
  const before = a.snapshot as Record<string, unknown>;
  const after = b.snapshot as Record<string, unknown>;
  return {
    contentId: id,
    fromVersion: a.versionNo,
    toVersion: b.versionNo,
    fields: diffPastoralSnapshots(before, after),
  };
}

export async function restorePastoralContentVersion(
  ctx: Ctx,
  id: string,
  versionId: string,
) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const existing = await repo.getPastoralContent(db, ctx, id);
  if (!existing) throw notFound();
  if (!isPastoralEditableStatus(existing.status)) {
    throw conflict(
      'Only draft, rejected, or unpublished pastoral content can be restored from a revision.',
    );
  }
  const version = await repo.getContentVersion(db, ctx, id, versionId);
  if (!version) throw notFound();

  const snapshot = version.snapshot as Record<string, unknown>;
  const body = restoreBodyFromSnapshot(snapshot);
  const [audiences, media, translations, ministryTags] = await Promise.all([
    repo.listPastoralContentAudiences(db, ctx, id),
    repo.listPastoralContentMedia(db, ctx, id),
    repo.listPastoralContentTranslations(db, ctx, id),
    repo.listPastoralContentMinistryTags(db, ctx, id),
  ]);
  await repo.insertContentVersion(
    db,
    ctx,
    id,
    repo.snapshotFromContent(existing, audiences, media, {
      translations,
      ministryTags,
    }),
  );
  await repo.updatePastoralContent(db, ctx, id, body);
  if (existing.status === 'rejected') {
    await repo.setPastoralContentStatus(db, ctx, id, 'draft');
  }
  await writeAudit(db, ctx, {
    action: 'pastoral.content.version_restored',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { versionId, versionNo: version.versionNo },
  });
  return contentResponse(ctx, id);
}

export async function duplicatePastoralContent(ctx: Ctx, id: string) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const existing = await repo.getPastoralContent(db, ctx, id);
  if (!existing) throw notFound();
  const [audiences, media] = await Promise.all([
    repo.listPastoralContentAudiences(db, ctx, id),
    repo.listPastoralContentMedia(db, ctx, id),
  ]);

  const copyId = await repo.insertPastoralContent(db, ctx, {
    contentType: asContentType(existing.contentType),
    title: `${existing.title} (copy)`,
    summary: existing.summary ?? undefined,
    body: existing.body ?? undefined,
    bodyFormat: asBodyFormat(existing.bodyFormat),
    scriptureReferences: (existing.scriptureReferences as string[]) ?? undefined,
    reflectionQuestions: (existing.reflectionQuestions as string[]) ?? undefined,
    prayerPoints: (existing.prayerPoints as string[]) ?? undefined,
    verseText: existing.verseText ?? undefined,
    bibleTranslation: existing.bibleTranslation ?? undefined,
    speakerName: existing.speakerName ?? undefined,
    sermonDate: existing.sermonDate ?? undefined,
    authorLabel: existing.authorLabel ?? undefined,
    estimatedReadMinutes: existing.estimatedReadMinutes ?? undefined,
    durationSeconds: existing.durationSeconds ?? undefined,
    coverMediaId: existing.coverMediaId ?? undefined,
    textBackgroundId: isTextPostBackgroundId(existing.textBackgroundId)
      ? existing.textBackgroundId
      : undefined,
    categoryId: existing.categoryId ?? undefined,
    seriesId: existing.seriesId ?? undefined,
    organisationalUnitId: existing.organisationalUnitId ?? undefined,
    sourceKind: 'native',
    showInHome: existing.showInHome,
    showInSpiritualGrowth: existing.showInSpiritualGrowth,
    reactionsEnabled: existing.reactionsEnabled,
    commentsEnabled: existing.commentsEnabled,
    repliesEnabled: existing.repliesEnabled,
    audiences:
      audiences.length > 0
        ? audiences.map((a) => ({
            audienceType: asAudienceType(a.audienceType),
            organisationalUnitId: a.organisationalUnitId ?? undefined,
          }))
        : undefined,
    media:
      media.length > 0
        ? media
            .map((m, i) => ({
              mediaAssetId: m.mediaAssetId ?? undefined,
              role: asMediaRole(m.role),
              sortOrder: m.sortOrder ?? i,
              altText: m.altText ?? undefined,
              aspect: ((): '16:9' | '4:5' | '1:1' | undefined => {
              if (m.aspect === '16:9' || m.aspect === '4:5' || m.aspect === '1:1') {
                return m.aspect;
              }
              return undefined;
            })(),
              focal:
                m.focalX != null && m.focalY != null
                  ? { x: Number(m.focalX), y: Number(m.focalY) }
                  : undefined,
              posterMediaAssetId: m.posterMediaAssetId ?? undefined,
              external:
                m.externalUrl != null
                  ? { url: m.externalUrl }
                  : undefined,
            }))
            .filter((m) => m.mediaAssetId || m.external)
        : undefined,
  });

  await writeAudit(db, ctx, {
    action: 'pastoral.content.duplicated',
    entityType: 'pastoral_content',
    entityId: copyId,
    metadata: { sourceId: id },
  });
  return contentResponse(ctx, copyId);
}

function restoreBodyFromSnapshot(
  snapshot: Record<string, unknown>,
): UpdatePastoralContentBody {
  const str = (key: string) =>
    typeof snapshot[key] === 'string' ? (snapshot[key] as string) : undefined;
  const bool = (key: string) =>
    typeof snapshot[key] === 'boolean' ? (snapshot[key] as boolean) : undefined;
  const num = (key: string) =>
    typeof snapshot[key] === 'number' ? (snapshot[key] as number) : undefined;
  const strList = (key: string) =>
    Array.isArray(snapshot[key])
      ? (snapshot[key] as unknown[]).filter(
          (v): v is string => typeof v === 'string',
        )
      : undefined;

  const contentTypeRaw = str('contentType');
  const bodyFormatRaw = str('bodyFormat');
  return {
    contentType: contentTypeRaw ? asContentType(contentTypeRaw) : undefined,
    title: str('title'),
    summary: str('summary'),
    body: str('body'),
    bodyFormat: asBodyFormat(bodyFormatRaw),
    scriptureReferences: strList('scriptureReferences'),
    reflectionQuestions: strList('reflectionQuestions'),
    prayerPoints: strList('prayerPoints'),
    verseText: str('verseText'),
    bibleTranslation: str('bibleTranslation'),
    speakerName: str('speakerName'),
    sermonDate: str('sermonDate'),
    authorLabel: str('authorLabel'),
    estimatedReadMinutes: num('estimatedReadMinutes'),
    durationSeconds: num('durationSeconds'),
    coverMediaId: str('coverMediaId'),
    categoryId: str('categoryId'),
    seriesId: str('seriesId'),
    organisationalUnitId: str('organisationalUnitId'),
    showInHome: bool('showInHome'),
    showInSpiritualGrowth: bool('showInSpiritualGrowth'),
    reactionsEnabled: bool('reactionsEnabled'),
    commentsEnabled: bool('commentsEnabled'),
    repliesEnabled: bool('repliesEnabled'),
  };
}

/** Church-wide drafts enter the approvals inbox (dual-control). */
export async function submitPastoralContent(ctx: Ctx, id: string) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  if (
    row.status !== 'draft' &&
    row.status !== 'rejected' &&
    row.status !== 'unpublished'
  ) {
    throw conflict(
      'Only draft, rejected, or unpublished pastoral content can be submitted for approval.',
    );
  }
  const audiences = await repo.listPastoralContentAudiences(db, ctx, id);
  if (!isChurchWideAudience(audiences)) {
    throw conflict(
      'Unit-scoped pastoral content can be published directly; submit is for church-wide targeting.',
    );
  }
  const existing = await findPendingApprovalBySubject(
    db,
    ctx,
    'pastoral_content',
    id,
  );
  if (existing) {
    throw conflict('A pending approval request already exists for this content.');
  }

  const approvalId = await insertApprovalRequest(db, ctx, 'pastoral_content', id);
  await repo.setPastoralContentStatus(db, ctx, id, 'pending_approval');
  await writeAudit(db, ctx, {
    action: 'pastoral.content.submitted',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { approvalRequestId: approvalId },
  });
  void (async () => {
    const approvers = await findUsersWithAnyPermission(
      db,
      ctx.churchId,
      approverPermissionsForSubject('pastoral_content'),
      [ctx.actor.userAccountId],
    );
    await emitWorkflowNotifications({
      ctx,
      recipientUserIds: approvers,
      kind: 'approval_requested',
      tone: 'warning',
      title: `Pastoral post awaiting approval: ${row.title}`,
      body: row.summary?.slice(0, 180) ?? row.contentType,
      href: `/admin/approvals?inspect=${approvalId}`,
      subjectType: 'pastoral_content',
      subjectId: id,
      sms: { type: 'review_needed', kindLabel: 'pastoral post' },
    });
  })();
  return {
    content: await contentResponse(ctx, id),
    approvalRequestId: approvalId,
  };
}

/**
 * Unit-scoped: publish from draft with pastoral_content:publish.
 * Church-wide: publish_direct from draft if actor has publish; otherwise submit.
 */
export async function publishPastoralContent(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  if (row.status === 'published') {
    throw conflict('Pastoral content is already published.');
  }
  if (row.status === 'archived') {
    throw conflict('Archived pastoral content cannot be published.');
  }
  if (row.status === 'rejected') {
    throw conflict('Rejected pastoral content must be re-drafted or re-submitted.');
  }
  if (row.status === 'pending_approval') {
    throw conflict(
      'Pastoral content is awaiting approval — decide via /approval-requests.',
    );
  }
  if (
    row.status !== 'draft' &&
    row.status !== 'approved' &&
    row.status !== 'scheduled' &&
    row.status !== 'unpublished'
  ) {
    throw conflict(`Cannot publish pastoral content in status ${row.status}.`);
  }

  const mediaLinks = await repo.listPastoralContentMedia(db, ctx, id);
  const { assertImageVariantsReady } = await import('@/modules/media');
  await assertImageVariantsReady(ctx, [
    row.coverMediaId,
    ...mediaLinks.map((m) => m.mediaAssetId),
  ]);

  const audiences = await repo.listPastoralContentAudiences(db, ctx, id);
  const churchWide = isChurchWideAudience(audiences);
  await repo.publishPastoralContentRow(db, ctx, id);
  await writeAudit(db, ctx, {
    action: churchWide
      ? 'pastoral.content.publish_direct'
      : 'pastoral.content.published',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { churchWide, fromStatus: row.status },
  });
  const published = await repo.getPastoralContent(db, ctx, id);
  if (published) {
    const { recordPublicationNotice } = await import('./notices');
    void recordPublicationNotice(ctx, published).catch(() => undefined);
  }
  void import('@/modules/member-home/feed-cards').then(({ syncMemberFeedCard }) =>
    syncMemberFeedCard(ctx, 'pastoral', id),
  );
  return contentResponse(ctx, id);
}

export async function schedulePastoralContent(
  ctx: Ctx,
  id: string,
  body: SchedulePastoralContentBody,
) {
  assertCanSchedulePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  if (
    row.status !== 'draft' &&
    row.status !== 'approved' &&
    row.status !== 'scheduled' &&
    row.status !== 'unpublished'
  ) {
    throw conflict(
      'Only draft, approved, scheduled, or unpublished pastoral content can be scheduled.',
    );
  }
  const when = new Date(body.scheduledPublishAt);
  await repo.schedulePastoralContentRow(db, ctx, id, when);
  await writeAudit(db, ctx, {
    action: 'pastoral.content.scheduled',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { scheduledPublishAt: when.toISOString() },
  });
  return contentResponse(ctx, id);
}

export async function unpublishPastoralContent(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  if (row.status !== 'published' && row.status !== 'scheduled') {
    throw conflict('Only published or scheduled pastoral content can be unpublished.');
  }
  await repo.setPastoralContentStatus(db, ctx, id, 'unpublished', {
    unpublishedAt: new Date(),
    scheduledPublishAt: null,
  });
  await writeAudit(db, ctx, {
    action: 'pastoral.content.unpublished',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { fromStatus: row.status },
  });
  void import('@/modules/member-home/feed-cards').then(({ deleteMemberFeedCard }) =>
    deleteMemberFeedCard(ctx, 'pastoral', id),
  );
  return contentResponse(ctx, id);
}

/**
 * Soft-delete a pastoral post or draft. Removes it from studio lists and the feed.
 * Cancels a pending approval request when present.
 */
export async function deletePastoralContent(ctx: Ctx, id: string) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();

  if (row.status === 'pending_approval') {
    const approval = await findPendingApprovalBySubject(
      db,
      ctx,
      'pastoral_content',
      id,
    );
    if (approval) {
      await cancelApprovalRequest(db, ctx, approval.id);
    }
  }

  const ok = await repo.softDeletePastoralContent(db, ctx, id);
  if (!ok) throw notFound();

  await writeAudit(db, ctx, {
    action: 'pastoral.content.deleted',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { fromStatus: row.status, title: row.title },
  });
  void import('@/modules/member-home/feed-cards').then(({ deleteMemberFeedCard }) =>
    deleteMemberFeedCard(ctx, 'pastoral', id),
  );

  return { ok: true as const, id };
}

/** Requester withdraws a pending submission back to draft. */
export async function withdrawPastoralContent(ctx: Ctx, id: string) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  if (row.status !== 'pending_approval') {
    throw conflict('Only pending_approval pastoral content can be withdrawn.');
  }
  const approval = await findPendingApprovalBySubject(
    db,
    ctx,
    'pastoral_content',
    id,
  );
  if (approval && approval.requestedByUserId !== ctx.actor.userAccountId) {
    throw forbidden('Only the requester can withdraw this submission.');
  }
  if (approval) {
    await cancelApprovalRequest(db, ctx, approval.id);
  }
  await repo.setPastoralContentStatus(db, ctx, id, 'draft', {
    publishedAt: null,
    scheduledPublishAt: null,
  });
  await writeAudit(db, ctx, {
    action: 'pastoral.content.withdrawn',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: { approvalRequestId: approval?.id ?? null },
  });
  return contentResponse(ctx, id);
}

export async function rejectPastoralContent(
  ctx: Ctx,
  id: string,
  note?: string,
) {
  assertCanApprovePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, id);
  if (!row) throw notFound();
  if (row.status !== 'pending_approval') {
    throw conflict('Only pending_approval pastoral content can be rejected here.');
  }

  const approval = await findPendingApprovalBySubject(
    db,
    ctx,
    'pastoral_content',
    id,
  );
  if (approval && approval.requestedByUserId === ctx.actor.userAccountId) {
    throw forbidden('You cannot decide on a request you submitted.');
  }
  if (approval) {
    await recordApprovalDecision(db, ctx, approval.id, 'reject', note);
  }

  await repo.setPastoralContentStatus(db, ctx, id, 'rejected', {
    publishedAt: null,
    scheduledPublishAt: null,
  });
  await writeAudit(db, ctx, {
    action: 'pastoral.content.rejected',
    entityType: 'pastoral_content',
    entityId: id,
    metadata: {
      via: 'pastoral.reject',
      approvalRequestId: approval?.id ?? null,
      note: note ?? null,
    },
  });
  return contentResponse(ctx, id);
}

/** Called from governance withdrawApprovalRequest when requester cancels pending approval. */
export async function withdrawSubmittedPastoralContent(
  ctx: Ctx,
  contentId: string,
) {
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();
  if (row.status === 'pending_approval') {
    await repo.setPastoralContentStatus(db, ctx, contentId, 'draft', {
      publishedAt: null,
    });
  }
}

/** Called from governance decideApproval for subjectType=pastoral_content. */
export async function applyPastoralContentApprovalDecision(
  ctx: Ctx,
  contentId: string,
  action: 'approve' | 'reject' | 'request_changes',
) {
  assertCanApprovePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();
  if (row.status !== 'pending_approval') {
    throw conflict('Pastoral content is not awaiting approval.');
  }
  if (action === 'approve') {
    if (row.scheduledPublishAt && row.scheduledPublishAt.getTime() > Date.now()) {
      await repo.schedulePastoralContentRow(db, ctx, contentId, row.scheduledPublishAt);
      await writeAudit(db, ctx, {
        action: 'pastoral.content.approved_scheduled',
        entityType: 'pastoral_content',
        entityId: contentId,
        metadata: {
          via: 'approval',
          scheduledPublishAt: row.scheduledPublishAt.toISOString(),
        },
      });
    } else {
      await repo.publishPastoralContentRow(db, ctx, contentId);
      await writeAudit(db, ctx, {
        action: 'pastoral.content.published',
        entityType: 'pastoral_content',
        entityId: contentId,
        metadata: { via: 'approval' },
      });
      const published = await repo.getPastoralContent(db, ctx, contentId);
      if (published) {
        const { recordPublicationNotice } = await import('./notices');
        void recordPublicationNotice(ctx, published).catch(() => undefined);
      }
    }
  } else if (action === 'request_changes') {
    await repo.setPastoralContentStatus(db, ctx, contentId, 'draft', {
      publishedAt: null,
      scheduledPublishAt: null,
    });
    await writeAudit(db, ctx, {
      action: 'pastoral.content.changes_requested',
      entityType: 'pastoral_content',
      entityId: contentId,
      metadata: { via: 'approval' },
    });
  } else {
    await repo.setPastoralContentStatus(db, ctx, contentId, 'rejected', {
      publishedAt: null,
      scheduledPublishAt: null,
    });
    await writeAudit(db, ctx, {
      action: 'pastoral.content.rejected',
      entityType: 'pastoral_content',
      entityId: contentId,
      metadata: { via: 'approval' },
    });
  }
  return contentResponse(ctx, contentId);
}
