import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { getMemberPostTwigga } from './repository-twigga';

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

async function listDocs(churchId: string, collection: string) {
  return twiggaQueryDocuments(churchCollection(churchId, collection), {
    limit: 500,
  });
}

export async function getPublishedMemberPostTwigga(ctx: Ctx, postId: string) {
  const post = await getMemberPostTwigga(ctx, postId);
  if (!post || post.status !== 'published') return null;
  return post;
}

export async function displayNameForPersonTwigga(ctx: Ctx, personId: string) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'people'),
    personId,
  );
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return asString(fields.displayName);
}

export async function listMemberPostReactionsTwigga(ctx: Ctx, postId: string) {
  const rows = await listDocs(ctx.churchId, 'member_post_reactions');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        !f.deletedAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.postId) === postId,
    );
}

export async function findMemberPostReactionTwigga(
  ctx: Ctx,
  postId: string,
  personId: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'member_post_reactions'),
    `${postId}_${personId}`,
  );
  if (!fields) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function saveMemberPostReactionTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    churchCollection(ctx.churchId, 'member_post_reactions'),
    String(doc.id),
    doc,
  );
}

export async function listMemberPostCommentsTwigga(ctx: Ctx, postId: string) {
  const rows = await listDocs(ctx.churchId, 'member_post_comments');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        String(f.churchId) === ctx.churchId && String(f.postId) === postId,
    )
    .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export async function getMemberPostCommentTwigga(ctx: Ctx, commentId: string) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'member_post_comments'),
    commentId,
  );
  if (!fields) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function saveMemberPostCommentTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    churchCollection(ctx.churchId, 'member_post_comments'),
    String(doc.id),
    doc,
  );
}

export async function saveMemberPostReportTwigga(
  ctx: Ctx,
  doc: Record<string, unknown>,
) {
  await twiggaSetDocument(
    churchCollection(ctx.churchId, 'member_post_reports'),
    String(doc.id),
    doc,
  );
}

export async function listMemberPostReportsTwigga(
  ctx: Ctx,
  status?: string,
) {
  const rows = await listDocs(ctx.churchId, 'member_post_reports');
  return rows
    .map((r) => r.fields)
    .filter((f) => {
      if (f.deletedAt) return false;
      if (String(f.churchId) !== ctx.churchId) return false;
      if (status && String(f.status) !== status) return false;
      return true;
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

export async function getMemberPostReportTwigga(ctx: Ctx, reportId: string) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'member_post_reports'),
    reportId,
  );
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== ctx.churchId) return null;
  return fields;
}

export async function listUnreadMemberPostNoticesTwigga(
  ctx: Ctx,
  personId: string,
) {
  const rows = await listDocs(ctx.churchId, 'member_post_notices');
  return rows
    .map((r) => r.fields)
    .filter(
      (f) =>
        !f.deletedAt &&
        !f.readAt &&
        String(f.churchId) === ctx.churchId &&
        String(f.personId) === personId,
    )
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 50);
}

export async function markMemberPostNoticeReadTwigga(
  ctx: Ctx,
  id: string,
  personId: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(ctx.churchId, 'member_post_notices'),
    id,
  );
  if (!fields || fields.deletedAt) return;
  if (String(fields.churchId) !== ctx.churchId) return;
  if (String(fields.personId) !== personId) return;
  await twiggaSetDocument(
    churchCollection(ctx.churchId, 'member_post_notices'),
    id,
    {
      ...fields,
      readAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      updatedBy: ctx.actor.userAccountId,
    },
  );
}
