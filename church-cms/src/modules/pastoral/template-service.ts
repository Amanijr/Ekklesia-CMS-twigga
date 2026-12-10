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
  const { listTemplatesTwigga } = await import('./leftovers-twigga');
  const rows = await listTemplatesTwigga(
    ctx,
    Boolean(query.includeArchived),
    query.limit,
  );
  return {
    data: rows.map((row) => ({
      id: row.id,
      name: row.name,
      contentType: row.contentType,
      payload: row.payload as PastoralTemplatePayload,
      archivedAt: row.archivedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })),
    meta: { builtins: listBuiltInPastoralTemplates() },
  };
}

export async function createPastoralTemplate(
  ctx: Ctx,
  body: CreatePastoralTemplateBody,
) {
  assertCanManagePastoralTemplates(ctx);
  const tw = await import('./leftovers-twigga');
  const payload = pastoralTemplatePayloadSchema.parse(
    stripAudienceSpecificTemplateData(body.payload as Record<string, unknown>),
  );
  if (await tw.nameTakenTemplateTwigga(ctx, body.name)) {
    throw conflict('A template with that name already exists.');
  }
  const id = newId();
  const now = new Date().toISOString();
  await tw.saveTemplateTwigga(ctx, {
    id,
    churchId: ctx.churchId,
    name: body.name,
    contentType: body.contentType,
    payload,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
    deletedAt: null,
  });
  await writeAudit(getDb(), ctx, {
    action: 'pastoral_template.created',
    entityType: 'pastoral_template',
    entityId: id,
    metadata: { name: body.name, contentType: body.contentType },
  });
  return {
    id,
    name: body.name,
    contentType: body.contentType,
    payload,
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updatePastoralTemplate(
  ctx: Ctx,
  id: string,
  body: UpdatePastoralTemplateBody,
) {
  assertCanManagePastoralTemplates(ctx);
  const tw = await import('./leftovers-twigga');
  const existing = await tw.getTemplateTwigga(ctx, id);
  if (!existing) throw notFound();
  if (body.archived === true) {
    assertCanPublishPastoralContent(ctx);
  }
  if (
    body.name !== undefined &&
    (await tw.nameTakenTemplateTwigga(ctx, body.name, id))
  ) {
    throw conflict('A template with that name already exists.');
  }
  const now = new Date().toISOString();
  const next: Record<string, unknown> = {
    ...existing,
    ...(body.name !== undefined ? { name: body.name } : {}),
    ...(body.contentType !== undefined ? { contentType: body.contentType } : {}),
    ...(body.payload !== undefined
      ? {
          payload: pastoralTemplatePayloadSchema.parse(
            stripAudienceSpecificTemplateData(
              body.payload as Record<string, unknown>,
            ),
          ),
        }
      : {}),
    ...(body.archived === true ? { archivedAt: now } : {}),
    ...(body.archived === false ? { archivedAt: null } : {}),
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  };
  await tw.saveTemplateTwigga(ctx, next);
  if (body.archived === true) {
    await writeAudit(getDb(), ctx, {
      action: 'pastoral_template.archived',
      entityType: 'pastoral_template',
      entityId: id,
      metadata: { name: existing.name },
    });
  }
  return {
    id,
    name: String(next.name),
    contentType: String(next.contentType),
    payload: next.payload as PastoralTemplatePayload,
    archivedAt: next.archivedAt ? String(next.archivedAt) : null,
    createdAt: String(next.createdAt),
    updatedAt: String(next.updatedAt),
  };
}

export async function deletePastoralTemplate(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  const tw = await import('./leftovers-twigga');
  const existing = await tw.getTemplateTwigga(ctx, id);
  if (!existing) throw notFound();
  const now = new Date().toISOString();
  await tw.saveTemplateTwigga(ctx, {
    ...existing,
    archivedAt: existing.archivedAt ?? now,
    deletedAt: now,
    updatedBy: ctx.actor.userAccountId,
    updatedAt: now,
  });
  await writeAudit(getDb(), ctx, {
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
