import { and, desc, eq, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { writeAudit } from '@/platform/audit';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import {
  assertCanManagePastoralTemplates,
  assertCanPublishPastoralContent,
  assertCanReadPastoralContent,
} from './policies';
import { pastoralTemplates } from './db-schema';
import * as repo from './repository';
import type {
  CreatePastoralTemplateBody,
  ListPastoralTemplatesQuery,
  PastoralTemplatePayload,
  SaveAsPastoralTemplateBody,
  UpdatePastoralTemplateBody,
} from './schemas';
import { pastoralTemplatePayloadSchema } from './schemas';
import {
  BUILT_IN_TEMPLATES,
  applyBuiltInTemplate,
  stripAudienceSpecificTemplateData,
} from './templates';

function toTemplateRow(row: typeof pastoralTemplates.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    contentType: row.contentType,
    payload: row.payload as PastoralTemplatePayload,
    archivedAt: row.archivedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function listBuiltInPastoralTemplates() {
  return BUILT_IN_TEMPLATES.map((t) => ({
    id: t.id,
    kind: 'builtin' as const,
    contentType: t.contentType,
    nameKey: t.nameKey,
    descriptionKey: t.descriptionKey,
    aspect: t.defaults.aspect,
    fieldPrompts: t.fieldPrompts,
    showInHome: t.defaults.surfaces.showInHome,
    showInSpiritualGrowth: t.defaults.surfaces.showInSpiritualGrowth,
    reactionsEnabled: t.defaults.interactions.reactionsEnabled,
    commentsEnabled: t.defaults.interactions.commentsEnabled,
    repliesEnabled: t.defaults.interactions.repliesEnabled,
    shareEnabled: t.defaults.interactions.shareEnabled,
    suggestVerseCard: Boolean(t.defaults.fields.suggestVerseCard),
    preferMinistryAuthor: Boolean(t.defaults.fields.preferMinistryAuthor),
    suggestEventLink: Boolean(t.defaults.fields.suggestEventLink),
    suggestCarousel: Boolean(t.defaults.fields.suggestCarousel),
  }));
}

export function applyBuiltInPastoralTemplate(id: string) {
  const applied = applyBuiltInTemplate(id);
  if (!applied) throw notFound();
  return applied;
}

export async function listPastoralTemplates(
  ctx: Ctx,
  query: ListPastoralTemplatesQuery,
) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const conditions = [
    eq(pastoralTemplates.churchId, ctx.churchId),
    isNull(pastoralTemplates.deletedAt),
  ];
  if (!query.includeArchived) {
    conditions.push(isNull(pastoralTemplates.archivedAt));
  }
  const rows = await db
    .select()
    .from(pastoralTemplates)
    .where(and(...conditions))
    .orderBy(desc(pastoralTemplates.updatedAt))
    .limit(query.limit);
  return {
    data: rows.map(toTemplateRow),
    meta: {
      builtins: listBuiltInPastoralTemplates(),
    },
  };
}

export async function createPastoralTemplate(
  ctx: Ctx,
  body: CreatePastoralTemplateBody,
) {
  assertCanManagePastoralTemplates(ctx);
  const db = getDb();
  const payload = pastoralTemplatePayloadSchema.parse(
    stripAudienceSpecificTemplateData(body.payload as Record<string, unknown>),
  );
  const id = newId();
  try {
    await db.insert(pastoralTemplates).values({
      id,
      churchId: ctx.churchId,
      name: body.name,
      contentType: body.contentType,
      payload,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  } catch {
    throw conflict('A template with that name already exists.');
  }
  await writeAudit(db, ctx, {
    action: 'pastoral_template.created',
    entityType: 'pastoral_template',
    entityId: id,
    metadata: { name: body.name, contentType: body.contentType },
  });
  const [row] = await db
    .select()
    .from(pastoralTemplates)
    .where(
      and(
        eq(pastoralTemplates.id, id),
        eq(pastoralTemplates.churchId, ctx.churchId),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return toTemplateRow(row);
}

export async function updatePastoralTemplate(
  ctx: Ctx,
  id: string,
  body: UpdatePastoralTemplateBody,
) {
  assertCanManagePastoralTemplates(ctx);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(pastoralTemplates)
    .where(
      and(
        eq(pastoralTemplates.id, id),
        eq(pastoralTemplates.churchId, ctx.churchId),
        isNull(pastoralTemplates.deletedAt),
      ),
    )
    .limit(1);
  if (!existing) throw notFound();

  if (body.archived === true) {
    assertCanPublishPastoralContent(ctx);
  }

  const patch: Partial<typeof pastoralTemplates.$inferInsert> = {
    updatedBy: ctx.actor.userAccountId,
    updatedAt: new Date(),
  };
  if (body.name !== undefined) patch.name = body.name;
  if (body.contentType !== undefined) patch.contentType = body.contentType;
  if (body.payload !== undefined) {
    patch.payload = pastoralTemplatePayloadSchema.parse(
      stripAudienceSpecificTemplateData(
        body.payload as Record<string, unknown>,
      ),
    );
  }
  if (body.archived === true) patch.archivedAt = new Date();
  if (body.archived === false) patch.archivedAt = null;

  try {
    await db
      .update(pastoralTemplates)
      .set(patch)
      .where(
        and(
          eq(pastoralTemplates.id, id),
          eq(pastoralTemplates.churchId, ctx.churchId),
        ),
      );
  } catch {
    throw conflict('A template with that name already exists.');
  }

  if (body.archived === true) {
    await writeAudit(db, ctx, {
      action: 'pastoral_template.archived',
      entityType: 'pastoral_template',
      entityId: id,
      metadata: { name: existing.name },
    });
  }

  const [row] = await db
    .select()
    .from(pastoralTemplates)
    .where(
      and(
        eq(pastoralTemplates.id, id),
        eq(pastoralTemplates.churchId, ctx.churchId),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return toTemplateRow(row);
}

export async function deletePastoralTemplate(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  const db = getDb();
  const [existing] = await db
    .select()
    .from(pastoralTemplates)
    .where(
      and(
        eq(pastoralTemplates.id, id),
        eq(pastoralTemplates.churchId, ctx.churchId),
        isNull(pastoralTemplates.deletedAt),
      ),
    )
    .limit(1);
  if (!existing) throw notFound();
  await db
    .update(pastoralTemplates)
    .set({
      archivedAt: existing.archivedAt ?? new Date(),
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pastoralTemplates.id, id),
        eq(pastoralTemplates.churchId, ctx.churchId),
      ),
    );
  await writeAudit(db, ctx, {
    action: 'pastoral_template.archived',
    entityType: 'pastoral_template',
    entityId: id,
    metadata: { name: existing.name, deleted: true },
  });
  return { ok: true };
}

export async function saveAsPastoralTemplate(
  ctx: Ctx,
  body: SaveAsPastoralTemplateBody,
) {
  assertCanManagePastoralTemplates(ctx);
  let payload: PastoralTemplatePayload;
  let contentType: string;

  if (body.payload) {
    payload = pastoralTemplatePayloadSchema.parse(
      stripAudienceSpecificTemplateData(body.payload as Record<string, unknown>),
    );
    contentType = payload.contentType;
  } else if (body.contentId) {
    const db = getDb();
    const row = await repo.getPastoralContent(db, ctx, body.contentId);
    if (!row) throw notFound();
    const [audiences, media, translations, ministryTags] = await Promise.all([
      repo.listPastoralContentAudiences(db, ctx, body.contentId),
      repo.listPastoralContentMedia(db, ctx, body.contentId),
      repo.listPastoralContentTranslations(db, ctx, body.contentId),
      repo.listPastoralContentMinistryTags(db, ctx, body.contentId),
    ]);
    const snapshot = repo.snapshotFromContent(row, audiences, media, {
      translations,
      ministryTags,
    });
    const stripped = stripAudienceSpecificTemplateData(snapshot);
    const parsed = pastoralTemplatePayloadSchema.safeParse({
      contentType: stripped.contentType,
      title: stripped.title,
      summary: stripped.summary ?? undefined,
      body: stripped.body ?? undefined,
      bodyFormat: stripped.bodyFormat ?? undefined,
      scriptureReferences: stripped.scriptureReferences,
      reflectionQuestions: stripped.reflectionQuestions,
      prayerPoints: stripped.prayerPoints,
      verseText: stripped.verseText ?? undefined,
      bibleTranslation: stripped.bibleTranslation ?? undefined,
      speakerName: stripped.speakerName ?? undefined,
      sermonDate: stripped.sermonDate ?? undefined,
      authorLabel: stripped.authorLabel ?? undefined,
      coverMediaId: stripped.coverMediaId ?? undefined,
      showInHome: stripped.showInHome,
      showInSpiritualGrowth: stripped.showInSpiritualGrowth,
      reactionsEnabled: stripped.reactionsEnabled,
      commentsEnabled: stripped.commentsEnabled,
      repliesEnabled: stripped.repliesEnabled,
      shareEnabled: stripped.shareEnabled,
      primaryLanguage: stripped.primaryLanguage,
      translations: stripped.translations,
    });
    if (!parsed.success) {
      throw validationFailed(
        parsed.error.issues.map((issue) => ({
          field: issue.path.join('.') || 'payload',
          code: String(issue.code),
          message: issue.message,
        })),
      );
    }
    payload = parsed.data;
    contentType = row.contentType;
  } else {
    throw validationFailed([
      {
        field: 'payload',
        code: 'required',
        message: 'contentId or payload is required',
      },
    ]);
  }

  return createPastoralTemplate(ctx, {
    name: body.name,
    contentType: contentType as CreatePastoralTemplateBody['contentType'],
    payload,
  });
}
