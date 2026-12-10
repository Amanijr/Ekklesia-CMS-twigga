import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import type { SeriesDoc } from './leftovers-twigga';
import { newId } from '@/platform/db/ids';
import { conflict, forbidden, notFound, validationFailed } from '@/platform/errors';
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

function mapSeriesDoc(
  row: SeriesDoc,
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
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

async function replaceItemsTwigga(
  ctx: Ctx,
  series: SeriesDoc,
  items: NonNullable<CreateProgrammeBody['items']>,
) {
  const tw = await import('./leftovers-twigga');
  for (const item of items) {
    if (!(await tw.contentExistsTwigga(ctx, item.contentId))) {
      throw validationFailed(
        [{ field: 'items', code: 'invalid', message: 'Unknown content id.' }],
        'Invalid programme items',
      );
    }
  }
  series.items = items.map((item, idx) => ({
    id: newId(),
    contentId: item.contentId,
    dayNumber: item.dayNumber ?? idx + 1,
    sortOrder: item.sortOrder ?? idx,
  }));
  series.updatedAt = new Date().toISOString();
  series.updatedBy = ctx.actor.userAccountId;
  await tw.saveSeriesTwigga(series);
}

export async function listProgrammes(ctx: Ctx) {
  assertCanReadPastoralContent(ctx);
  
    const tw = await import('./leftovers-twigga');
    const rows = (await tw.listSeriesTwigga(ctx)).slice(0, 100);
    const result = [];
    for (const row of rows) {
      const items = await tw.hydrateSeriesItemsTwigga(ctx, row.items);
      result.push(mapSeriesDoc(row, items));
    }
    return result;
}

export async function getProgramme(ctx: Ctx, id: string) {
  assertCanReadPastoralContent(ctx);
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getSeriesTwigga(ctx, id);
    if (!row) throw notFound();
    return mapSeriesDoc(row, await tw.hydrateSeriesItemsTwigga(ctx, row.items));
}

export async function createProgramme(ctx: Ctx, body: CreateProgrammeBody) {
  assertCanWritePastoralContent(ctx);
  
    const tw = await import('./leftovers-twigga');
    const id = newId();
    const now = new Date().toISOString();
    const doc: SeriesDoc = {
      id,
      churchId: ctx.churchId,
      title: body.title,
      description: body.description ?? null,
      contentType: 'devotional_programme',
      coverMediaId: body.coverMediaId ?? null,
      status: 'draft',
      durationDays: body.durationDays ?? body.items?.length ?? null,
      notifyOnPublish: body.notifyOnPublish ?? true,
      items: [],
      createdAt: now,
      updatedAt: now,
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
      deletedAt: null,
    };
    await tw.saveSeriesTwigga(doc);
    if (body.items?.length) {
      await replaceItemsTwigga(ctx, doc, body.items);
    }
    return getProgramme(ctx, id);
}

export async function updateProgramme(
  ctx: Ctx,
  id: string,
  body: UpdateProgrammeBody,
) {
  assertCanWritePastoralContent(ctx);
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getSeriesTwigga(ctx, id);
    if (!row) throw notFound();
    if (row.status === 'archived') {
      throw conflict('Archived programmes cannot be edited.');
    }
    row.title = body.title ?? row.title;
    row.description =
      body.description === undefined ? row.description : body.description;
    row.durationDays =
      body.durationDays === undefined ? row.durationDays : body.durationDays;
    row.coverMediaId =
      body.coverMediaId === undefined ? row.coverMediaId : body.coverMediaId;
    row.notifyOnPublish = body.notifyOnPublish ?? row.notifyOnPublish;
    row.updatedBy = ctx.actor.userAccountId;
    row.updatedAt = new Date().toISOString();
    await tw.saveSeriesTwigga(row);
    if (body.items) {
      await replaceItemsTwigga(ctx, row, body.items);
    }
    return getProgramme(ctx, id);
}

export async function publishProgramme(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getSeriesTwigga(ctx, id);
    if (!row) throw notFound();
    if (row.items.length === 0) {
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
    row.status = 'published';
    row.updatedBy = ctx.actor.userAccountId;
    row.updatedAt = new Date().toISOString();
    await tw.saveSeriesTwigga(row);
    return getProgramme(ctx, id);
}

export async function archiveProgramme(ctx: Ctx, id: string) {
  assertCanPublishPastoralContent(ctx);
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getSeriesTwigga(ctx, id);
    if (!row) throw notFound();
    row.status = 'archived';
    row.updatedBy = ctx.actor.userAccountId;
    row.updatedAt = new Date().toISOString();
    await tw.saveSeriesTwigga(row);
    return getProgramme(ctx, id);
}

export async function listPublishedProgrammesForMember(ctx: Ctx) {
  const personId = requirePersonId(ctx);
  
    const tw = await import('./leftovers-twigga');
    const rows = (await tw.listSeriesTwigga(ctx))
      .filter((r) => r.status === 'published')
      .slice(0, 50);
    const result = [];
    for (const row of rows) {
      const items = (await tw.hydrateSeriesItemsTwigga(ctx, row.items)).filter(
        (i) => i.status === 'published',
      );
      if (items.length === 0) continue;
      const enrolment = await tw.getEnrolmentTwigga(ctx, row.id, personId);
      result.push(
        mapSeriesDoc(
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
  
    const tw = await import('./leftovers-twigga');
    const row = await tw.getSeriesTwigga(ctx, id);
    if (!row || row.status !== 'published') throw notFound();
    const items = (await tw.hydrateSeriesItemsTwigga(ctx, row.items)).filter(
      (i) => i.status === 'published',
    );
    const enrolment = await tw.getEnrolmentTwigga(ctx, id, personId);
    return mapSeriesDoc(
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
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.getEnrolmentTwigga(ctx, seriesId, personId);
    if (existing && existing.status !== 'withdrawn') {
      return getPublishedProgrammeForMember(ctx, seriesId);
    }
    const now = new Date().toISOString();
    if (existing?.status === 'withdrawn') {
      await tw.saveEnrolmentTwigga(ctx, {
        ...existing.fields,
        id: existing.id,
        status: 'enrolled',
        currentDayNumber: 1,
        completedDayNumbers: [],
        completedAt: null,
        enrolledAt: now,
        deletedAt: null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: now,
      });
    } else {
      await tw.saveEnrolmentTwigga(ctx, {
        id: newId(),
        churchId: ctx.churchId,
        personId,
        seriesId,
        status: 'enrolled',
        currentDayNumber: 1,
        completedDayNumbers: [],
        completedAt: null,
        enrolledAt: now,
        createdAt: now,
        updatedAt: now,
        createdBy: ctx.actor.userAccountId,
        updatedBy: ctx.actor.userAccountId,
        deletedAt: null,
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

  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.getEnrolmentTwigga(ctx, seriesId, personId);
    if (existing) {
      const now = new Date().toISOString();
      await tw.saveEnrolmentTwigga(ctx, {
        ...existing.fields,
        id: existing.id,
        status: done ? 'completed' : 'in_progress',
        currentDayNumber: done ? body.dayNumber : nextDay,
        completedDayNumbers: completedList,
        completedAt: done ? now : null,
        updatedBy: ctx.actor.userAccountId,
        updatedAt: now,
      });
    }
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
  
    const tw = await import('./leftovers-twigga');
    const existing = await tw.getEnrolmentTwigga(ctx, seriesId, personId);
    if (existing) {
      await tw.saveEnrolmentTwigga(ctx, {
        ...existing.fields,
        id: existing.id,
        status: 'withdrawn',
        updatedBy: ctx.actor.userAccountId,
        updatedAt: new Date().toISOString(),
      });
    }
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
