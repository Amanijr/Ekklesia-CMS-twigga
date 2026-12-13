import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';

const POSTS = 'member_posts';
const NOTICES = 'member_post_notices';
const TWIGGA_SCAN_LIMIT = 500;

export type MemberPostDoc = {
  id: string;
  churchId: string;
  personId: string;
  body: string;
  audienceType: string;
  organisationalUnitId: string | null;
  status: string;
  declineReason: string | null;
  holdReason: string | null;
  publishedAt: string | null;
  editedAt: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
  media: MemberPostMediaDoc[];
};

export type MemberPostMediaDoc = {
  id: string;
  churchId: string;
  postId: string;
  mediaAssetId: string;
  sortOrder: number;
  altText: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function postsPath(churchId: string): string {
  return churchCollection(churchId, POSTS);
}

function noticesPath(churchId: string): string {
  return churchCollection(churchId, NOTICES);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function toMediaDoc(
  fields: Record<string, unknown>,
  postId: string,
  churchId: string,
): MemberPostMediaDoc {
  return {
    id: String(fields.id),
    churchId: asString(fields.churchId) ?? churchId,
    postId: asString(fields.postId) ?? postId,
    mediaAssetId: String(fields.mediaAssetId),
    sortOrder: Number(fields.sortOrder ?? 0),
    altText: asString(fields.altText),
    createdAt: String(fields.createdAt ?? new Date().toISOString()),
    updatedAt: String(fields.updatedAt ?? new Date().toISOString()),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

function toPostDoc(fields: Record<string, unknown>): MemberPostDoc {
  const id = String(fields.id);
  const churchId = String(fields.churchId);
  const mediaRaw = Array.isArray(fields.media) ? fields.media : [];
  return {
    id,
    churchId,
    personId: String(fields.personId),
    body: String(fields.body ?? ''),
    audienceType: String(fields.audienceType),
    organisationalUnitId: asString(fields.organisationalUnitId),
    status: String(fields.status),
    declineReason: asString(fields.declineReason),
    holdReason: asString(fields.holdReason),
    publishedAt: asString(fields.publishedAt),
    editedAt: asString(fields.editedAt),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
    media: mediaRaw
      .filter((m): m is Record<string, unknown> => !!m && typeof m === 'object')
      .map((m) => toMediaDoc(m, id, churchId)),
  };
}

export async function getMemberPostTwigga(
  ctx: Ctx,
  id: string,
): Promise<MemberPostDoc | null> {
  const fields = await twiggaGetDocument(postsPath(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return toPostDoc(fields);
}

export async function insertMemberPostTwigga(
  ctx: Ctx,
  input: {
    id: string;
    personId: string;
    body: string;
    audienceType: string;
    organisationalUnitId: string | null;
    holdReason: string | null;
    media: Array<{
      mediaAssetId: string;
      sortOrder: number;
      altText: string | null;
    }>;
  },
): Promise<string> {
  const now = new Date().toISOString();
  const media: MemberPostMediaDoc[] = input.media.map((m) => ({
    id: newId(),
    churchId: ctx.churchId,
    postId: input.id,
    mediaAssetId: m.mediaAssetId,
    sortOrder: m.sortOrder,
    altText: m.altText,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  }));
  const doc: MemberPostDoc = {
    id: input.id,
    churchId: ctx.churchId,
    personId: input.personId,
    body: input.body,
    audienceType: input.audienceType,
    organisationalUnitId: input.organisationalUnitId,
    status: 'pending',
    declineReason: null,
    holdReason: input.holdReason,
    publishedAt: null,
    editedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
    media,
  };
  await twiggaSetDocument(postsPath(ctx.churchId), input.id, { ...doc });
  return input.id;
}

export async function listMemberPostsByPersonTwigga(
  ctx: Ctx,
  personId: string,
  opts: { status?: string; limit: number },
): Promise<MemberPostDoc[]> {
  const filters: Array<{
    fieldPath: string;
    op: '==';
    value: string;
  }> = [{ fieldPath: 'personId', op: '==', value: personId }];
  if (opts.status) {
    filters.push({ fieldPath: 'status', op: '==', value: opts.status });
  }
  const rows = await twiggaQueryDocuments(postsPath(ctx.churchId), {
    filters,
    limit: TWIGGA_SCAN_LIMIT,
    orderBy: [{ fieldPath: 'createdAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPostDoc(r.fields);
    })
    .filter(
      (p) =>
        !p.deletedAt &&
        p.personId === personId &&
        (!opts.status || p.status === opts.status),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, opts.limit);
}

export async function listPendingMemberPostsTwigga(
  ctx: Ctx,
  limit: number,
): Promise<MemberPostDoc[]> {
  const rows = await twiggaQueryDocuments(postsPath(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'pending' }],
    limit: TWIGGA_SCAN_LIMIT,
    orderBy: [{ fieldPath: 'createdAt', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPostDoc(r.fields);
    })
    .filter((p) => !p.deletedAt && p.status === 'pending')
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .slice(0, limit);
}

export async function listPublishedMemberPostsTwigga(
  ctx: Ctx,
  limit: number,
): Promise<MemberPostDoc[]> {
  const rows = await twiggaQueryDocuments(postsPath(ctx.churchId), {
    filters: [{ fieldPath: 'status', op: '==', value: 'published' }],
    limit: TWIGGA_SCAN_LIMIT,
    orderBy: [{ fieldPath: 'publishedAt', direction: 'DESCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toPostDoc(r.fields);
    })
    .filter((p) => !p.deletedAt && p.status === 'published')
    .sort((a, b) =>
      String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')),
    )
    .slice(0, limit);
}

export async function countMemberPostsSinceTwigga(
  ctx: Ctx,
  personId: string,
  since: Date,
): Promise<number> {
  const rows = await twiggaQueryDocuments(postsPath(ctx.churchId), {
    filters: [{ fieldPath: 'personId', op: '==', value: personId }],
    limit: 200,
  });
  const sinceMs = since.getTime();
  let total = 0;
  for (const row of rows) {
    assertTenantDoc(ctx, row.fields);
    if (row.fields.deletedAt || String(row.fields.personId) !== personId) continue;
    const createdAt = String(row.fields.createdAt ?? '');
    if (Date.parse(createdAt) >= sinceMs) total += 1;
  }
  return total;
}

export async function patchMemberPostTwigga(
  ctx: Ctx,
  id: string,
  patch: Partial<{
    body: string;
    audienceType: string;
    organisationalUnitId: string | null;
    status: string;
    declineReason: string | null;
    holdReason: string | null;
    publishedAt: string | null;
    editedAt: string | null;
    deletedAt: string | null;
    media: MemberPostMediaDoc[];
  }>,
): Promise<MemberPostDoc | null> {
  const current = await getMemberPostTwigga(ctx, id);
  if (!current) return null;
  const next: MemberPostDoc = {
    ...current,
    updatedAt: new Date().toISOString(),
    updatedBy: ctx.actor.userAccountId,
  };
  Object.assign(
    next,
    Object.fromEntries(
      Object.entries(patch).filter(([, value]) => value !== undefined),
    ),
  );
  await twiggaSetDocument(postsPath(ctx.churchId), id, { ...next });
  return next;
}

export async function insertMemberPostNoticeTwigga(
  ctx: Ctx,
  input: {
    personId: string;
    postId: string;
    kind: string;
    body: string;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  await twiggaSetDocument(noticesPath(ctx.churchId), id, {
    id,
    churchId: ctx.churchId,
    personId: input.personId,
    postId: input.postId,
    kind: input.kind,
    body: input.body,
    readAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  return id;
}
