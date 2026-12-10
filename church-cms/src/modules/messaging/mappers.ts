import type { MessageDeliveryResponse, MessageJobResponse } from './schemas';

type Template = {
  id: string;
  name: string;
  code: string;
  channel: string;
  locale: string;
  body: string;
};
type Announcement = {
  id: string;
  title: string;
  body: string;
  status: string;
  publishedAt: Date | null;
};
type AnnouncementAudience = {
  id: string;
  audienceType: string;
  organisationalUnitId: string | null;
};
type Prefs = {
  id: string;
  personId: string;
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  emailOptIn: boolean;
  pastoralOptIn: boolean;
};
type Job = {
  id: string;
  channel: string;
  title: string | null;
  body: string | null;
  audienceType: string | null;
  organisationalUnitId: string | null;
  templateId: string | null;
  announcementId: string | null;
  status: string;
  scheduledFor: Date | null;
  createdBy: string | null;
  createdAt: Date;
};
type Delivery = {
  id: string;
  personId: string | null;
  channel: string;
  toAddress: string;
  status: string;
  sentAt: Date | null;
};

export function toTemplateResponse(row: Template) {
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    channel: row.channel,
    locale: row.locale,
    body: row.body,
  };
}
export function toAnnouncementResponse(
  row: Announcement,
  audiences: AnnouncementAudience[] = [],
) {
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    status: row.status,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    audiences: audiences.map((a) => ({
      id: a.id,
      audienceType: a.audienceType,
      organisationalUnitId: a.organisationalUnitId,
    })),
  };
}
export function toPreferencesResponse(row: Prefs) {
  return {
    id: row.id,
    personId: row.personId,
    smsOptIn: row.smsOptIn,
    whatsappOptIn: row.whatsappOptIn,
    emailOptIn: row.emailOptIn,
    pastoralOptIn: row.pastoralOptIn,
  };
}

export function toMessageJobResponse(
  row: Job,
  counts: {
    recipientCount: number;
    skippedNoContact: number;
    skippedOptOut: number;
  },
): MessageJobResponse {
  return {
    id: row.id,
    channel: row.channel,
    title: row.title,
    body: row.body,
    audienceType: row.audienceType,
    organisationalUnitId: row.organisationalUnitId,
    templateId: row.templateId,
    announcementId: row.announcementId,
    status: row.status,
    scheduledFor: row.scheduledFor ? row.scheduledFor.toISOString() : null,
    recipientCount: counts.recipientCount,
    skippedNoContact: counts.skippedNoContact,
    skippedOptOut: counts.skippedOptOut,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toDeliveryResponse(row: Delivery): MessageDeliveryResponse {
  return {
    id: row.id,
    personId: row.personId,
    channel: row.channel,
    toAddress: row.toAddress,
    status: row.status,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
  };
}
