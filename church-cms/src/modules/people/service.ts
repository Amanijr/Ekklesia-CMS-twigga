import type { Ctx } from '@/platform/auth';
import {
  generateMemberPin,
  updateCredentialPin,
} from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { writeAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import { notFound, validationFailed } from '@/platform/errors';
import { retireMediaAsset } from '@/modules/media';
import { createVisitorMembership } from '@/modules/membership/repository';
import { notifyPinReset } from '@/modules/membership/join-request-notify';
import { getChurchById } from '@/modules/churches/repository';
import { toPersonResponse } from './mappers';
import {
  assertCanCreatePeople,
  assertCanEditOwnProfile,
  assertCanManageContacts,
  assertCanReadDirectory,
  assertCanReadOwnProfile,
  assertCanReadPeople,
  assertCanUpdatePeople,
  canReadRestrictedPeopleFields,
} from './policies';
import type {
  CreatePersonBody,
  CreatePersonContactBody,
  ListDirectoryQuery,
  ListPeopleQuery,
  UpdateMyProfileBody,
  UpdatePersonBody,
} from './schemas';
import * as repo from './repository';

/** Soft-delete + unlink blob when photo is replaced or cleared. */
async function maybeRetirePreviousPhoto(
  ctx: Ctx,
  previousId: string | null | undefined,
  nextId: string | null | undefined,
): Promise<void> {
  if (nextId === undefined) return;
  if (!previousId || previousId === nextId) return;
  try {
    await retireMediaAsset(ctx, previousId);
  } catch {
    // Best-effort GC — profile update already committed.
  }
}

async function requireActorPersonId(ctx: Ctx): Promise<string> {
  const personId = await repo.findPersonIdForUser(getDb(), ctx);
  if (!personId) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'required',
        message: 'No person linked to this account for the active church',
      },
    ]);
  }
  return personId;
}

function personDtoOptions(ctx: Ctx, personId: string) {
  const isSelf = ctx.actor.personId === personId;
  return {
    includeRestricted: isSelf || canReadRestrictedPeopleFields(ctx),
  };
}

export async function listPeople(ctx: Ctx, query: ListPeopleQuery) {
  assertCanReadPeople(ctx);
  const db = getDb();
  const rows = await repo.listPeopleForChurch(db, ctx, {
    q: query.q,
    limit: query.limit,
    cursor: query.cursor,
  });
  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  const data = await Promise.all(
    page.map(async (row) => {
      const contacts = await repo.listContactsForPerson(db, row.id, ctx);
      return toPersonResponse(row, contacts, personDtoOptions(ctx, row.id));
    }),
  );
  return {
    data,
    meta: {
      limit: query.limit,
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
      hasMore,
    },
  };
}

export async function getPerson(ctx: Ctx, personId: string) {
  assertCanReadPeople(ctx, personId);
  const db = getDb();
  const row = await repo.getPersonInChurch(db, ctx, personId);
  if (!row) throw notFound();
  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  return toPersonResponse(row, contacts, personDtoOptions(ctx, personId));
}

export async function createPerson(ctx: Ctx, body: CreatePersonBody) {
  assertCanCreatePeople(ctx);
  const db = getDb();

  const personId = await repo.insertPerson(db, ctx, body);
  await createVisitorMembership(db, ctx, personId);
  await writeAudit(db, ctx, {
    action: 'people.person.created',
    entityType: 'person',
    entityId: personId,
  });

  const row = await repo.getPersonInChurch(db, ctx, personId);
  if (!row) throw notFound();
  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  return toPersonResponse(row, contacts, personDtoOptions(ctx, personId));
}

export async function updatePerson(ctx: Ctx, personId: string, body: UpdatePersonBody) {
  assertCanUpdatePeople(ctx, personId);
  const db = getDb();
  const existing = await repo.getPersonInChurch(db, ctx, personId);
  if (!existing) throw notFound();

  await repo.updatePersonRow(db, ctx, personId, body);
  await maybeRetirePreviousPhoto(
    ctx,
    existing.photoMediaId,
    body.photoMediaId,
  );
  await writeAudit(db, ctx, {
    action: 'people.person.updated',
    entityType: 'person',
    entityId: personId,
  });

  const row = await repo.getPersonInChurch(db, ctx, personId);
  if (!row) throw notFound();
  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  return toPersonResponse(row, contacts, personDtoOptions(ctx, personId));
}

export async function getMyProfile(ctx: Ctx) {
  const personId = await requireActorPersonId(ctx);
  assertCanReadOwnProfile(ctx, personId);
  const db = getDb();
  const row = await repo.getPersonInChurch(db, ctx, personId);
  if (!row) throw notFound();
  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  return toPersonResponse(row, contacts, { includeRestricted: true });
}

export async function updateMyProfile(ctx: Ctx, body: UpdateMyProfileBody) {
  // requireActorPersonId resolves the org-linked person — that is self by
  // definition. Do not gate on preferences:self / actor.personId claim: admin
  // sessions sometimes omit personId on claims while still having an org link,
  // which 403'd language switching after the cookie was set.
  const personId = await requireActorPersonId(ctx);
  if (ctx.actor.personId && ctx.actor.personId !== personId) {
    assertCanEditOwnProfile(ctx, personId);
  }
  const db = getDb();
  const existing = await repo.getPersonInChurch(db, ctx, personId);
  if (!existing) throw notFound();

  const patch: {
    preferredLocale?: string;
    directoryOptIn?: boolean;
    photoMediaId?: string | null;
  } = {};
  if (body.preferredLocale !== undefined) patch.preferredLocale = body.preferredLocale;
  if (body.directoryOptIn !== undefined) patch.directoryOptIn = body.directoryOptIn;
  if (body.photoMediaId !== undefined) patch.photoMediaId = body.photoMediaId;
  if (Object.keys(patch).length > 0) {
    await repo.updatePersonRow(db, ctx, personId, patch);
  }
  await maybeRetirePreviousPhoto(
    ctx,
    existing.photoMediaId,
    body.photoMediaId,
  );
  if (body.phoneE164 !== undefined) {
    await repo.upsertPrimaryContact(db, ctx, personId, 'phone', body.phoneE164);
  }
  if (body.email !== undefined) {
    await repo.upsertPrimaryContact(db, ctx, personId, 'email', body.email);
  }

  await writeAudit(db, ctx, {
    action: 'people.person.self_updated',
    entityType: 'person',
    entityId: personId,
    metadata: {
      fields: Object.keys(body),
    },
  });

  const row = await repo.getPersonInChurch(db, ctx, personId);
  if (!row) throw notFound();
  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  return toPersonResponse(row, contacts, { includeRestricted: true });
}

export async function addPersonContact(
  ctx: Ctx,
  personId: string,
  body: CreatePersonContactBody,
) {
  assertCanManageContacts(ctx, personId);
  const db = getDb();
  const existing = await repo.getPersonInChurch(db, ctx, personId);
  if (!existing) throw notFound();

  const contactId = await repo.insertOrReviveContact(db, ctx, personId, {
    channel: body.channel,
    value: body.value,
    isPrimary: body.isPrimary ?? false,
  });

  await writeAudit(db, ctx, {
    action: 'people.contact.added',
    entityType: 'person',
    entityId: personId,
    metadata: { contactId, channel: body.channel, isPrimary: body.isPrimary ?? false },
  });

  const row = await repo.getPersonInChurch(db, ctx, personId);
  if (!row) throw notFound();
  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  return toPersonResponse(row, contacts, personDtoOptions(ctx, personId));
}

/**
 * Admin-assisted PIN reset for a person linked to a login account in this church.
 * Returns the new PIN once (never audited). Soft-fails notify delivery.
 */
export async function resetPersonPin(ctx: Ctx, personId: string) {
  assertCanUpdatePeople(ctx, personId);
  const db = getDb();
  const person = await repo.getPersonInChurch(db, ctx, personId);
  if (!person) throw notFound();

  const login = await repo.findLoginAccountForPersonInChurch(db, ctx, personId);
  if (!login) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'no_login',
        message: 'This person has no login account for this church.',
      },
    ]);
  }

  const pin = generateMemberPin();
  const updated = await updateCredentialPin(db, login.userAccountId, pin);
  if (!updated) {
    throw validationFailed([
      {
        field: 'personId',
        code: 'no_credentials',
        message: 'This person has no sign-in credentials to reset.',
      },
    ]);
  }

  await writeAudit(db, ctx, {
    action: 'people.pin.reset',
    entityType: 'person',
    entityId: personId,
    metadata: sanitizeAuditMetadata({
      userAccountId: login.userAccountId,
      phoneE164: login.phoneE164,
      email: login.email,
    }),
  });

  const church = await getChurchById(db, ctx.churchId);
  const notify = await notifyPinReset({
    churchName: church?.name ?? 'your church',
    phoneE164: login.phoneE164,
    email: login.email,
    pin,
    locale: login.preferredLocale,
  });

  return {
    personId,
    userAccountId: login.userAccountId,
    phoneE164: login.phoneE164,
    email: login.email,
    /** Shown once to the resetting admin — not stored in audit. */
    initialPin: pin,
    notify,
  };
}

/** Active ministry/group affiliations for the authenticated member. */
export async function listMyAffiliations(ctx: Ctx) {
  const db = getDb();
  const personId = await requireActorPersonId(ctx);
  const rows = await repo.listActiveMinistriesForPerson(db, ctx, personId);
  return {
    data: rows.map((r) => ({
      organisationalUnitId: r.organisationalUnitId,
      name: r.name,
      roleInUnit: r.roleInUnit,
      status: 'active' as const,
    })),
  };
}

export async function listDirectory(ctx: Ctx, query: ListDirectoryQuery) {
  assertCanReadDirectory(ctx);
  const db = getDb();
  const rows = await repo.listDirectoryOptIns(db, ctx, {
    q: query.q,
    limit: query.limit,
    cursor: query.cursor,
  });
  const hasMore = rows.length > query.limit;
  const page = hasMore ? rows.slice(0, query.limit) : rows;
  const data = await Promise.all(
    page.map(async (row) => {
      const ministries = await repo.listActiveMinistriesForPerson(db, ctx, row.id);
      return {
        personId: row.id,
        displayName: row.displayName,
        photoMediaId: row.photoMediaId,
        ministries: ministries.map((m) => ({
          organisationalUnitId: m.organisationalUnitId,
          name: m.name,
          roleInUnit: m.roleInUnit,
        })),
      };
    }),
  );
  return {
    data,
    meta: {
      limit: query.limit,
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
      hasMore,
    },
  };
}
