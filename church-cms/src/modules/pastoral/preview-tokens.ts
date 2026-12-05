import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { writeAudit } from '@/platform/audit';
import { forbidden, notFound, validationFailed } from '@/platform/errors';
import { pastoralPreviewTokens } from './db-schema';
import { assertCanReadPastoralContent, assertCanWritePastoralContent } from './policies';
import * as repo from './repository';
import { getPastoralPreviewDto } from './preview-dto';

const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;

export function hashPreviewToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function previewTokensEqual(aHash: string, bHash: string): boolean {
  try {
    const a = Buffer.from(aHash, 'hex');
    const b = Buffer.from(bHash, 'hex');
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function isPreviewTokenExpired(
  expiresAt: Date,
  now: Date = new Date(),
): boolean {
  return expiresAt.getTime() <= now.getTime();
}

export type PreviewTokenAccess = 'ok' | 'not_found' | 'forbidden';

/** Pure access decision for staff preview links (unit-tested). */
export function evaluatePreviewTokenAccess(input: {
  row: {
    churchId: string;
    revokedAt: Date | null;
    expiresAt: Date;
    tokenHash: string;
  } | null;
  expectedHash: string;
  ctxChurchId: string;
  now?: Date;
}): PreviewTokenAccess {
  const { row, expectedHash, ctxChurchId } = input;
  const now = input.now ?? new Date();
  if (!row || !previewTokensEqual(row.tokenHash, expectedHash)) {
    return 'not_found';
  }
  if (row.churchId !== ctxChurchId) return 'forbidden';
  if (row.revokedAt) return 'not_found';
  if (isPreviewTokenExpired(row.expiresAt, now)) return 'not_found';
  return 'ok';
}

export async function createPastoralPreviewLink(ctx: Ctx, contentId: string) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();

  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashPreviewToken(token);
  const id = newId();
  const expiresAt = new Date(Date.now() + PREVIEW_TTL_MS);

  await db.insert(pastoralPreviewTokens).values({
    id,
    churchId: ctx.churchId,
    contentId,
    tokenHash,
    expiresAt,
    createdBy: ctx.actor.userAccountId,
  });

  await writeAudit(db, ctx, {
    action: 'pastoral.preview_link.created',
    entityType: 'pastoral_preview_token',
    entityId: id,
    metadata: { contentId, expiresAt: expiresAt.toISOString() },
  });

  return {
    id,
    url: `/preview/${token}`,
    expiresAt: expiresAt.toISOString(),
  };
}

export async function listPastoralPreviewLinks(ctx: Ctx, contentId: string) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const row = await repo.getPastoralContent(db, ctx, contentId);
  if (!row) throw notFound();

  const links = await db
    .select({
      id: pastoralPreviewTokens.id,
      expiresAt: pastoralPreviewTokens.expiresAt,
      revokedAt: pastoralPreviewTokens.revokedAt,
      createdAt: pastoralPreviewTokens.createdAt,
    })
    .from(pastoralPreviewTokens)
    .where(
      and(
        eq(pastoralPreviewTokens.churchId, ctx.churchId),
        eq(pastoralPreviewTokens.contentId, contentId),
      ),
    )
    .orderBy(desc(pastoralPreviewTokens.createdAt))
    .limit(20);

  const now = new Date();
  return {
    data: links.map((l) => ({
      id: l.id,
      expiresAt: l.expiresAt.toISOString(),
      revokedAt: l.revokedAt?.toISOString() ?? null,
      createdAt: l.createdAt.toISOString(),
      active:
        !l.revokedAt && !isPreviewTokenExpired(l.expiresAt, now),
    })),
  };
}

export async function revokePastoralPreviewLink(ctx: Ctx, linkId: string) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(pastoralPreviewTokens)
    .where(
      and(
        eq(pastoralPreviewTokens.id, linkId),
        eq(pastoralPreviewTokens.churchId, ctx.churchId),
      ),
    )
    .limit(1);
  if (!existing) throw notFound();
  if (existing.revokedAt) {
    return { id: existing.id, revokedAt: existing.revokedAt.toISOString() };
  }

  const revokedAt = new Date();
  await db
    .update(pastoralPreviewTokens)
    .set({ revokedAt })
    .where(eq(pastoralPreviewTokens.id, linkId));

  await writeAudit(db, ctx, {
    action: 'pastoral.preview_link.revoked',
    entityType: 'pastoral_preview_token',
    entityId: linkId,
    metadata: { contentId: existing.contentId },
  });

  return { id: linkId, revokedAt: revokedAt.toISOString() };
}

/**
 * Resolve a raw token for staff of the same church.
 * Signed-out / other church → forbidden/notFound (no leak).
 */
export async function resolvePastoralPreviewToken(
  ctx: Ctx,
  rawToken: string,
  locale: 'en' | 'sw' = 'en',
) {
  if (!ctx.churchId) throw forbidden();
  assertCanReadPastoralContent(ctx);

  const token = rawToken.trim();
  if (!token || token.length < 16) {
    throw validationFailed([
      { field: 'token', code: 'invalid', message: 'Invalid preview token' },
    ]);
  }

  const tokenHash = hashPreviewToken(token);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralPreviewTokens)
    .where(eq(pastoralPreviewTokens.tokenHash, tokenHash))
    .limit(1);

  const access = evaluatePreviewTokenAccess({
    row: row
      ? {
          churchId: row.churchId,
          revokedAt: row.revokedAt,
          expiresAt: row.expiresAt,
          tokenHash: row.tokenHash,
        }
      : null,
    expectedHash: tokenHash,
    ctxChurchId: ctx.churchId,
  });
  if (access === 'forbidden') throw forbidden();
  if (access !== 'ok' || !row) throw notFound();

  // Soft ensure content still exists in this church
  const content = await repo.getPastoralContent(db, ctx, row.contentId);
  if (!content) throw notFound();

  const dto = await getPastoralPreviewDto(ctx, row.contentId, locale);
  return {
    linkId: row.id,
    expiresAt: row.expiresAt.toISOString(),
    content: dto,
  };
}
