import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import type { Ctx } from '@/platform/auth';
import {
  provisionCredentialAccount,
  updateCredentialPin,
} from '@/platform/auth';
import { writeAudit } from '@/platform/audit';
import { sanitizeAuditMetadata } from '@/platform/audit/sanitize';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import {
  conflict,
  notFound,
  unauthorized,
  validationFailed,
} from '@/platform/errors';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { getNotifyAdapter } from '@/platform/notify';
import { getChurchById } from '@/modules/churches/repository';
import { assertCanUpdatePeople } from './policies';
import * as repo from './repository';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export const acceptMemberInviteBodySchema = z
  .object({
    token: z.string().min(20).max(200),
    pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4–8 digits'),
  })
  .strict();

export type AcceptMemberInviteBody = z.infer<typeof acceptMemberInviteBodySchema>;

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function newOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

function appOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.APP_ORIGIN?.trim() ||
    'http://localhost:3000'
  );
}

async function sendPlainEmail(input: {
  to: string;
  subject: string;
  text: string;
}): Promise<'sent' | 'skipped' | 'failed'> {
  const { sendTransactionalEmail } = await import('@/platform/notify/mail');
  const result = await sendTransactionalEmail(input);
  if (result.ok) return 'sent';
  if (
    result.error === 'smtp_not_configured' ||
    result.error === 'sendly_not_configured'
  ) {
    return 'skipped';
  }
  return 'failed';
}

/**
 * Admin invites an existing person to activate Member Side credentials.
 * Reuses the person + membership; does not create a duplicate membership.
 */
export async function invitePersonToPortal(ctx: Ctx, personId: string) {
  assertCanUpdatePeople(ctx, personId);
  const db = getDb();
  const person = await repo.getPersonInChurch(db, ctx, personId);
  if (!person) throw notFound();

  const contacts = await repo.listContactsForPerson(db, personId, ctx);
  const phone =
    contacts.find((c) => c.channel === 'phone' && c.isPrimary)?.value ??
    contacts.find((c) => c.channel === 'phone')?.value ??
    null;
  const email =
    contacts.find((c) => c.channel === 'email' && c.isPrimary)?.value ??
    contacts.find((c) => c.channel === 'email')?.value ??
    null;

  if (!phone && !email) {
    throw validationFailed([
      {
        field: 'contacts',
        code: 'required',
        message: 'Add a phone or email before inviting this person.',
      },
    ]);
  }

  const existingLogin = await repo.findLoginAccountForPersonInChurch(
    db,
    ctx,
    personId,
  );
  if (existingLogin) {
    // Already has credentials — admin should use PIN reset instead.
    throw conflict(
      'This person already has a login account. Use Reset PIN instead.',
    );
  }

  const token = newOpaqueToken();
  const inviteId = newId();
  const invitesTwigga = await import('./member-invites-twigga');
    await invitesTwigga.softDeleteOpenMemberInvitesTwigga(ctx, personId);
    await invitesTwigga.insertMemberInviteTwigga(ctx, {
      id: inviteId,
      personId,
      email,
      phoneE164: phone,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    });

  await writeAudit(db, ctx, {
    action: 'people.member_invite.created',
    entityType: 'person',
    entityId: personId,
    metadata: sanitizeAuditMetadata({
      inviteId,
      phoneE164: phone,
      email,
    }),
  });

  const church = await getChurchById(db, ctx.churchId);
  const activateUrl = `${appOrigin()}/activate?token=${encodeURIComponent(token)}`;
  const copy = outboundMessages(person.preferredLocale);
  const vars = {
    church: church?.name ?? 'your church',
    name: person.displayName,
    activateUrl,
  };

  let sms: 'sent' | 'skipped' | 'failed' = 'skipped';
  let emailStatus: 'sent' | 'skipped' | 'failed' = 'skipped';

  if (phone) {
    try {
      const adapter = getNotifyAdapter();
      const result = await adapter.send({
        channel: 'sms',
        to: phone,
        body: fillOutbound(copy.memberInviteSms, vars),
        idempotencyKey: `member-invite-sms:${inviteId}`,
      });
      sms = result.ok ? 'sent' : adapter.name === 'stub' ? 'skipped' : 'failed';
    } catch {
      sms = 'failed';
    }
  }
  if (email) {
    emailStatus = await sendPlainEmail({
      to: email,
      subject: fillOutbound(copy.memberInviteEmailSubject, vars),
      text: fillOutbound(copy.memberInviteEmailText, vars),
    });
  }

  return {
    inviteId,
    personId,
    phoneE164: phone,
    email,
    /** Dev/support only — never audit. Shown once when notify soft-fails. */
    activateUrl:
      process.env.NODE_ENV !== 'production' ? activateUrl : undefined,
    notify: { sms, email: emailStatus },
  };
}

/** Public preview for activation page (no secrets). */
export async function peekMemberInvite(token: string) {
  const db = getDb();
  const tokenHash = hashToken(token);

  const { findOpenMemberInviteByTokenHashTwigga } = await import(
    './member-invites-twigga'
  );
  const invite = await findOpenMemberInviteByTokenHashTwigga(tokenHash);
  if (!invite) {
    throw unauthorized('This invitation is invalid or has expired.');
  }
  const person = await repo.getPersonInChurch(
    db,
    {
      actor: { userAccountId: invite.invitedByUserId ?? invite.personId },
      churchId: invite.churchId,
      requestId: 'invite-peek',
      locale: 'en',
      permissions: new Set(),
    },
    invite.personId,
  );
  if (!person) {
    throw unauthorized('This invitation is invalid or has expired.');
  }
  const church = await getChurchById(db, invite.churchId);
  return {
    displayName: person.displayName,
    churchName: church?.name ?? null,
    expiresAt: new Date(invite.expiresAt).toISOString(),
  };
}

/**
 * Accept invite: create/link user account + credentials to existing person.
 * No session is created — member signs in next.
 */
export async function acceptMemberInvite(body: AcceptMemberInviteBody) {
  
    return acceptMemberInviteTwigga(body);
}

async function acceptMemberInviteTwigga(body: AcceptMemberInviteBody) {
  const db = getDb();
  const tokenHash = hashToken(body.token);
  const {
    findOpenMemberInviteByTokenHashTwigga,
    markMemberInviteAcceptedTwigga,
  } = await import('./member-invites-twigga');
  const invite = await findOpenMemberInviteByTokenHashTwigga(tokenHash);
  if (!invite) {
    throw unauthorized('This invitation is invalid or has expired.');
  }

  const inviteCtx = {
    actor: {
      userAccountId: invite.invitedByUserId ?? invite.personId,
      personId: invite.personId,
    },
    churchId: invite.churchId,
    requestId: 'invite-accept',
    locale: 'en' as const,
    permissions: new Set<string>(),
  };

  const person = await repo.getPersonInChurch(db, inviteCtx, invite.personId);
  if (!person) {
    throw unauthorized('This invitation is invalid or has expired.');
  }

  const { getMembershipForPerson } = await import(
    '@/modules/membership/repository'
  );
  const membership = await getMembershipForPerson(
    db,
    inviteCtx,
    invite.personId,
  );
  if (!membership) {
    throw validationFailed([
      {
        field: 'membership',
        code: 'missing',
        message: 'No church membership found for this invitation.',
      },
    ]);
  }
  if (membership.status === 'inactive') {
    throw unauthorized('This membership is inactive. Contact your church office.');
  }

  const contacts = await repo.listContactsForPerson(
    db,
    invite.personId,
    inviteCtx,
  );
  const phone =
    invite.phoneE164 ??
    contacts.find((c) => c.channel === 'phone')?.value ??
    null;
  const email =
    invite.email && !invite.email.endsWith('@phone.users.local')
      ? invite.email
      : (contacts.find((c) => c.channel === 'email')?.value ?? null);

  if (!phone && !email) {
    throw validationFailed([
      {
        field: 'contacts',
        code: 'required',
        message: 'Invitation is missing contact details.',
      },
    ]);
  }

  const {
    upsertIdentityAccountTwigga,
    upsertOrganisationUserTwigga,
  } = await import('./organisation-users-twigga');

  let userAccountId = invite.userAccountId;
  if (!userAccountId) {
    userAccountId = newId();
    await upsertIdentityAccountTwigga({
      userAccountId,
      email,
      phoneE164: phone,
      status: 'active',
      actorUserId: invite.invitedByUserId,
      create: true,
    });
  } else {
    await upsertIdentityAccountTwigga({
      userAccountId,
      email,
      phoneE164: phone,
      status: 'active',
      actorUserId: invite.invitedByUserId,
    });
  }

  await upsertOrganisationUserTwigga({
    churchId: invite.churchId,
    userAccountId,
    personId: invite.personId,
    status: 'active',
    email,
    phoneE164: phone,
    actorUserId: invite.invitedByUserId ?? userAccountId,
  });

  const { getRoleByCode, listRoleAssignments, insertRoleAssignment } =
    await import('@/modules/access-control/repository');
  const memberRole = await getRoleByCode(db, inviteCtx, 'member');
  if (memberRole) {
    const existing = await listRoleAssignments(db, inviteCtx, {
      userAccountId,
      roleId: memberRole.id,
      limit: 20,
    });
    if (existing.length === 0) {
      await insertRoleAssignment(db, inviteCtx, {
        userAccountId,
        roleId: memberRole.id,
        scopeType: 'church',
      });
    }
  }

  const authEmail = email ?? `${userAccountId}@phone.users.local`;
  const provisioned = await updateCredentialPin(db, userAccountId, body.pin);
  if (!provisioned) {
    await provisionCredentialAccount(db, {
      userAccountId,
      displayName: person.displayName,
      email: authEmail,
      phoneE164: phone,
      pin: body.pin,
      twoFactorEnabled: false,
    });
  }

  await markMemberInviteAcceptedTwigga(invite, userAccountId);
  const church = await getChurchById(db, invite.churchId);
  return {
    personId: invite.personId,
    userAccountId,
    churchName: church?.name ?? null,
  };
}
