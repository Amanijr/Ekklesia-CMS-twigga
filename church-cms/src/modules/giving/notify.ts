import { createHash } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';

import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { getNotifyAdapter } from '@/platform/notify';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { communicationPreferences } from '@/modules/messaging/db-schema';
import { personContacts } from '@/modules/people/db-schema';

async function smsOptedIn(ctx: Ctx, personId: string): Promise<boolean> {
  const db = getDb();
  const [pref] = await db
    .select({ smsOptIn: communicationPreferences.smsOptIn })
    .from(communicationPreferences)
    .where(
      and(
        eq(communicationPreferences.churchId, ctx.churchId),
        eq(communicationPreferences.personId, personId),
        isNull(communicationPreferences.deletedAt),
      ),
    )
    .limit(1);
  return pref?.smsOptIn !== false;
}

async function personPhone(personId: string): Promise<string | null> {
  const db = getDb();
  const [row] = await db
    .select({ value: personContacts.value })
    .from(personContacts)
    .where(
      and(
        eq(personContacts.personId, personId),
        eq(personContacts.channel, 'phone'),
        isNull(personContacts.deletedAt),
      ),
    )
    .orderBy(desc(personContacts.isPrimary))
    .limit(1);
  return row?.value ?? null;
}

/**
 * Best-effort private SMS when Finance publishes an attributed gift/tithe.
 * Never throws; never includes amount or person identifiers in the body.
 */
export async function notifyTithePublished(input: {
  ctx: Ctx;
  personId: string;
  offeringId: string;
}): Promise<'sent' | 'skipped' | 'failed'> {
  try {
    const phone = await personPhone(input.personId);
    if (!phone) return 'skipped';
    if (!(await smsOptedIn(input.ctx, input.personId))) return 'skipped';

    const copy = outboundMessages(input.ctx.locale);
    const template = copy.tithePublishedSms;
    if (!template) return 'skipped';
    const body = fillOutbound(template, {});
    const idempotencyKey = createHash('sha256')
      .update(`tithePublishedSms:${input.personId}:${input.offeringId}`)
      .digest('hex')
      .slice(0, 32);

    const adapter = getNotifyAdapter();
    const result = await adapter.send({
      channel: 'sms',
      to: phone,
      body,
      idempotencyKey,
    });
    return result.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}

/**
 * Best-effort SMS when Finance resolves or rejects a member financial query.
 * Never includes amounts or free-text resolution notes in the SMS body.
 */
export async function notifyFinancialQueryDecided(input: {
  ctx: Ctx;
  personId: string;
  queryId: string;
  outcome: 'resolved' | 'rejected';
}): Promise<'sent' | 'skipped' | 'failed'> {
  try {
    const phone = await personPhone(input.personId);
    if (!phone) return 'skipped';
    if (!(await smsOptedIn(input.ctx, input.personId))) return 'skipped';

    const copy = outboundMessages(input.ctx.locale);
    const template =
      input.outcome === 'resolved'
        ? copy.financialQueryResolvedSms
        : copy.financialQueryRejectedSms;
    if (!template) return 'skipped';
    const body = fillOutbound(template, {});
    const idempotencyKey = createHash('sha256')
      .update(
        `financialQuerySms:${input.outcome}:${input.personId}:${input.queryId}`,
      )
      .digest('hex')
      .slice(0, 32);

    const adapter = getNotifyAdapter();
    const result = await adapter.send({
      channel: 'sms',
      to: phone,
      body,
      idempotencyKey,
    });
    return result.ok ? 'sent' : 'failed';
  } catch {
    return 'failed';
  }
}
