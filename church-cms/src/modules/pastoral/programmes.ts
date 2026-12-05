import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { conflict, forbidden, notFound, validationFailed } from '@/platform/errors';
import { type PastoralEnrolmentStatus } from './constants';
import {
  memberProgrammeEnrolments,
  pastoralContentSeries,
  pastoralContents,
  pastoralSeriesItems,
} from './db-schema';
import {
  assertCanPublishPastoralContent,
  assertCanReadPastoralContent,
  assertCanWritePastoralContent,
} from './policies';

export const createProgrammeBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(5_000).optional(),
    durationDays: z.number().int().min(1).max(365).optional(),
    coverMediaId: z.guid().nullable().optional(),
    notifyOnPublish: z.boolean().optional(),
    items: z
      .array(
        z
          .object({
            contentId: z.guid(),
            dayNumber: z.number().int().min(1).max(365).optional(),
            sortOrder: z.number().int().min(0).max(10_000).optional(),
          })
          .strict(),
      )
      .max(365)
      .optional(),
  })
  .strict();
export type CreateProgrammeBody = z.infer<typeof createProgrammeBodySchema>;

export const updateProgrammeBodySchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(5_000).nullable().optional(),
    durationDays: z.number().int().min(1).max(365).nullable().optional(),
    coverMediaId: z.guid().nullable().optional(),
    notifyOnPublish: z.boolean().optional(),
    items: z
      .array(
        z
          .object({
            contentId: z.guid(),
            dayNumber: z.number().int().min(1).max(365).optional(),
            sortOrder: z.number().int().min(0).max(10_000).optional(),
          })
          .strict(),
      )
      .max(365)
      .optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field' });
export type UpdateProgrammeBody = z.infer<typeof updateProgrammeBodySchema>;

export const completeProgrammeDayBodySchema = z
  .object({
    dayNumber: z.number().int().min(1).max(365),
  })
  .strict();
export type CompleteProgrammeDayBody = z.infer<
  typeof completeProgrammeDayBodySchema
>;

function requirePersonId(ctx: Ctx): string {
  if (!ctx.actor.personId) throw forbidden();
  return ctx.actor.personId;
}

function mapSeries(
  row: typeof pastoralContentSeries.$inferSelect,
  items: {
    id: string;
    contentId: string;
    dayNumber: number | null;
    sortOrder: number;
    title?: string;
    contentType?: string;
    status?: string;
  }[] = [],
  enrolment?: {
    status: string;
    currentDayNumber: number;
    completedDayNumbers: number[];
    completedAt: string | null;
  } | null,
) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    contentType: row.contentType ?? 'devotional_programme',
    coverMediaId: row.coverMediaId,
    coverUrl: row.coverMediaId
      ? `/api/v1/media/${row.coverMediaId}/content`
      : null,
    status: row.status,
    durationDays: row.durationDays,
    notifyOnPublish: row.notifyOnPublish,
    itemCount: items.length,
    items: items.map((i) => ({
      id: i.id,
      contentId: i.contentId,
      dayNumber: i.dayNumber,
      sortOrder: i.sortOrder,
      title: i.title,
      contentType: i.contentType,
      status: i.status,
      href: `/spiritual-growth/${i.contentId}`,
    })),
    enrolment: enrolment ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadItems(ctx: Ctx, seriesId: string) {
  const db = getDb();
  const links = await db
    .select()
    .from(pastoralSeriesItems)
    .where(
      and(
        eq(pastoralSeriesItems.churchId, ctx.churchId),
        eq(pastoralSeriesItems.seriesId, seriesId),
        isNull(pastoralSeriesItems.deletedAt),
      ),
    )
    .orderBy(
      asc(pastoralSeriesItems.dayNumber),
      asc(pastoralSeriesItems.sortOrder),
    );

  if (links.length === 0) return [];

  const contents = await db
    .select()
    .from(pastoralContents)
    .where(
      and(
        eq(pastoralContents.churchId, ctx.churchId),
        inArray(
          pastoralContents.id,
          links.map((l) => l.contentId),
        ),
        isNull(pastoralContents.deletedAt),
      ),
    );
  const byId = new Map(contents.map((c) => [c.id, c]));

  return links.map((l) => {
    const c = byId.get(l.contentId);
    return {
      id: l.id,
      contentId: l.contentId,
      dayNumber: l.dayNumber,
      sortOrder: l.sortOrder,
      title: c?.title,
      contentType: c?.contentType,
      status: c?.status,
    };
  });
}

async function replaceItems(
  ctx: Ctx,
  seriesId: string,
  items: NonNullable<CreateProgrammeBody['items']>,
) {
  const db = getDb();
  const contentIds = items.map((i) => i.contentId);
  if (contentIds.length > 0) {
    const rows = await db
      .select({ id: pastoralContents.id })
      .from(pastoralContents)
      .where(
        and(
          eq(pastoralContents.churchId, ctx.churchId),
          inArray(pastoralContents.id, contentIds),
          isNull(pastoralContents.deletedAt),
        ),
      );
    if (rows.length !== contentIds.length) {
      throw validationFailed(
        [{ field: 'items', code: 'invalid', message: 'Unknown content id.' }],
        'Invalid programme items',
      );
    }
  }

  await db
    .update(pastoralSeriesItems)
    .set({
      deletedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(pastoralSeriesItems.churchId, ctx.churchId),
        eq(pastoralSeriesItems.seriesId, seriesId),
        isNull(pastoralSeriesItems.deletedAt),
      ),
    );

  for (const [idx, item] of items.entries()) {
    await db.insert(pastoralSeriesItems).values({
      id: newId(),
      churchId: ctx.churchId,
      seriesId,
      contentId: item.contentId,
      dayNumber: item.dayNumber ?? idx + 1,
      sortOrder: item.sortOrder ?? idx,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
}

export async function listProgrammes(ctx: Ctx) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const rows = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .orderBy(desc(pastoralContentSeries.updatedAt))
    .limit(100);

  const result = [];
  for (const row of rows) {
    const items = await loadItems(ctx, row.id);
    result.push(mapSeries(row, items));
  }
  return result;
}

export async function getProgramme(ctx: Ctx, id: string) {
  assertCanReadPastoralContent(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        eq(pastoralContentSeries.id, id),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  return mapSeries(row, await loadItems(ctx, id));
}

export async function createProgramme(ctx: Ctx, body: CreateProgrammeBody) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const id = newId();
  await db.insert(pastoralContentSeries).values({
    id,
    churchId: ctx.churchId,
    title: body.title,
    description: body.description ?? null,
    contentType: 'devotional_programme',
    coverMediaId: body.coverMediaId ?? null,
    status: 'draft',
    durationDays: body.durationDays ?? body.items?.length ?? null,
    notifyOnPublish: body.notifyOnPublish ?? true,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  if (body.items?.length) {
    await replaceItems(ctx, id, body.items);
  }
  return getProgramme(ctx, id);
}

export async function updateProgramme(
  ctx: Ctx,
  id: string,
  body: UpdateProgrammeBody,
) {
  assertCanWritePastoralContent(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        eq(pastoralContentSeries.id, id),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  if (row.status === 'archived') {
    throw conflict('Archived programmes cannot be edited.');
  }

  await db
    .update(pastoralContentSeries)
    .set({
      title: body.title ?? row.title,
      description:
        body.description === undefined ? row.description : body.description,
      durationDays:
        body.durationDays === undefined ? row.durationDays : body.durationDays,
      coverMediaId:
        body.coverMediaId === undefined ? row.coverMediaId : body.coverMediaId,
      notifyOnPublish: body.notifyOnPublish ?? row.notifyOnPublish,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(pastoralContentSeries.id, id));

  if (body.items) {
    await replaceItems(ctx, id, body.items);
  }
  return getProgramme(ctx, id);
}

export async function publishProgramme(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        eq(pastoralContentSeries.id, id),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  const items = await loadItems(ctx, id);
  if (items.length === 0) {
    throw validationFailed(
      [
        {
          field: 'items',
          code: 'required',
          message: 'Add at least one day before publishing.',
        },
      ],
      'Programme has no items',
    );
  }
  await db
    .update(pastoralContentSeries)
    .set({
      status: 'published',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(pastoralContentSeries.id, id));
  return getProgramme(ctx, id);
}

export async function archiveProgramme(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        eq(pastoralContentSeries.id, id),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  await db
    .update(pastoralContentSeries)
    .set({
      status: 'archived',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(eq(pastoralContentSeries.id, id));
  return getProgramme(ctx, id);
}

async function getEnrolment(ctx: Ctx, seriesId: string, personId: string) {
  const db = getDb();
  const [row] = await db
    .select()
    .from(memberProgrammeEnrolments)
    .where(
      and(
        eq(memberProgrammeEnrolments.churchId, ctx.churchId),
        eq(memberProgrammeEnrolments.seriesId, seriesId),
        eq(memberProgrammeEnrolments.personId, personId),
        isNull(memberProgrammeEnrolments.deletedAt),
      ),
    )
    .limit(1);
  if (!row) return null;
  return {
    status: row.status as PastoralEnrolmentStatus,
    currentDayNumber: row.currentDayNumber,
    completedDayNumbers: (row.completedDayNumbers as number[]) ?? [],
    completedAt: row.completedAt?.toISOString() ?? null,
    enrolledAt: row.enrolledAt.toISOString(),
  };
}

export async function listPublishedProgrammesForMember(ctx: Ctx) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const rows = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        eq(pastoralContentSeries.status, 'published'),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .orderBy(desc(pastoralContentSeries.updatedAt))
    .limit(50);

  const result = [];
  for (const row of rows) {
    const items = (await loadItems(ctx, row.id)).filter(
      (i) => i.status === 'published',
    );
    if (items.length === 0) continue;
    const enrolment = await getEnrolment(ctx, row.id, personId);
    result.push(
      mapSeries(
        row,
        items,
        enrolment
          ? {
              status: enrolment.status,
              currentDayNumber: enrolment.currentDayNumber,
              completedDayNumbers: enrolment.completedDayNumbers,
              completedAt: enrolment.completedAt,
            }
          : null,
      ),
    );
  }
  return result;
}

export async function getPublishedProgrammeForMember(ctx: Ctx, id: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  const [row] = await db
    .select()
    .from(pastoralContentSeries)
    .where(
      and(
        eq(pastoralContentSeries.churchId, ctx.churchId),
        eq(pastoralContentSeries.id, id),
        eq(pastoralContentSeries.status, 'published'),
        isNull(pastoralContentSeries.deletedAt),
      ),
    )
    .limit(1);
  if (!row) throw notFound();
  const items = (await loadItems(ctx, id)).filter(
    (i) => i.status === 'published',
  );
  const enrolment = await getEnrolment(ctx, id, personId);
  return mapSeries(
    row,
    items,
    enrolment
      ? {
          status: enrolment.status,
          currentDayNumber: enrolment.currentDayNumber,
          completedDayNumbers: enrolment.completedDayNumbers,
          completedAt: enrolment.completedAt,
        }
      : null,
  );
}

export async function enrolInProgramme(ctx: Ctx, seriesId: string) {
  const personId = requirePersonId(ctx);
  await getPublishedProgrammeForMember(ctx, seriesId);
  const db = getDb();
  const existing = await getEnrolment(ctx, seriesId, personId);
  if (existing && existing.status !== 'withdrawn') {
    return getPublishedProgrammeForMember(ctx, seriesId);
  }

  if (existing?.status === 'withdrawn') {
    await db
      .update(memberProgrammeEnrolments)
      .set({
        status: 'enrolled',
        currentDayNumber: 1,
        completedDayNumbers: [],
        completedAt: null,
        enrolledAt: new Date(),
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(memberProgrammeEnrolments.churchId, ctx.churchId),
          eq(memberProgrammeEnrolments.personId, personId),
          eq(memberProgrammeEnrolments.seriesId, seriesId),
        ),
      );
  } else {
    await db.insert(memberProgrammeEnrolments).values({
      id: newId(),
      churchId: ctx.churchId,
      personId,
      seriesId,
      status: 'enrolled',
      currentDayNumber: 1,
      completedDayNumbers: [],
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  }
  return getPublishedProgrammeForMember(ctx, seriesId);
}

export async function completeProgrammeDay(
  ctx: Ctx,
  seriesId: string,
  body: CompleteProgrammeDayBody,
) {
  const personId = requirePersonId(ctx);
  const programme = await getPublishedProgrammeForMember(ctx, seriesId);
  const enrolment = programme.enrolment;
  if (!enrolment) {
    throw conflict('Enrol in this programme before tracking progress.');
  }

  const dayExists = programme.items.some(
    (i) => (i.dayNumber ?? 0) === body.dayNumber,
  );
  if (!dayExists) {
    throw validationFailed(
      [{ field: 'dayNumber', code: 'invalid', message: 'Unknown programme day.' }],
      'Invalid day',
    );
  }

  const completed = new Set(enrolment.completedDayNumbers);
  completed.add(body.dayNumber);
  const completedList = [...completed].sort((a, b) => a - b);
  const totalDays =
    programme.durationDays ??
    Math.max(...programme.items.map((i) => i.dayNumber ?? 0), 0);
  const done = totalDays > 0 && completedList.length >= totalDays;
  const nextDay =
    programme.items
      .map((i) => i.dayNumber ?? 0)
      .filter((d) => d > 0 && !completed.has(d))
      .sort((a, b) => a - b)[0] ?? body.dayNumber;

  const db = getDb();
  await db
    .update(memberProgrammeEnrolments)
    .set({
      status: done ? 'completed' : 'in_progress',
      currentDayNumber: done ? body.dayNumber : nextDay,
      completedDayNumbers: completedList,
      completedAt: done ? new Date() : null,
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberProgrammeEnrolments.churchId, ctx.churchId),
        eq(memberProgrammeEnrolments.personId, personId),
        eq(memberProgrammeEnrolments.seriesId, seriesId),
        isNull(memberProgrammeEnrolments.deletedAt),
      ),
    );

  // Best-effort: mark linked content complete in private library.
  const item = programme.items.find((i) => i.dayNumber === body.dayNumber);
  if (item) {
    try {
      const { upsertProgress } = await import('./member-library');
      await upsertProgress(ctx, item.contentId, { status: 'completed' });
    } catch {
      /* ignore audience mismatches */
    }
  }

  return getPublishedProgrammeForMember(ctx, seriesId);
}

export async function withdrawFromProgramme(ctx: Ctx, seriesId: string) {
  const personId = requirePersonId(ctx);
  const db = getDb();
  await db
    .update(memberProgrammeEnrolments)
    .set({
      status: 'withdrawn',
      updatedBy: ctx.actor.userAccountId,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(memberProgrammeEnrolments.churchId, ctx.churchId),
        eq(memberProgrammeEnrolments.personId, personId),
        eq(memberProgrammeEnrolments.seriesId, seriesId),
        isNull(memberProgrammeEnrolments.deletedAt),
      ),
    );
  return getPublishedProgrammeForMember(ctx, seriesId);
}

/** Used by Spiritual Growth hub — published programmes as catalogue cards. */
export async function listProgrammeHubItems(ctx: Ctx) {
  const programmes = await listPublishedProgrammesForMember(ctx);
  return programmes.map((p) => {
    const continueItem = p.enrolment
      ? p.items.find((i) => i.dayNumber === p.enrolment!.currentDayNumber)
      : p.items[0];
    return {
      id: p.id,
      contentType: 'devotional_programme' as const,
      title: p.title,
      summary: p.description,
      href: `/spiritual-growth/programmes/${p.id}`,
      publishedAt: p.updatedAt,
      coverUrl: p.coverUrl,
      authorLabel: p.enrolment
        ? `Day ${p.enrolment.currentDayNumber}${
            p.durationDays ? ` of ${p.durationDays}` : ''
          }`
        : p.durationDays
          ? `${p.durationDays}-day programme`
          : `${p.itemCount} days`,
      speakerName: null as string | null,
      sermonDate: null as string | null,
      verseText: null as string | null,
      bibleTranslation: null as string | null,
      durationSeconds: null as number | null,
      estimatedReadMinutes: null as number | null,
      enrolmentStatus: p.enrolment?.status ?? null,
      continueHref: continueItem?.href ?? `/spiritual-growth/programmes/${p.id}`,
    };
  });
}
