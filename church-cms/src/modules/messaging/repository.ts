import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as announcementsTwigga from './announcements-twigga';
import * as templatesTwigga from './templates-twigga';
import * as jobsTwigga from './jobs-twigga';
import type {
  CreateAnnouncementBody,
  CreateMessageJobBody,
  UpdateAnnouncementBody,
  UpdatePreferencesBody,
  UpdateTemplateBody,
} from './schemas';

export async function listTemplates(db: Db, ctx: Ctx) {
  
    return templatesTwigga.listTemplatesTwigga(ctx);
}
export async function getTemplate(db: Db, ctx: Ctx, id: string) {
  
    return templatesTwigga.getTemplateTwigga(ctx, id);
}

export async function findTemplateByCodeChannelLocale(
  db: Db,
  ctx: Ctx,
  input: { code: string; channel: string; locale: string },
) {
  
    return templatesTwigga.findTemplateByCodeChannelLocaleTwigga(ctx, input);
}

/** All locale bodies for a template code + channel (for per-recipient dispatch). */
export async function listTemplateBodiesByCodeChannel(
  db: Db,
  ctx: Ctx,
  input: { code: string; channel: string },
): Promise<Array<{ locale: string; body: string }>> {
  
    return templatesTwigga.listTemplateBodiesByCodeChannelTwigga(ctx, input);
}

export async function insertTemplate(
  db: Db,
  ctx: Ctx,
  input: {
    name: string;
    code: string;
    channel: string;
    locale?: string;
    body: string;
  },
) {
  
    return templatesTwigga.insertTemplateTwigga(ctx, input);
}

export async function updateTemplate(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateTemplateBody,
) {
  
    await templatesTwigga.updateTemplateTwigga(ctx, id, body);
    return;
}

export async function listAnnouncements(db: Db, ctx: Ctx, publishedOnly: boolean) {
  
    return announcementsTwigga.listAnnouncementsTwigga(ctx, publishedOnly);
}

/** Published announcements targeted to all_members or the person's active units (DEC-032). */
export async function listAnnouncementsForMember(db: Db, ctx: Ctx, personId: string) {
  
    return announcementsTwigga.listAnnouncementsForMemberTwigga(db, ctx, personId);
}
export async function getAnnouncement(db: Db, ctx: Ctx, id: string) {
  
    const doc = await announcementsTwigga.getAnnouncementTwigga(ctx, id);
    return doc ? announcementsTwigga.announcementRowFromDoc(doc) : null;
}

/** Idempotent mark-read for a member; unique on (announcement, person). */
export async function upsertAnnouncementRead(
  db: Db,
  ctx: Ctx,
  announcementId: string,
  personId: string,
) {
  
    return announcementsTwigga.upsertAnnouncementReadTwigga(
      ctx,
      announcementId,
      personId,
    );
}

/** Count of published, audience-visible announcements the person has not read. */
export async function countUnreadAnnouncementsForMember(
  db: Db,
  ctx: Ctx,
  personId: string,
): Promise<number> {
  const visible = await listAnnouncementsForMember(db, ctx, personId);
  if (visible.length === 0) return 0;
  
    let unread = 0;
    for (const row of visible) {
      const doc = await announcementsTwigga.getAnnouncementTwigga(ctx, row.id);
      if (!doc) continue;
      if (!announcementsTwigga.readPersonIdsFromDoc(doc).has(personId)) {
        unread += 1;
      }
    }
    return unread;
}

/** Unread announcement summaries for the member notifications inbox. */
export async function listUnreadAnnouncementsForMember(
  db: Db,
  ctx: Ctx,
  personId: string,
  limit = 20,
) {
  const visible = await listAnnouncementsForMember(db, ctx, personId);
  if (visible.length === 0) return [];
  
    const unread = [];
    for (const row of visible) {
      const doc = await announcementsTwigga.getAnnouncementTwigga(ctx, row.id);
      if (!doc) continue;
      if (!announcementsTwigga.readPersonIdsFromDoc(doc).has(personId)) {
        unread.push(row);
      }
      if (unread.length >= limit) break;
    }
    return unread;
}

export async function listAudiencesForAnnouncement(
  db: Db,
  announcementId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return [];
    const doc = await announcementsTwigga.getAnnouncementTwigga(ctx, announcementId);
    return doc ? announcementsTwigga.audienceRowsFromDoc(doc) : [];
}
export async function listAudiencesForAnnouncements(
  db: Db,
  announcementIds: string[],
  ctx?: Ctx,
) {
  if (announcementIds.length === 0) return [];
  
    if (!ctx) return [];
    return announcementsTwigga.listAudiencesForAnnouncementsTwigga(
      ctx,
      announcementIds,
    );
}
export async function insertAnnouncement(db: Db, ctx: Ctx, body: CreateAnnouncementBody) {
  
    return announcementsTwigga.insertAnnouncementTwigga(ctx, body);
}

export async function updateAnnouncement(
  db: Db,
  ctx: Ctx,
  id: string,
  body: UpdateAnnouncementBody,
) {
  
    await announcementsTwigga.updateAnnouncementTwigga(ctx, id, body);
    return;
}
export async function setAnnouncementStatus(
  db: Db,
  ctx: Ctx,
  id: string,
  status: string,
  opts?: { publishedAt?: Date | null },
) {
  
    await announcementsTwigga.setAnnouncementStatusTwigga(ctx, id, status, opts);
    return;
}
export async function publishAnnouncement(db: Db, ctx: Ctx, id: string) {
  await setAnnouncementStatus(db, ctx, id, 'published', { publishedAt: new Date() });
}

export async function getPreferences(db: Db, ctx: Ctx, personId: string) {
  
    return jobsTwigga.getPreferencesTwigga(ctx, personId);
}
export async function upsertPreferences(
  db: Db,
  ctx: Ctx,
  personId: string,
  body: UpdatePreferencesBody,
) {
  
    return jobsTwigga.upsertPreferencesTwigga(ctx, personId, body);
}

export type BlastCandidate = {
  personId: string;
  /** Phone for SMS/WhatsApp; email when channel is email (service picks). */
  toAddress: string;
  emailAddress: string;
  smsOptIn: boolean | null;
  whatsappOptIn: boolean | null;
  emailOptIn: boolean | null;
};

/**
 * Active members (optionally participating in a unit) with phone + prefs.
 * Uses SQL so we can pick primary phone without N+1.
 */
export async function listBlastCandidates(
  db: Db,
  ctx: Ctx,
  audienceType: CreateMessageJobBody['audienceType'],
  organisationalUnitId: string | undefined,
  limit: number,
): Promise<BlastCandidate[]> {
  
    return jobsTwigga.listBlastCandidatesTwigga(
      ctx,
      audienceType,
      organisationalUnitId,
      limit,
    );
}

export async function insertMessageJob(
  db: Db,
  ctx: Ctx,
  input: {
    channel: string;
    title: string | null;
    body: string;
    audienceType: string;
    organisationalUnitId?: string;
    templateId?: string;
    announcementId?: string;
    scheduledFor?: Date;
  },
) {
  
    return jobsTwigga.insertMessageJobTwigga(ctx, input);
}

export async function insertDeliveries(
  db: Db,
  ctx: Ctx,
  jobId: string,
  channel: string,
  recipients: { personId: string; toAddress: string }[],
) {
  
    await jobsTwigga.insertDeliveriesTwigga(ctx, jobId, channel, recipients);
    return;
}

export async function getMessageJob(db: Db, ctx: Ctx, id: string) {
  
    return jobsTwigga.getMessageJobTwigga(ctx, id);
}

export async function countDeliveriesForJob(db: Db, jobId: string, ctx?: Ctx) {
  
    return jobsTwigga.countDeliveriesForJobTwigga(jobId, ctx);
}

export async function listDeliveriesForJob(db: Db, ctx: Ctx, jobId: string) {
  
    return jobsTwigga.listDeliveriesForJobTwigga(ctx, jobId);
}

export async function listMessageJobs(db: Db, ctx: Ctx, limit = 50) {
  
    return jobsTwigga.listMessageJobsTwigga(ctx, limit);
}

export async function listPendingDeliveries(db: Db, ctx: Ctx, jobId: string, limit = 500) {
  
    return jobsTwigga.listPendingDeliveriesTwigga(ctx, jobId, limit);
}

/** preferredLocale for blast recipients (missing ids omitted). */
export async function mapPeoplePreferredLocales(
  db: Db,
  personIds: string[],
  ctx?: Ctx,
): Promise<Map<string, string>> {
  
    if (!ctx) return new Map();
    return jobsTwigga.mapPeoplePreferredLocalesTwigga(ctx, personIds);
}

export async function markDeliverySent(
  db: Db,
  deliveryId: string,
  providerRef: string,
) {
  
    await jobsTwigga.markDeliverySentTwigga(deliveryId, providerRef);
    return;
}

export async function markDeliveryFailed(
  db: Db,
  deliveryId: string,
  error: string,
) {
  
    await jobsTwigga.markDeliveryFailedTwigga(deliveryId, error);
    return;
}

export async function markDeliveryStatusByProviderRef(
  db: Db,
  providerRef: string,
  status: 'delivered' | 'failed' | 'sent',
  error?: string,
) {
  
    return jobsTwigga.markDeliveryStatusByProviderRefTwigga(
      providerRef,
      status,
      error,
    );
}

/** Look up by exact providerRef or by Briq job/message id forms. */
export async function findDeliveryByBriqRefs(
  db: Db,
  refs: { jobId?: string; messageId?: string },
) {
  
    return jobsTwigga.findDeliveryByBriqRefsTwigga(refs);
}

export async function updateDeliveryProviderRef(
  db: Db,
  deliveryId: string,
  providerRef: string,
) {
  
    await jobsTwigga.updateDeliveryProviderRefTwigga(deliveryId, providerRef);
    return;
}

export async function setJobStatus(
  db: Db,
  ctx: Ctx,
  jobId: string,
  status: 'queued' | 'sending' | 'completed' | 'failed' | 'cancelled',
  opts?: { started?: boolean; completed?: boolean },
) {
  
    await jobsTwigga.setJobStatusTwigga(ctx, jobId, status, opts);
    return;
}

export async function countDeliveryStatuses(db: Db, jobId: string, ctx?: Ctx) {
  
    return jobsTwigga.countDeliveryStatusesTwigga(jobId, ctx);
}
