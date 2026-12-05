import { createHash, randomUUID } from 'node:crypto';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { getNotifyAdapter } from '@/platform/notify';
import { fillOutbound, outboundMessages } from '@/i18n/outbound-messages';
import { communicationPreferences } from '@/modules/messaging/db-schema';
import { and, eq, isNull } from 'drizzle-orm';
import * as repo from './repository';

async function smsOptedIn(
  ctx: Ctx,
  personId: string,
): Promise<boolean> {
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

/** Best-effort SMS; never throws to callers. No sensitive body content. */
export async function notifyServiceSms(input: {
  ctx: Ctx;
  personId: string;
  templateKey:
    | 'serviceRequestCreatedSms'
    | 'serviceSlotsOfferedSms'
    | 'serviceScheduledSms'
    | 'serviceDecisionSms'
    | 'serviceAidAwaitingFinanceSms';
  vars: Record<string, string>;
}): Promise<'sent' | 'skipped' | 'failed'> {
  try {
    const db = getDb();
    const phone = await repo.getPersonContactPhone(db, input.personId);
    if (!phone) return 'skipped';
    if (!(await smsOptedIn(input.ctx, input.personId))) return 'skipped';

    const copy = outboundMessages(input.ctx.locale);
    const template = copy[input.templateKey];
    if (!template) return 'skipped';
    const body = fillOutbound(template, input.vars);
    const idempotencyKey = createHash('sha256')
      .update(
        `${input.templateKey}:${input.personId}:${input.vars.requestId ?? randomUUID()}`,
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
