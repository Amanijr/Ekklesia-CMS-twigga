import type { Ctx } from '@/platform/auth';
import { notFound } from '@/platform/errors';

/**
 * Canonical tenant collection path (ADR-0005).
 * Example: churches/{churchId}/media_upload_sessions
 */
export function churchCollection(
  churchId: string,
  collection: string,
): string {
  const safeChurch = churchId.replace(/\.\./g, '').replace(/^\/+|\/+$/g, '');
  const safeColl = collection.replace(/\.\./g, '').replace(/^\/+|\/+$/g, '');
  return `churches/${safeChurch}/${safeColl}`;
}

/** Ensure a loaded document belongs to Ctx church; else 404. */
export function assertTenantDoc(
  ctx: Ctx,
  fields: Record<string, unknown> | null | undefined,
): asserts fields is Record<string, unknown> {
  if (!fields) throw notFound();
  const churchId = fields.churchId;
  if (typeof churchId !== 'string' || churchId !== ctx.churchId) {
    throw notFound();
  }
}

/** Read churchId from fields for cross-church tests / guards. */
export function docChurchId(
  fields: Record<string, unknown>,
): string | null {
  return typeof fields.churchId === 'string' ? fields.churchId : null;
}
