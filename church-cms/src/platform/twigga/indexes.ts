import { churchCollection } from '@/platform/db/tenant-docs';
import { getTwiggaConfig } from './config';
import { getTwiggaAccessToken } from './token';

/** Composite indexes for fields we filter and sort on (Twigga :runQuery). */
export const CHURCH_QUERY_INDEXES: Array<{
  collection: string;
  fields: string[];
}> = [
  { collection: 'pastoral_contents', fields: ['status', 'publishedAt'] },
  { collection: 'pastoral_contents', fields: ['status', 'updatedAt'] },
  { collection: 'member_posts', fields: ['status', 'publishedAt'] },
  { collection: 'member_posts', fields: ['personId', 'createdAt'] },
  { collection: 'member_feed', fields: ['publishedAt'] },
  { collection: 'media_assets', fields: ['contentSha256'] },
  { collection: 'participations', fields: ['personId', 'status'] },
  { collection: 'announcements', fields: ['status', 'publishedAt'] },
  { collection: 'events', fields: ['status', 'startsAt'] },
  { collection: 'event_types', fields: ['code'] },
  { collection: 'organisation_users', fields: ['userAccountId'] },
  { collection: 'organisation_users', fields: ['personId'] },
  { collection: 'people', fields: ['deletedAt', 'createdAt'] },
  { collection: 'memberships', fields: ['status', 'effectiveFrom'] },
  { collection: 'memberships', fields: ['personId'] },
  { collection: 'membership_applications', fields: ['status'] },
  { collection: 'organisational_units', fields: ['status'] },
  { collection: 'approval_requests', fields: ['status', 'createdAt'] },
  { collection: 'approval_requests', fields: ['subjectType', 'subjectId'] },
  { collection: 'delegations', fields: ['status'] },
  { collection: 'appointment_requests', fields: ['status'] },
  { collection: 'offerings', fields: ['status', 'serviceDate'] },
  { collection: 'journals', fields: ['status', 'postedAt'] },
  { collection: 'expenses', fields: ['status'] },
  { collection: 'pledges', fields: ['status'] },
  { collection: 'attendance_sessions', fields: ['eventId'] },
  { collection: 'attendance_sessions', fields: ['status'] },
];

const registered = new Set<string>();

export async function twiggaRegisterIndex(
  collectionPath: string,
  fields: string[],
): Promise<void> {
  const cfg = getTwiggaConfig();
  const token = await getTwiggaAccessToken();
  const res = await fetch(
    `${cfg.endpoints.database}/databases/${cfg.databaseId}/indexes`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ collectionPath, fields }),
    },
  );
  if (res.ok || res.status === 409) return;
  // Index APIs may already exist or be unsupported in a given project.
  if (res.status === 400 || res.status === 404) return;
}

export async function ensureChurchQueryIndexes(churchId: string): Promise<void> {
  if (!churchId || registered.has(churchId)) return;
  registered.add(churchId);
  await Promise.all(
    CHURCH_QUERY_INDEXES.map((spec) =>
      twiggaRegisterIndex(
        churchCollection(churchId, spec.collection),
        spec.fields,
      ).catch(() => undefined),
    ),
  );
}
