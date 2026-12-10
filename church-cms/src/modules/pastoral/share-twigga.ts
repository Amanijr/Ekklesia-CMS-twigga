import type { Ctx } from '@/platform/auth';
import { churchCollection } from '@/platform/db/tenant-docs';
import { newId } from '@/platform/db/ids';
import {
  twiggaGetDocument,
  twiggaQueryDocuments,
  twiggaSetDocument,
} from '@/platform/twigga/document';
import { listChurchIds } from '@/platform/twigga/platform-docs';
import {
  getChurchByIdTwigga,
  getChurchSettingsTwigga,
} from '@/modules/churches/repository-twigga';
import { readLogoMediaId } from '@/modules/churches/constants';
import type { Ctx as AuthCtx } from '@/platform/auth';

const SHARE_INDEX = 'pastoral_share_index';

export async function indexPastoralShareTwigga(
  churchId: string,
  contentId: string,
  fields: {
    status?: unknown;
    shareEnabled?: unknown;
    deletedAt?: unknown;
  },
) {
  await twiggaSetDocument(SHARE_INDEX, contentId, {
    id: contentId,
    contentId,
    churchId,
    status: typeof fields.status === 'string' ? fields.status : null,
    shareEnabled: fields.shareEnabled !== false,
    deletedAt: fields.deletedAt ? String(fields.deletedAt) : null,
    updatedAt: new Date().toISOString(),
  });
}

async function findPublishedShare(contentId: string) {
  const indexed = await twiggaGetDocument(SHARE_INDEX, contentId);
  if (indexed && !indexed.deletedAt && typeof indexed.churchId === 'string') {
    const content = await twiggaGetDocument(
      churchCollection(indexed.churchId, 'pastoral_contents'),
      contentId,
    );
    if (
      content &&
      !content.deletedAt &&
      content.status === 'published' &&
      String(content.churchId) === indexed.churchId
    ) {
      return { churchId: indexed.churchId, content };
    }
    return null;
  }

  for (const churchId of await listChurchIds()) {
    const content = await twiggaGetDocument(
      churchCollection(churchId, 'pastoral_contents'),
      contentId,
    );
    if (!content || content.deletedAt) continue;
    if (String(content.churchId) !== churchId) continue;
    if (content.status !== 'published') return null;
    await indexPastoralShareTwigga(churchId, contentId, content);
    return { churchId, content };
  }
  return null;
}

export async function loadShareOgRowTwigga(contentId: string) {
  const found = await findPublishedShare(contentId);
  if (!found) return null;
  const church = await getChurchByIdTwigga(found.churchId);
  if (!church) return null;
  const settings = await getChurchSettingsTwigga({
    churchId: found.churchId,
  } as AuthCtx);
  return {
    churchId: found.churchId,
    churchName: church.name || 'Church',
    logoMediaId: readLogoMediaId(
      (settings?.settings as Record<string, unknown> | undefined) ?? null,
    ),
  };
}

export async function getShareOgMediaTwigga(
  churchId: string,
  mediaId: string,
) {
  const fields = await twiggaGetDocument(
    churchCollection(churchId, 'media_assets'),
    mediaId,
  );
  if (!fields || fields.deletedAt) return null;
  if (String(fields.churchId) !== churchId) return null;
  return {
    storageKey: typeof fields.storageKey === 'string' ? fields.storageKey : null,
    contentType:
      typeof fields.contentType === 'string' ? fields.contentType : null,
  };
}

export async function countRecentShareActionsTwigga(
  ctx: Ctx,
  personId: string,
  contentId: string,
  since: Date,
) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'pastoral_share_rate_limits'),
    { limit: 500 },
  );
  return rows.filter((r) => {
    const f = r.fields;
    if (f.deletedAt) return false;
    if (String(f.churchId) !== ctx.churchId) return false;
    if (String(f.personId) !== personId) return false;
    if (String(f.contentId) !== contentId) return false;
    return new Date(String(f.createdAt)).getTime() > since.getTime();
  }).length;
}

export async function insertShareRateLimitTwigga(
  ctx: Ctx,
  personId: string,
  contentId: string,
) {
  const id = newId();
  await twiggaSetDocument(
    churchCollection(ctx.churchId, 'pastoral_share_rate_limits'),
    id,
    {
      id,
      churchId: ctx.churchId,
      contentId,
      personId,
      createdAt: new Date().toISOString(),
      deletedAt: null,
    },
  );
}

export async function insertShareEventTwigga(
  ctx: Ctx,
  contentId: string,
  channel: string,
) {
  const id = newId();
  await twiggaSetDocument(
    churchCollection(ctx.churchId, 'pastoral_share_events'),
    id,
    {
      id,
      churchId: ctx.churchId,
      contentId,
      channel,
      createdAt: new Date().toISOString(),
      deletedAt: null,
    },
  );
  return id;
}

export async function listShareEventsTwigga(ctx: Ctx) {
  const rows = await twiggaQueryDocuments(
    churchCollection(ctx.churchId, 'pastoral_share_events'),
    { limit: 500 },
  );
  return rows
    .map((r) => r.fields)
    .filter((f) => !f.deletedAt && String(f.churchId) === ctx.churchId);
}
