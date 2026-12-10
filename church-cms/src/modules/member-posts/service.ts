import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { withTenantTx } from '@/platform/db/with-tenant';
import { getEnv } from '@/platform/config/env';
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
import { memberPostNotices, memberPostReports } from './db-schema';
import {
  detectMemberPostHolds,
  evaluateMemberPostEligibility,
} from './eligibility';
import { assertCanModerateMemberPosts, requirePersonId } from './policies';
import * as postsRepo from './repository';
import type {
  CreateMemberPostBody,
  DeclineMemberPostBody,
  ListMemberPostsQuery,
  ListMemberPostReportsQuery,
  UpdateMemberPostBody,
  UpdateMemberPostsSettingsBody,
} from './schemas';

function useTwiggaDocs(): boolean {
  return getEnv().DB_PROVIDER === 'twigga';
}

function startOfUtcDay(d = new Date()): Date {
  return new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
}

function toPostDto(
  row: postsRepo.MemberPostRow,
  media: postsRepo.MemberPostMediaRow[] = [],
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
  const postsCreatedToday = await postsRepo.countMemberPostsSince(
    db,
    ctx,
    personId,
    since,
  );

  const eligibility = evaluateMemberPostEligibility({
    settings,
    membershipStatus: membership?.status ?? null,
    dateOfBirth: person?.dateOfBirth ?? null,
    postsCreatedToday,
  });

  return {
    settings,
    eligibility,
    postsCreatedToday,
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
  const mediaInput = media.map((item, i) => ({
    mediaAssetId: item.mediaAssetId,
    sortOrder: item.sortOrder ?? i,
    altText: item.altText ?? null,
  }));
  if (useTwiggaDocs()) {
    await postsRepo.insertMemberPostWithMedia(getDb(), ctx, {
      id,
      personId,
      body: body.body.trim(),
      audienceType,
      organisationalUnitId: body.organisationalUnitId ?? null,
      holdReason,
      media: mediaInput,
    });
  } else {
    await withTenantTx(ctx.churchId, async (tx) => {
      await postsRepo.insertMemberPostWithMedia(tx, ctx, {
        id,
        personId,
        body: body.body.trim(),
        audienceType,
        organisationalUnitId: body.organisationalUnitId ?? null,
        holdReason,
        media: mediaInput,
      });
    });
  }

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
  const loaded = await postsRepo.getMemberPostRow(getDb(), ctx, id);
  if (!loaded) throw notFound();

  if (opts?.asOwner) {
    const personId = requirePersonId(ctx);
    if (loaded.post.personId !== personId) throw notFound();
  }

  return toPostDto(loaded.post, loaded.media);
}

export async function listMyMemberPosts(ctx: Ctx, query: ListMemberPostsQuery) {
  const personId = requirePersonId(ctx);
  const rows = await postsRepo.listMemberPostsByPerson(getDb(), ctx, personId, {
    status: query.status,
    limit: query.limit,
  });
  return {
    data: rows.map((row) => toPostDto(row.post, row.media)),
  };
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
  const loaded = await postsRepo.getMemberPostRow(db, ctx, id);
  if (!loaded || loaded.post.personId !== personId) throw notFound();
  const row = loaded.post;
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

  const applyUpdate = async (client: typeof db) => {
    await postsRepo.patchMemberPostRow(client, ctx, id, {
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
    });
    if (body.media) {
      await postsRepo.replaceMemberPostMedia(
        client,
        ctx,
        id,
        body.media.map((item, i) => ({
          mediaAssetId: item.mediaAssetId,
          sortOrder: item.sortOrder ?? i,
          altText: item.altText ?? null,
        })),
      );
    }
  };

  if (useTwiggaDocs()) {
    await applyUpdate(db);
  } else {
    await withTenantTx(ctx.churchId, async (tx) => {
      await applyUpdate(tx);
    });
  }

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
  const loaded = await postsRepo.getMemberPostRow(db, ctx, id);
  if (!loaded || loaded.post.personId !== personId) throw notFound();

  await postsRepo.patchMemberPostRow(db, ctx, id, {
    deletedAt: new Date(),
  });

  return { ok: true as const };
}

export async function listPendingMemberPosts(ctx: Ctx, limit = 50) {
  assertCanModerateMemberPosts(ctx);
  const rows = await postsRepo.listPendingMemberPostRows(getDb(), ctx, limit);
  const oldestPendingAt = rows[0]?.post.createdAt.toISOString() ?? null;
  return {
    data: rows.map((row) => toPostDto(row.post, row.media)),
    meta: { oldestPendingAt, pendingCount: rows.length },
  };
}

export async function approveMemberPost(ctx: Ctx, id: string) {
  assertCanModerateMemberPosts(ctx);
  const db = getDb();
  const loaded = await postsRepo.getMemberPostRow(db, ctx, id);
  if (!loaded) throw notFound();
  if (loaded.post.status !== 'pending') {
    throw forbidden('Only pending posts can be approved.');
  }

  await postsRepo.patchMemberPostRow(db, ctx, id, {
    status: 'published',
    publishedAt: new Date(),
    holdReason: null,
  });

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
  const loaded = await postsRepo.getMemberPostRow(db, ctx, id);
  if (!loaded) throw notFound();
  if (loaded.post.status !== 'pending') {
    throw forbidden('Only pending posts can be declined.');
  }

  const reason = [body.reasonCode, body.note?.trim()].filter(Boolean).join(': ');
  const personId = loaded.post.personId;

  const apply = async (client: typeof db) => {
    await postsRepo.patchMemberPostRow(client, ctx, id, {
      status: 'declined',
      declineReason: reason,
    });
    await postsRepo.insertMemberPostNotice(client, ctx, {
      personId,
      postId: id,
      kind: 'declined',
      body: reason,
    });
  };

  if (useTwiggaDocs()) {
    await apply(db);
  } else {
    await withTenantTx(ctx.churchId, async (tx) => {
      await apply(tx);
    });
  }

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
  const loaded = await postsRepo.getMemberPostRow(db, ctx, id);
  if (!loaded) throw notFound();
  const personId = loaded.post.personId;

  const apply = async (client: typeof db) => {
    await postsRepo.patchMemberPostRow(client, ctx, id, {
      status: 'removed',
    });
    await postsRepo.insertMemberPostNotice(client, ctx, {
      personId,
      postId: id,
      kind: 'removed',
      body: 'Your post was removed by church leadership.',
    });
  };

  if (useTwiggaDocs()) {
    await apply(db);
  } else {
    await withTenantTx(ctx.churchId, async (tx) => {
      await apply(tx);
    });
  }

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
  const unitIds = new Set(unitRows.map((r) => r.organisationalUnitId));
  const inAnyMinistry = unitIds.size > 0;

  const rows = await postsRepo.listPublishedMemberPostRows(db, ctx, limit * 2);
  const visible = rows.filter((row) => {
    if (row.audienceType === 'church') return true;
    if (row.audienceType !== 'my_ministries') return false;
    if (!row.organisationalUnitId) return inAnyMinistry;
    return unitIds.has(row.organisationalUnitId);
  });
  return visible.slice(0, limit);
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
  return postsRepo.listMediaForPosts(getDb(), ctx, postIds);
}
