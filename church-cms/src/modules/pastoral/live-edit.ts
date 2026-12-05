/**
 * Pure helpers for Phase B4 live edit: detect risky changes that require
 * re-approval, and compute version field diffs.
 */

/** Member "Edited" only after a live edit that lands after publish time. */
export function shouldShowEditedLabel(
  editedAt: string | null | undefined,
  publishedAt: string | null | undefined,
): boolean {
  if (!editedAt || !publishedAt) return false;
  const editedMs = new Date(editedAt).getTime();
  const publishedMs = new Date(publishedAt).getTime();
  if (Number.isNaN(editedMs) || Number.isNaN(publishedMs)) return false;
  return editedMs > publishedMs;
}

export type AudienceLike = {
  audienceType: string;
  organisationalUnitId?: string | null;
};

export type LiveEditRisk =
  | 'audience_widened'
  | 'content_type_changed'
  | 'author_changed'
  | 'notification_surface_added';

export type LiveEditRiskFinding = {
  field: string;
  code: LiveEditRisk;
  message: string;
};

function unitKey(a: AudienceLike): string {
  if (a.audienceType === 'all_members') return 'all_members';
  return `unit:${a.organisationalUnitId ?? ''}`;
}

export function isAudienceWidened(
  existing: AudienceLike[],
  next: AudienceLike[],
): boolean {
  const oldKeys = new Set(existing.map(unitKey));
  const oldHadAll = oldKeys.has('all_members');
  const nextHasAll = next.some((a) => a.audienceType === 'all_members');
  if (nextHasAll && !oldHadAll) return true;
  for (const a of next) {
    const key = unitKey(a);
    if (!oldKeys.has(key)) return true;
  }
  return false;
}

export function detectLiveEditRisks(input: {
  existing: {
    contentType: string;
    authoringUnitId: string | null;
    organisationalUnitId: string | null;
    showInHome: boolean;
  };
  existingAudiences: AudienceLike[];
  body: {
    contentType?: string;
    authoringUnitId?: string | null;
    organisationalUnitId?: string | null;
    showInHome?: boolean;
    audiences?: AudienceLike[];
  };
}): LiveEditRiskFinding[] {
  const findings: LiveEditRiskFinding[] = [];
  const { existing, existingAudiences, body } = input;

  if (body.contentType !== undefined && body.contentType !== existing.contentType) {
    findings.push({
      field: 'contentType',
      code: 'content_type_changed',
      message: 'Changing content type on a live post requires approval.',
    });
  }

  if (body.authoringUnitId !== undefined) {
    const next = body.authoringUnitId;
    const prev = existing.authoringUnitId ?? existing.organisationalUnitId;
    if ((next ?? null) !== (prev ?? null)) {
      findings.push({
        field: 'authoringUnitId',
        code: 'author_changed',
        message: 'Changing the authoring ministry requires approval.',
      });
    }
  } else if (body.organisationalUnitId !== undefined) {
    const next = body.organisationalUnitId;
    const prev = existing.authoringUnitId ?? existing.organisationalUnitId;
    if ((next ?? null) !== (prev ?? null)) {
      findings.push({
        field: 'organisationalUnitId',
        code: 'author_changed',
        message: 'Changing the authoring ministry requires approval.',
      });
    }
  }

  if (body.showInHome === true && !existing.showInHome) {
    findings.push({
      field: 'showInHome',
      code: 'notification_surface_added',
      message: 'Adding the Home / notification surface requires approval.',
    });
  }

  if (body.audiences && isAudienceWidened(existingAudiences, body.audiences)) {
    findings.push({
      field: 'audiences',
      code: 'audience_widened',
      message: 'Widening the audience requires approval.',
    });
  }

  return findings;
}

const DIFF_FIELDS = [
  'contentType',
  'title',
  'summary',
  'body',
  'verseText',
  'bibleTranslation',
  'speakerName',
  'sermonDate',
  'authorLabel',
  'authoringUnitId',
  'eventId',
  'venueId',
  'showInHome',
  'showInSpiritualGrowth',
  'reactionsEnabled',
  'commentsEnabled',
  'repliesEnabled',
  'shareEnabled',
  'coverMediaId',
  'scriptureReferences',
  'prayerPoints',
  'reflectionQuestions',
] as const;

function normalizeDiffValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return value;
  return value ?? null;
}

function valuesEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(normalizeDiffValue(a)) === JSON.stringify(normalizeDiffValue(b));
}

export type VersionFieldDiff = {
  field: string;
  before: unknown;
  after: unknown;
};

export function diffPastoralSnapshots(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): VersionFieldDiff[] {
  const out: VersionFieldDiff[] = [];
  for (const field of DIFF_FIELDS) {
    const left = before[field];
    const right = after[field];
    if (!valuesEqual(left, right)) {
      out.push({
        field,
        before: normalizeDiffValue(left),
        after: normalizeDiffValue(right),
      });
    }
  }
  if (!valuesEqual(before.translations, after.translations)) {
    out.push({
      field: 'translations',
      before: normalizeDiffValue(before.translations),
      after: normalizeDiffValue(after.translations),
    });
  }
  if (!valuesEqual(before.audiences, after.audiences)) {
    out.push({
      field: 'audiences',
      before: normalizeDiffValue(before.audiences),
      after: normalizeDiffValue(after.audiences),
    });
  }
  if (!valuesEqual(before.ministryTagIds, after.ministryTagIds)) {
    out.push({
      field: 'ministryTagIds',
      before: normalizeDiffValue(before.ministryTagIds),
      after: normalizeDiffValue(after.ministryTagIds),
    });
  }
  if (!valuesEqual(before.media, after.media)) {
    out.push({
      field: 'media',
      before: normalizeDiffValue(before.media),
      after: normalizeDiffValue(after.media),
    });
  }
  return out;
}
