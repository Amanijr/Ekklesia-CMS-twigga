import { z } from 'zod';
import type { PlatformCtx } from '@/platform/auth/ctx';
import { writePlatformAudit } from '@/platform/audit';
import { getDb } from '@/platform/db/client';
import { churchCollection } from '@/platform/db/tenant-docs';
import { notFound } from '@/platform/errors';
import { twiggaGetDocument } from '@/platform/twigga/document';
import { assertPlatformSupportCases } from './policies';
import { getSupportCaseById, getSupportSessionById } from './support-repository';

export const inspectSupportContentQuerySchema = z.object({
  sessionId: z.guid(),
  contentId: z.guid(),
  kind: z.enum(['pastoral', 'member_post']),
}).strict();

const COLLECTIONS = { pastoral: 'pastoral_contents', member_post: 'member_posts' };

function isoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

export async function inspectSupportContent(
  ctx: PlatformCtx,
  query: z.infer<typeof inspectSupportContentQuerySchema>,
) {
  assertPlatformSupportCases(ctx);
  const db = getDb();
  const session = await getSupportSessionById(db, query.sessionId);
  const churchId = z.guid().safeParse(session?.churchId);
  if (
    !session || !churchId.success ||
    session.operatorUserId !== ctx.actor.userAccountId ||
    session.status !== 'active' ||
    !(session.expiresAt instanceof Date && session.expiresAt.getTime() > Date.now()) ||
    !session.caseId
  ) throw notFound();

  const supportCase = await getSupportCaseById(db, session.caseId);
  if (
    supportCase?.churchId !== churchId.data ||
    !['open', 'in_progress', 'waiting'].includes(supportCase.status)
  ) throw notFound();

  const collection = churchCollection(churchId.data, COLLECTIONS[query.kind]);
  const fields = await twiggaGetDocument(collection, query.contentId);
  if (!fields || fields.deletedAt || fields.churchId !== churchId.data) throw notFound();

  await writePlatformAudit(db, ctx, {
    action: 'platform.support.content.inspect',
    entityType: query.kind,
    entityId: query.contentId,
    churchId: churchId.data,
    metadata: { supportCaseId: session.caseId, supportSessionId: query.sessionId },
  });

  const status = typeof fields.status === 'string' && /^[a-z_]{1,32}$/.test(fields.status)
    ? fields.status
    : null;
  return {
    id: query.contentId,
    kind: query.kind,
    status,
    createdAt: isoTimestamp(fields.createdAt),
    updatedAt: isoTimestamp(fields.updatedAt),
    publishedAt: isoTimestamp(fields.publishedAt),
  };
}
