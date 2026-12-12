import { hasPlatformPermission, type PlatformCtx } from '@/platform/auth/ctx';
import { forbidden } from '@/platform/errors';
import { listApplicationsTwigga } from './registration-repository-twigga';
import type { PlatformSearchQuery } from './schemas';

export type SearchHit = {
  id: string;
  kind: 'church' | 'application' | 'account' | 'finding' | 'audit' | 'support_case';
  primary: string;
  secondary: string;
  status?: string;
  href: string;
};

/**
 * Cross-entity platform search. Aggregate / directory fields only —
 * no finance or Restricted pastoral data.
 */
export async function searchPlatform(
  ctx: PlatformCtx,
  query: PlatformSearchQuery,
) {
  const canReviewApplications =
    hasPlatformPermission(ctx, 'platform:applications_review') ||
    hasPlatformPermission(ctx, 'platform:applications_decide');
  if (!hasPlatformPermission(ctx, 'platform:read') && !canReviewApplications) {
    throw forbidden();
  }
  return searchPlatformTwigga(ctx, query.q.trim(), canReviewApplications);
}

async function searchPlatformTwigga(
  ctx: PlatformCtx,
  q: string,
  canReviewApplications: boolean,
) {
  const needle = q.toLowerCase();
  const perms = ctx.platformPermissions;
  const admin = perms.has('platform:admin');
  const results: SearchHit[] = [];
  const { listChurchIds, listPlatformDocs } = await import(
    '@/platform/twigga/platform-docs'
  );
  const { getChurchByIdTwigga } = await import(
    '@/modules/churches/repository-twigga'
  );
  const { twiggaQueryDocuments } = await import('@/platform/twigga/document');

  const includes = (value: unknown) =>
    String(value ?? '')
      .toLowerCase()
      .includes(needle);

  if (admin || perms.has('platform:churches_read')) {
    const ids = await listChurchIds();
    const churches: Array<{
      id: string;
      name: string;
      slug: string;
      lifecycleStatus: string;
      createdAt: Date;
    }> = [];
    for (const id of ids) {
      const church = await getChurchByIdTwigga(id);
      if (!church) continue;
      if (!includes(church.name) && !includes(church.slug)) continue;
      churches.push(church);
    }
    churches
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 10)
      .forEach((row) => {
        results.push({
          id: row.id,
          kind: 'church',
          primary: row.name,
          secondary: row.slug,
          status: row.lifecycleStatus,
          href: `/platform/churches/${row.id}`,
        });
      });
  }

  if (canReviewApplications) {
    const applications = await listApplicationsTwigga({ limit: 500 });
    const matches = applications.filter(
      (row) => includes(row.officialName) || includes(row.displayName) || includes(row.id),
    );
    for (const application of matches.slice(0, 10)) {
      const id = String(application.id);
      results.push({
        id,
        kind: 'application',
        primary: String(application.displayName || application.officialName || id),
        secondary: String(application.country ?? ''),
        status: String(application.status ?? ''),
        href: `/platform/churches/applications/${encodeURIComponent(id)}`,
      });
    }
  }

  if (
    admin ||
    perms.has('platform:accounts_read') ||
    perms.has('platform:operators_manage')
  ) {
    const rows = await twiggaQueryDocuments('identity/user_accounts', {
      limit: 200,
    });
    rows
      .filter((r) => !r.fields.deletedAt)
      .filter((r) => includes(r.fields.email) || includes(r.fields.phoneE164))
      .slice(0, 10)
      .forEach((row) => {
        const email = typeof row.fields.email === 'string' ? row.fields.email : null;
        const phone =
          typeof row.fields.phoneE164 === 'string' ? row.fields.phoneE164 : null;
        const id = String(row.fields.id ?? row.id);
        results.push({
          id,
          kind: 'account',
          primary: email || phone || id,
          secondary: [email, phone].filter(Boolean).join(' · '),
          status:
            typeof row.fields.status === 'string' ? row.fields.status : undefined,
          href: `/platform/accounts/${id}`,
        });
      });
  }

  if (admin || perms.has('platform:security_read')) {
    const rows = await listPlatformDocs('platform/security_findings', 200);
    rows
      .filter(
        (r) =>
          includes(r.fields.title) ||
          includes(r.fields.category) ||
          includes(r.fields.detectorKey),
      )
      .sort((a, b) =>
        String(b.fields.lastSeenAt ?? '').localeCompare(
          String(a.fields.lastSeenAt ?? ''),
        ),
      )
      .slice(0, 10)
      .forEach((row) => {
        results.push({
          id: String(row.fields.id ?? row.id),
          kind: 'finding',
          primary: String(row.fields.title ?? ''),
          secondary: `${String(row.fields.severity ?? '')} · ${String(row.fields.category ?? '')}`,
          status: String(row.fields.status ?? ''),
          href: `/platform/security`,
        });
      });
  }

  if (
    admin ||
    perms.has('platform:audit_read') ||
    perms.has('platform:security_read')
  ) {
    const auditCollection = 'platform/audit_events';
    const [recent, matchingRequests, matchingEntities] = await Promise.all([
      listPlatformDocs(auditCollection, 500),
      listPlatformDocs(auditCollection, 10, [{ fieldPath: 'requestId', op: '==', value: q }]),
      listPlatformDocs(auditCollection, 10, [{ fieldPath: 'entityId', op: '==', value: q }]),
    ]);
    const unique = new Map(
      [...matchingRequests, ...matchingEntities, ...recent].map((row) => [row.id, row]),
    );
    [...unique.values()]
      .filter(
        (r) =>
          includes(r.fields.action) ||
          includes(r.fields.requestId) ||
          includes(r.fields.entityId),
      )
      .sort((a, b) =>
        String(b.fields.createdAt ?? '').localeCompare(
          String(a.fields.createdAt ?? ''),
        ),
      )
      .slice(0, 10)
      .forEach((row) => {
        const action = String(row.fields.action ?? '');
        const id = String(row.fields.id ?? row.id);
        results.push({
          id,
          kind: 'audit',
          primary: action,
          secondary: `${String(row.fields.entityType ?? '')}${
            row.fields.requestId ? ` · ${String(row.fields.requestId)}` : ''
          }`,
          href: `/platform/audit/${encodeURIComponent(id)}`,
        });
      });
  }

  if (admin || perms.has('platform:support_cases')) {
    const rows = await listPlatformDocs('platform/support_cases', 200);
    rows
      .filter((r) => !r.fields.deletedAt)
      .filter((r) => includes(r.fields.title) || includes(r.fields.caseNumber))
      .sort((a, b) =>
        String(b.fields.createdAt ?? '').localeCompare(
          String(a.fields.createdAt ?? ''),
        ),
      )
      .slice(0, 10)
      .forEach((row) => {
        results.push({
          id: String(row.fields.id ?? row.id),
          kind: 'support_case',
          primary: `${String(row.fields.caseNumber ?? '')} · ${String(row.fields.title ?? '')}`,
          secondary: `${String(row.fields.severity ?? '')} · ${String(row.fields.status ?? '')}`,
          status: String(row.fields.status ?? ''),
          href: `/platform/support`,
        });
      });
  }

  return { query: q, results };
}
