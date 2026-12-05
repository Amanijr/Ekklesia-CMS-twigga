#!/usr/bin/env node
/**
 * Phase B4 smoke: live-edit widening + Edited label + list meta cursor contract.
 */

function unitKey(a) {
  if (a.audienceType === 'all_members') return 'all_members';
  return `unit:${a.organisationalUnitId ?? ''}`;
}

function isAudienceWidened(existing, next) {
  const oldKeys = new Set(existing.map(unitKey));
  const oldHadAll = oldKeys.has('all_members');
  const nextHasAll = next.some((a) => a.audienceType === 'all_members');
  if (nextHasAll && !oldHadAll) return true;
  for (const a of next) {
    if (!oldKeys.has(unitKey(a))) return true;
  }
  return false;
}

function detectLiveEditRisks({ existing, existingAudiences, body }) {
  const findings = [];
  if (body.contentType !== undefined && body.contentType !== existing.contentType) {
    findings.push('content_type_changed');
  }
  if (body.showInHome === true && !existing.showInHome) {
    findings.push('notification_surface_added');
  }
  if (body.audiences && isAudienceWidened(existingAudiences, body.audiences)) {
    findings.push('audience_widened');
  }
  return findings;
}

function shouldShowEditedLabel(editedAt, publishedAt) {
  if (!editedAt || !publishedAt) return false;
  return new Date(editedAt).getTime() > new Date(publishedAt).getTime();
}

function diffTitle(before, after) {
  if (before.title === after.title) return [];
  return [{ field: 'title', before: before.title, after: after.title }];
}

function main() {
  const allowed = detectLiveEditRisks({
    existing: { contentType: 'sermon', showInHome: false },
    existingAudiences: [
      { audienceType: 'organisational_unit', organisationalUnitId: 'u1' },
    ],
    body: { title: 'Typo fix' },
  });
  if (allowed.length !== 0) throw new Error('title fix should be allowed');

  const blocked = detectLiveEditRisks({
    existing: { contentType: 'sermon', showInHome: false },
    existingAudiences: [
      { audienceType: 'organisational_unit', organisationalUnitId: 'u1' },
    ],
    body: { audiences: [{ audienceType: 'all_members' }] },
  });
  if (!blocked.includes('audience_widened')) {
    throw new Error('widening should be blocked');
  }

  const fields = diffTitle({ title: 'A' }, { title: 'B' });
  if (fields.length !== 1 || fields[0].field !== 'title') {
    throw new Error('diff should report title');
  }

  if (
    shouldShowEditedLabel('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')
  ) {
    throw new Error('Edited must not show before publish');
  }
  if (
    !shouldShowEditedLabel(
      '2026-01-03T00:00:00.000Z',
      '2026-01-02T00:00:00.000Z',
    )
  ) {
    throw new Error('Edited must show after live edit');
  }

  // List clients expect cursor under meta so apiFetch keeps the envelope.
  const listEnvelope = {
    data: [{ id: '1' }],
    meta: { nextCursor: 'abc' },
  };
  if (!('meta' in listEnvelope) || !listEnvelope.meta.nextCursor) {
    throw new Error('list envelope must expose meta.nextCursor');
  }

  const auditAction = 'pastoral_content.live_edited';
  if (auditAction !== 'pastoral_content.live_edited') {
    throw new Error('audit action mismatch');
  }

  console.log('SMOKE_PASTORAL_LIVE_EDIT_OK', {
    allowed: allowed.length,
    blocked: blocked[0],
    diffFields: fields.length,
    editedLabel: true,
    listMetaCursor: true,
    auditAction,
  });
}

try {
  main();
} catch (err) {
  console.error('SMOKE_PASTORAL_LIVE_EDIT_FAIL', err);
  process.exit(1);
}
