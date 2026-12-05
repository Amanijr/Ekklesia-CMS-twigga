import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, isNull } from 'drizzle-orm';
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
import {
  roles,
  userRoleAssignments,
} from '@/modules/access-control/db-schema';
import { memberships } from '@/modules/membership/db-schema';
import {
  memberInvites,
  organisationUsers,
  people,
  personContacts,
  userAccounts,
} from './db-schema';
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
  const host = process.env.AUTH_SMTP_HOST?.trim();
  const user = process.env.AUTH_SMTP_USER?.trim();
  const pass = process.env.AUTH_SMTP_PASS?.trim();
  const from =
    process.env.AUTH_EMAIL_FROM?.trim() || user || 'noreply@localhost';
  if (!host || !user || !pass) return 'skipped';
  try {
    const nodemailer = await import('nodemailer');
    const port = Number(process.env.AUTH_SMTP_PORT || '587');
    const secure =
      process.env.AUTH_SMTP_SECURE === '1' ||
      process.env.AUTH_SMTP_SECURE === 'true' ||
      port === 465;
    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from,
      to: input.to,
      subject: input.subject,
      text: input.text,
    });
    return 'sent';
  } catch {
    return 'failed';
  }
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

  const contacts = await repo.listContactsForPerson(db, personId);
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

  // Soft-delete prior unused invites for this person@church.
  await db
    .update(memberInvites)
    .set({
      deletedAt: new Date(),
      updatedAt: new Date(),
      updatedBy: ctx.actor.userAccountId,
    })
    .where(
      and(
        eq(memberInvites.churchId, ctx.churchId),
        eq(memberInvites.personId, personId),
        isNull(memberInvites.acceptedAt),
        isNull(memberInvites.deletedAt),
      ),
    );

  const token = newOpaqueToken();
  const inviteId = newId();
  await db.insert(memberInvites).values({
    id: inviteId,
    churchId: ctx.churchId,
    personId,
    email,
    phoneE164: phone,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + INVITE_TTL_MS),
    invitedByUserId: ctx.actor.userAccountId,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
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
  const now = new Date();
  const [row] = await db
    .select({
      id: memberInvites.id,
      churchId: memberInvites.churchId,
      personId: memberInvites.personId,
      acceptedAt: memberInvites.acceptedAt,
      expiresAt: memberInvites.expiresAt,
      displayName: people.displayName,
    })
    .from(memberInvites)
    .innerJoin(people, eq(people.id, memberInvites.personId))
    .where(
      and(
        eq(memberInvites.tokenHash, tokenHash),
        isNull(memberInvites.deletedAt),
        gt(memberInvites.expiresAt, now),
        isNull(memberInvites.acceptedAt),
      ),
    )
    .limit(1);

  if (!row) {
    throw unauthorized('This invitation is invalid or has expired.');
  }

  const church = await getChurchById(db, row.churchId);
  return {
    displayName: row.displayName,
    churchName: church?.name ?? null,
    expiresAt: row.expiresAt.toISOString(),
  };
}

/**
 * Accept invite: create/link user account + credentials to existing person.
 * No session is created — member signs in next.
 */
export async function acceptMemberInvite(body: AcceptMemberInviteBody) {
  const db = getDb();
  const tokenHash = hashToken(body.token);
  const now = new Date();

  const [invite] = await db
    .select()
    .from(memberInvites)
    .where(
      and(
        eq(memberInvites.tokenHash, tokenHash),
        isNull(memberInvites.deletedAt),
        gt(memberInvites.expiresAt, now),
        isNull(memberInvites.acceptedAt),
      ),
    )
    .limit(1);

  if (!invite) {
    throw unauthorized('This invitation is invalid or has expired.');
  }

  const [person] = await db
    .select({
      id: people.id,
      displayName: people.displayName,
      preferredLocale: people.preferredLocale,
    })
    .from(people)
    .where(and(eq(people.id, invite.personId), isNull(people.deletedAt)))
    .limit(1);
  if (!person) {
    throw unauthorized('This invitation is invalid or has expired.');
  }

  // Ensure membership exists for this church (visitor is fine).
  const [membership] = await db
    .select({ id: memberships.id, status: memberships.status })
    .from(memberships)
    .where(
      and(
        eq(memberships.churchId, invite.churchId),
        eq(memberships.personId, invite.personId),
        isNull(memberships.deletedAt),
      ),
    )
    .limit(1);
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

  const phone =
    invite.phoneE164 ??
    (
      await db
        .select({ value: personContacts.value })
        .from(personContacts)
        .where(
          and(
            eq(personContacts.personId, person.id),
            eq(personContacts.channel, 'phone'),
            isNull(personContacts.deletedAt),
          ),
        )
        .limit(1)
    )[0]?.value ??
    null;
  const email =
    invite.email && !invite.email.endsWith('@phone.users.local')
      ? invite.email
      : (
          await db
            .select({ value: personContacts.value })
            .from(personContacts)
            .where(
              and(
                eq(personContacts.personId, person.id),
                eq(personContacts.channel, 'email'),
                isNull(personContacts.deletedAt),
              ),
            )
            .limit(1)
        )[0]?.value ?? null;

  if (!phone && !email) {
    throw validationFailed([
      {
        field: 'contacts',
        code: 'required',
        message: 'Invitation is missing contact details.',
      },
    ]);
  }

  let userAccountId = invite.userAccountId;
  if (!userAccountId) {
    userAccountId = newId();
    await db.insert(userAccounts).values({
      id: userAccountId,
      email: email,
      phoneE164: phone,
      status: 'active',
      createdBy: invite.invitedByUserId,
      updatedBy: invite.invitedByUserId,
    });
  } else {
    await db
      .update(userAccounts)
      .set({
        status: 'active',
        email: email ?? undefined,
        phoneE164: phone ?? undefined,
        updatedAt: now,
        updatedBy: invite.invitedByUserId,
      })
      .where(eq(userAccounts.id, userAccountId));
  }

  const [orgUser] = await db
    .select({ id: organisationUsers.id })
    .from(organisationUsers)
    .where(
      and(
        eq(organisationUsers.churchId, invite.churchId),
        eq(organisationUsers.userAccountId, userAccountId),
        isNull(organisationUsers.deletedAt),
      ),
    )
    .limit(1);

  if (!orgUser) {
    await db.insert(organisationUsers).values({
      id: newId(),
      churchId: invite.churchId,
      userAccountId,
      personId: person.id,
      status: 'active',
      createdBy: invite.invitedByUserId,
      updatedBy: invite.invitedByUserId,
    });
  } else {
    await db
      .update(organisationUsers)
      .set({
        personId: person.id,
        status: 'active',
        updatedAt: now,
        updatedBy: invite.invitedByUserId,
      })
      .where(eq(organisationUsers.id, orgUser.id));
  }

  const [memberRole] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(
      and(
        eq(roles.churchId, invite.churchId),
        eq(roles.code, 'member'),
        isNull(roles.deletedAt),
      ),
    )
    .limit(1);

  if (memberRole) {
    const [existingAssignment] = await db
      .select({ id: userRoleAssignments.id })
      .from(userRoleAssignments)
      .where(
        and(
          eq(userRoleAssignments.churchId, invite.churchId),
          eq(userRoleAssignments.userAccountId, userAccountId),
          eq(userRoleAssignments.roleId, memberRole.id),
          isNull(userRoleAssignments.deletedAt),
        ),
      )
      .limit(1);
    if (!existingAssignment) {
      await db.insert(userRoleAssignments).values({
        id: newId(),
        churchId: invite.churchId,
        userAccountId,
        roleId: memberRole.id,
        scopeType: 'church',
        createdBy: invite.invitedByUserId,
        updatedBy: invite.invitedByUserId,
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

  await db
    .update(memberInvites)
    .set({
      acceptedAt: now,
      userAccountId,
      updatedAt: now,
      updatedBy: userAccountId,
    })
    .where(eq(memberInvites.id, invite.id));

  const church = await getChurchById(db, invite.churchId);

  return {
    personId: person.id,
    userAccountId,
    churchName: church?.name ?? null,
    /** Never return the PIN. */
  };
}
