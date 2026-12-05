import { and, asc, count, desc, eq, gte, inArray, isNull, or } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { withTenantTx } from '@/platform/db/with-tenant';
import { writeAudit } from '@/platform/audit';
import { forbidden, notFound, validationFailed } from '@/platform/errors';
import {
  deepMergeSettings,
  resolveChurchSettings,
} from '@/modules/churches/settings-schema';
import * as churchRepo from '@/modules/churches/repository';
import { getMediaAsset } from '@/modules/media/repository';
import { people } from '@/modules/people/db-schema';
import { getMyMembership } from '@/modules/membership';
import { participations } from '@/modules/ministries/db-schema';
import {
  MEMBER_POST_MAX_MEDIA,
  type MemberPostStatus,
} from './constants';
import {
  memberPostMedia,
  memberPostNotices,
  memberPosts,
  memberPostReports,
} from './db-schema';
import {
  detectMemberPostHolds,
  evaluateMemberPostEligibility,
} from './eligibility';
import { assertCanModerateMemberPosts, requirePersonId } from './policies';
import type {
  CreateMemberPostBody,
  DeclineMemberPostBody,
  ListMemberPostsQuery,
  ListMemberPostReportsQuery,
  UpdateMemberPostBody,
  UpdateMemberPostsSettingsBody,
} from './schemas';

function startOfUtcDay(d = new Date()): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

function toPostDto(
  row: typeof memberPosts.$inferSelect,
  media: Array<typeof memberPostMedia.$inferSelect> = [],
) {
  return {
    id: row.id,
    personId: row.personId,
    body: row.body,
    audienceType: row.audienceType,
    organisationalUnitId: row.organisationalUnitId,
    status: row.status as MemberPostStatus,
    declineReason: row.declineReason,
    holdReason: row.holdReason,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    editedAt: row.editedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    media: media.map((m) => ({
      id: m.id,
      mediaAssetId: m.mediaAssetId,
      sortOrder: m.sortOrder,
      altText: m.altText,
    })),
  };
}

async function loadMedia(db: ReturnType<typeof getDb>, ctx: Ctx, postId: string) {
  return db
    .select()
    .from(memberPostMedia)
    .where(
      and(
        eq(memberPostMedia.churchId, ctx.churchId),
        eq(memberPostMedia.postId, postId),
        isNull(memberPostMedia.deletedAt),
      ),
    )
    .orderBy(memberPostMedia.sortOrder);
}

async function resolvedMemberPostsSettings(ctx: Ctx) {
  const row = await churchRepo.getChurchSettings(getDb(), ctx);
  const raw = (row?.settings as Record<string, unknown> | undefined) ?? {};
  return resolveChurchSettings(raw).memberPosts;
}

/** Public read for feed/eligibility (no moderate permission). */
export async function readMemberPostsSettings(ctx: Ctx) {
  return resolvedMemberPostsSettings(ctx);
}

/** Staff settings read — requires member_posts:moderate. */
export async function getMemberPostsSettings(ctx: Ctx) {
  assertCanModerateMemberPosts(ctx);
  return resolvedMemberPostsSettings(ctx);
}

async function assertMemberPostMediaAssets(ctx: Ctx, mediaAssetIds: string[]) {
  if (mediaAssetIds.length === 0) return;
  const db = getDb();
  const uniqueIds = [...new Set(mediaAssetIds)];
  for (const mediaAssetId of uniqueIds) {
    const asset = await getMediaAsset(db, ctx, mediaAssetId);
    if (!asset) {
      throw validationFailed([
        {
          field: 'media',
          code: 'not_found',
          message: 'One or more media assets were not found.',
        },
      ]);
    }
    const isImage = (asset.contentType ?? '').toLowerCase().startsWith('image/');
    if (!isImage || asset.kind !== 'member_post_image') {
      throw validationFailed([
        {
          field: 'media',
          code: 'invalid_kind',
          message: 'Member posts only allow member_post_image uploads.',
        },
      ]);
    }
  }
}

export async function updateMemberPostsSettings(
  ctx: Ctx,
  body: UpdateMemberPostsSettingsBody,
) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const existing = await churchRepo.getChurchSettings(db, ctx);
  const base =
    (existing?.settings as Record<string, unknown> | undefined) ?? {};
  const current = resolveChurchSettings(base).memberPosts;
  const next = { ...current, ...body };
  const merged = deepMergeSettings(base, { memberPosts: next });
  await churchRepo.upsertChurchSettings(db, ctx, merged);
  await writeAudit(db, ctx, {
    action: 'member_posts.settings_updated',
    entityType: 'church_settings',
    entityId: ctx.churchId,
    metadata: { enabled: next.enabled },
  });
  return next;
}

export async function getMemberPostEligibility(ctx: Ctx) {
  const personId = requirePersonId(ctx);
  const settings = await resolvedMemberPostsSettings(ctx);
  const membership = await getMyMembership(ctx);
  const db = getDb();
  const [person] = await db
    .select({ dateOfBirth: people.dateOfBirth })
    .from(people)
    .where(and(eq(people.id, personId), isNull(people.deletedAt)))
    .limit(1);

  const since = startOfUtcDay();
  const [today] = await db
    .select({ total: count() })
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.personId, personId),
        gte(memberPosts.createdAt, since),
        isNull(memberPosts.deletedAt),
      ),
    );

  const eligibility = evaluateMemberPostEligibility({
    settings,
    membershipStatus: membership?.status ?? null,
    dateOfBirth: person?.dateOfBirth ?? null,
    postsCreatedToday: Number(today?.total ?? 0),
  });

  return {
    settings,
    eligibility,
    postsCreatedToday: Number(today?.total ?? 0),
  };
}

export async function createMemberPost(ctx: Ctx, body: CreateMemberPostBody) {
  const personId = requirePersonId(ctx);
  const gate = await getMemberPostEligibility(ctx);
  if (!gate.eligibility.ok) {
    throw forbidden(gate.eligibility.message);
  }

  const settings = gate.settings;
  // Audience is locked to church setting for v1.
  const audienceType = settings.audience;

  const holds = detectMemberPostHolds({
    body: body.body,
    holdLinks: settings.holdLinks,
    keywords: settings.keywords,
  });
  const holdReason = holds.length ? holds.join(',') : null;

  const media = body.media ?? [];
  if (media.length > MEMBER_POST_MAX_MEDIA) {
    throw validationFailed([
      {
        field: 'media',
        code: 'too_many',
        message: `At most ${MEMBER_POST_MAX_MEDIA} images`,
      },
    ]);
  }
  await assertMemberPostMediaAssets(ctx, media.map((m) => m.mediaAssetId));

  const id = newId();
  await withTenantTx(ctx.churchId, async (tx) => {
    await tx.insert(memberPosts).values({
      id,
      churchId: ctx.churchId,
      personId,
      body: body.body.trim(),
      audienceType,
      organisationalUnitId: body.organisationalUnitId ?? null,
      status: 'pending',
      holdReason,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
    for (const [i, item] of media.entries()) {
      await tx.insert(memberPostMedia).values({
        id: newId(),
        churchId: ctx.churchId,
        postId: id,
        mediaAssetId: item.mediaAssetId,
        sortOrder: item.sortOrder ?? i,
        altText: item.altText ?? null,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
      });
    }
  });

  await writeAudit(getDb(), ctx, {
    action: 'member_post.created',
    entityType: 'member_post',
    entityId: id,
    metadata: { holdReason, audienceType },
  });

  return getMemberPost(ctx, id, { asOwner: true });
}

export async function getMemberPost(
  ctx: Ctx,
  id: string,
  opts?: { asOwner?: boolean },
) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();

  if (opts?.asOwner) {
    const personId = requirePersonId(ctx);
    if (row.personId !== personId) throw notFound();
  }

  const media = await loadMedia(db, ctx, id);
  return toPostDto(row, media);
}

export async function listMyMemberPosts(ctx: Ctx, query: ListMemberPostsQuery) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const conditions = [
    eq(memberPosts.churchId, ctx.churchId),
    eq(memberPosts.personId, personId),
    isNull(memberPosts.deletedAt),
  ];
  if (query.status) conditions.push(eq(memberPosts.status, query.status));

  const rows = await db
    .select()
    .from(memberPosts)
    .where(and(...conditions))
    .orderBy(desc(memberPosts.createdAt))
    .limit(query.limit);

  const data = [];
  for (const row of rows) {
    const media = await loadMedia(db, ctx, row.id);
    data.push(toPostDto(row, media));
  }
  return { data };
}

export async function updateMemberPost(
  ctx: Ctx,
  id: string,
  body: UpdateMemberPostBody,
) {
  const personId = requirePersonId(ctx);
  const gate = await getMemberPostEligibility(ctx);
  if (!gate.eligibility.ok && gate.eligibility.code === 'disabled') {
    throw forbidden(gate.eligibility.message);
  }

  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.personId, personId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  if (row.status !== 'declined') {
    throw forbidden('Only declined posts can be edited and resubmitted.');
  }

  const nextBody = body.body?.trim() ?? row.body;
  const holds = detectMemberPostHolds({
    body: nextBody,
    holdLinks: gate.settings.holdLinks,
    keywords: gate.settings.keywords,
  });

  if (body.media) {
    if (body.media.length > MEMBER_POST_MAX_MEDIA) {
      throw validationFailed([
        {
          field: 'media',
          code: 'too_many',
          message: `At most ${MEMBER_POST_MAX_MEDIA} images`,
        },
      ]);
    }
    await assertMemberPostMediaAssets(
      ctx,
      body.media.map((m) => m.mediaAssetId),
    );
  }

  await withTenantTx(ctx.churchId, async (tx) => {
    await tx
      .update(memberPosts)
      .set({
        body: nextBody,
        audienceType: gate.settings.audience,
        organisationalUnitId:
          body.organisationalUnitId === undefined
            ? row.organisationalUnitId
            : body.organisationalUnitId,
        status: 'pending',
        declineReason: null,
        holdReason: holds.length ? holds.join(',') : null,
        editedAt: new Date(),
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(and(eq(memberPosts.id, id), eq(memberPosts.churchId, ctx.churchId)));

    if (body.media) {
      await tx
        .update(memberPostMedia)
        .set({
          deletedAt: new Date(),
          updatedBy: ctx.actor.userAccountId,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(memberPostMedia.postId, id),
            eq(memberPostMedia.churchId, ctx.churchId),
            isNull(memberPostMedia.deletedAt),
          ),
        );
      for (const [i, item] of body.media.entries()) {
        await tx.insert(memberPostMedia).values({
          id: newId(),
          churchId: ctx.churchId,
          postId: id,
          mediaAssetId: item.mediaAssetId,
          sortOrder: item.sortOrder ?? i,
          altText: item.altText ?? null,
          createdBy: ctx.actor.userAccountId,
          updatedBy: ctx.actor.userAccountId,
        });
      }
    }
  });

  await writeAudit(db, ctx, {
    action: 'member_post.resubmitted',
    entityType: 'member_post',
    entityId: id,
  });

  return getMemberPost(ctx, id, { asOwner: true });
}

export async function deleteMemberPost(ctx: Ctx, id: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.personId, personId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();

  await db
    .update(memberPosts)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(memberPosts.id, id), eq(memberPosts.churchId, ctx.churchId)));

  return { ok: true as const };
}

export async function listPendingMemberPosts(ctx: Ctx, limit = 50) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const rows = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.status, 'pending'),
        isNull(memberPosts.deletedAt),
      ),
    )
    .orderBy(asc(memberPosts.createdAt))
    .limit(limit);

  const oldestPendingAt = rows[0]?.createdAt.toISOString() ?? null;
  const data = [];
  for (const row of rows) {
    const media = await loadMedia(db, ctx, row.id);
    data.push(toPostDto(row, media));
  }
  return { data, meta: { oldestPendingAt, pendingCount: data.length } };
}

export async function approveMemberPost(ctx: Ctx, id: string) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  if (row.status !== 'pending') {
    throw forbidden('Only pending posts can be approved.');
  }

  await db
    .update(memberPosts)
    .set({
      status: 'published',
      publishedAt: new Date(),
      holdReason: null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(and(eq(memberPosts.id, id), eq(memberPosts.churchId, ctx.churchId)));

  await writeAudit(db, ctx, {
    action: 'member_post.approved',
    entityType: 'member_post',
    entityId: id,
  });

  return getMemberPost(ctx, id);
}

export async function declineMemberPost(
  ctx: Ctx,
  id: string,
  body: DeclineMemberPostBody,
) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  if (row.status !== 'pending') {
    throw forbidden('Only pending posts can be declined.');
  }

  const reason = [body.reasonCode, body.note?.trim()].filter(Boolean).join(': ');

  await withTenantTx(ctx.churchId, async (tx) => {
    await tx
      .update(memberPosts)
      .set({
        status: 'declined',
        declineReason: reason,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(and(eq(memberPosts.id, id), eq(memberPosts.churchId, ctx.churchId)));

    await tx.insert(memberPostNotices).values({
      id: newId(),
      churchId: ctx.churchId,
      personId: row.personId,
      postId: id,
      kind: 'declined',
      body: reason,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  });

  await writeAudit(db, ctx, {
    action: 'member_post.declined',
    entityType: 'member_post',
    entityId: id,
    metadata: { reasonCode: body.reasonCode },
  });

  return getMemberPost(ctx, id);
}

export async function removeMemberPost(ctx: Ctx, id: string) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.id, id),
        eq(memberPosts.churchId, ctx.churchId),
        isNull(memberPosts.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();

  await withTenantTx(ctx.churchId, async (tx) => {
    await tx
      .update(memberPosts)
      .set({
        status: 'removed',
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(and(eq(memberPosts.id, id), eq(memberPosts.churchId, ctx.churchId)));

    await tx.insert(memberPostNotices).values({
      id: newId(),
      churchId: ctx.churchId,
      personId: row.personId,
      postId: id,
      kind: 'removed',
      body: 'Your post was removed by church leadership.',
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  });

  await writeAudit(db, ctx, {
    action: 'member_post.removed',
    entityType: 'member_post',
    entityId: id,
  });

  return { ok: true as const };
}

export async function listMemberPostReports(
  ctx: Ctx,
  query: ListMemberPostReportsQuery,
) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const conditions = [
    eq(memberPostReports.churchId, ctx.churchId),
    isNull(memberPostReports.deletedAt),
  ];
  if (query.status) conditions.push(eq(memberPostReports.status, query.status));

  const rows = await db
    .select()
    .from(memberPostReports)
    .where(and(...conditions))
    .orderBy(desc(memberPostReports.createdAt))
    .limit(query.limit);

  return {
    data: rows.map((r) => ({
      id: r.id,
      postId: r.postId,
      reason: r.reason,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
    })),
  };
}

export async function listUnreadMemberPostNotices(ctx: Ctx) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const rows = await db
    .select()
    .from(memberPostNotices)
    .where(
      and(
        eq(memberPostNotices.churchId, ctx.churchId),
        eq(memberPostNotices.personId, personId),
        isNull(memberPostNotices.readAt),
        isNull(memberPostNotices.deletedAt),
      ),
    )
    .orderBy(desc(memberPostNotices.createdAt))
    .limit(50);

  return {
    data: rows.map((r) => ({
      id: r.id,
      postId: r.postId,
      kind: r.kind,
      body: r.body,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function markMemberPostNoticeRead(ctx: Ctx, id: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  await db
    .update(memberPostNotices)
    .set({
      readAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberPostNotices.id, id),
        eq(memberPostNotices.churchId, ctx.churchId),
        eq(memberPostNotices.personId, personId),
      ),
    );
  return { ok: true as const };
}

/**
 * Published posts visible on the member feed.
 * - church → all members
 * - my_ministries + unit → viewers in that unit
 * - my_ministries without unit → viewers with any active ministry participation
 *   (fallback so default audience still appears after approval)
 */
export async function listPublishedMemberPostsForFeed(
  ctx: Ctx,
  limit = 40,
) {
  const personId = requirePersonId(ctx);
  const db = getDb();

  const unitRows = await db
    .select({ organisationalUnitId: participations.organisationalUnitId })
    .from(participations)
    .where(
      and(
        eq(participations.churchId, ctx.churchId),
        eq(participations.personId, personId),
        eq(participations.status, 'active'),
        isNull(participations.deletedAt),
      ),
    );
  const unitIds = unitRows.map((r) => r.organisationalUnitId);
  const inAnyMinistry = unitIds.length > 0;

  const audienceFilter = inAnyMinistry
    ? or(
        eq(memberPosts.audienceType, 'church'),
        and(
          eq(memberPosts.audienceType, 'my_ministries'),
          or(
            isNull(memberPosts.organisationalUnitId),
            inArray(memberPosts.organisationalUnitId, unitIds),
          ),
        ),
      )
    : or(
        eq(memberPosts.audienceType, 'church'),
        and(
          eq(memberPosts.audienceType, 'my_ministries'),
          isNull(memberPosts.organisationalUnitId),
        ),
      );

  return db
    .select()
    .from(memberPosts)
    .where(
      and(
        eq(memberPosts.churchId, ctx.churchId),
        eq(memberPosts.status, 'published'),
        isNull(memberPosts.deletedAt),
        audienceFilter,
      ),
    )
    .orderBy(desc(memberPosts.publishedAt), desc(memberPosts.id))
    .limit(limit);
}

export async function resolveMemberPostReport(
  ctx: Ctx,
  reportId: string,
  body: { action: 'resolve' | 'dismiss'; removePost?: boolean },
) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const [report] = await db
    .select()
    .from(memberPostReports)
    .where(
      and(
        eq(memberPostReports.id, reportId),
        eq(memberPostReports.churchId, ctx.churchId),
        isNull(memberPostReports.deletedAt),
      ),
    )
    .limit(1);
  if (!report) throw notFound();
  if (report.status !== 'open') {
    throw forbidden('Report is already closed.');
  }

  if (body.removePost) {
    await removeMemberPost(ctx, report.postId);
  }

  await db
    .update(memberPostReports)
    .set({
      status: body.action === 'dismiss' ? 'dismissed' : 'resolved',
      resolvedAt: new Date(),
      resolvedBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberPostReports.id, reportId),
        eq(memberPostReports.churchId, ctx.churchId),
      ),
    );

  await writeAudit(db, ctx, {
    action: 'member_post.report_resolved',
    entityType: 'member_post_report',
    entityId: reportId,
    metadata: {
      action: body.action,
      removePost: Boolean(body.removePost),
      postId: report.postId,
    },
  });

  return { ok: true as const };
}

export async function listPublishedMemberPostMedia(
  ctx: Ctx,
  postIds: string[],
) {
  if (postIds.length === 0) return [];
  const db = getDb();
  return db
    .select()
    .from(memberPostMedia)
    .where(
      and(
        eq(memberPostMedia.churchId, ctx.churchId),
        inArray(memberPostMedia.postId, postIds),
        isNull(memberPostMedia.deletedAt),
      ),
    );
}
