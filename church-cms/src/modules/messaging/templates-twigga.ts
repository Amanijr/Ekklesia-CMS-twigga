import type { Ctx } from '@/platform/auth';
import { churchCollection, assertTenantDoc } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import type { UpdateTemplateBody } from './schemas';

const COLLECTION = 'message_templates';

export type MessageTemplateDoc = {
  id: string;
  churchId: string;
  name: string;
  code: string;
  channel: string;
  locale: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string | null;
  updatedBy: string | null;
  deletedAt: string | null;
};

function path(churchId: string): string {
  return churchCollection(churchId, COLLECTION);
}

function asString(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

export function toMessageTemplateDoc(
  fields: Record<string, unknown>,
): MessageTemplateDoc {
  return {
    id: String(fields.id),
    churchId: String(fields.churchId),
    name: String(fields.name),
    code: String(fields.code),
    channel: String(fields.channel),
    locale: String(fields.locale),
    body: String(fields.body),
    createdAt: String(fields.createdAt),
    updatedAt: String(fields.updatedAt),
    createdBy: asString(fields.createdBy),
    updatedBy: asString(fields.updatedBy),
    deletedAt: asString(fields.deletedAt),
  };
}

export function templateRowFromDoc(doc: MessageTemplateDoc) {
  return {
    id: doc.id,
    churchId: doc.churchId,
    name: doc.name,
    code: doc.code,
    channel: doc.channel,
    locale: doc.locale,
    body: doc.body,
    createdAt: new Date(doc.createdAt),
    updatedAt: new Date(doc.updatedAt),
    createdBy: doc.createdBy,
    updatedBy: doc.updatedBy,
    deletedAt: doc.deletedAt ? new Date(doc.deletedAt) : null,
  };
}

export async function listTemplatesTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    limit: 200,
    orderBy: [{ fieldPath: 'name', direction: 'ASCENDING' }],
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toMessageTemplateDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .sort((a, b) => a.name.localeCompare(b.name) || a.code.localeCompare(b.code))
    .map(templateRowFromDoc);
}

export async function getTemplateTwigga(ctx: Ctx, id: string) {
  const fields = await twiggaGetDocument(path(ctx.churchId), id);
  if (!fields || fields.deletedAt) return null;
  assertTenantDoc(ctx, fields);
  return templateRowFromDoc(toMessageTemplateDoc(fields));
}

export async function findTemplateByCodeChannelLocaleTwigga(
  ctx: Ctx,
  input: { code: string; channel: string; locale: string },
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [
      { fieldPath: 'code', op: '==', value: input.code },
      { fieldPath: 'channel', op: '==', value: input.channel },
      { fieldPath: 'locale', op: '==', value: input.locale },
    ],
    limit: 5,
  });
  const match = rows.find((r) => {
    assertTenantDoc(ctx, r.fields);
    return !r.fields.deletedAt;
  });
  return match ? { id: String(match.fields.id) } : null;
}

export async function listTemplateBodiesByCodeChannelTwigga(
  ctx: Ctx,
  input: { code: string; channel: string },
) {
  const rows = await twiggaQueryDocuments(path(ctx.churchId), {
    filters: [
      { fieldPath: 'code', op: '==', value: input.code },
      { fieldPath: 'channel', op: '==', value: input.channel },
    ],
    limit: 20,
  });
  return rows
    .map((r) => {
      assertTenantDoc(ctx, r.fields);
      return toMessageTemplateDoc(r.fields);
    })
    .filter((d) => !d.deletedAt)
    .map((d) => ({ locale: d.locale, body: d.body }));
}

export async function insertTemplateTwigga(
  ctx: Ctx,
  input: {
    name: string;
    code: string;
    channel: string;
    locale?: string;
    body: string;
  },
): Promise<string> {
  const id = newId();
  const now = new Date().toISOString();
  const doc: MessageTemplateDoc = {
    id,
    churchId: ctx.churchId,
    name: input.name,
    code: input.code,
    channel: input.channel,
    locale: input.locale ?? 'sw',
    body: input.body,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  };
  await twiggaSetDocument(path(ctx.churchId), id, { ...doc });
  return id;
}

export async function updateTemplateTwigga(
  ctx: Ctx,
  id: string,
  body: UpdateTemplateBody,
): Promise<void> {
  const current = await getTemplateTwigga(ctx, id);
  if (!current) return;
  const next = {
    id: current.id,
    churchId: current.churchId,
    name: body.name ?? current.name,
    code: current.code,
    channel: current.channel,
    locale: body.locale ?? current.locale,
    body: body.body ?? current.body,
    createdAt: current.createdAt.toISOString(),
    updatedAt: new Date().toISOString(),
    createdBy: current.createdBy,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: current.deletedAt ? current.deletedAt.toISOString() : null,
  };
  await twiggaSetDocument(path(ctx.churchId), id, next);
}
