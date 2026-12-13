import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isDueScheduledPastoral,
  selectPublishedPastoralDocs,
  type PastoralContentDoc,
} from '../repository-twigga';

function doc(
  patch: Partial<PastoralContentDoc> & { id: string },
): PastoralContentDoc {
  return {
    churchId: 'c1',
    contentType: 'ministry_publication',
    title: patch.id,
    summary: null,
    body: null,
    bodyFormat: 'plain',
    scriptureReferences: null,
    reflectionQuestions: null,
    prayerPoints: null,
    verseText: null,
    bibleTranslation: null,
    speakerName: null,
    sermonDate: null,
    authorLabel: null,
    estimatedReadMinutes: null,
    durationSeconds: null,
    coverMediaId: null,
    textBackgroundId: null,
    categoryId: null,
    seriesId: null,
    organisationalUnitId: null,
    authoringUnitId: null,
    eventId: null,
    venueId: null,
    editedAt: null,
    shareEnabled: true,
    primaryLanguage: 'en',
    sourceKind: 'studio',
    status: 'draft',
    showInHome: true,
    showInSpiritualGrowth: true,
    reactionsEnabled: true,
    commentsEnabled: true,
    repliesEnabled: true,
    scheduledPublishAt: null,
    publishedAt: null,
    unpublishedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
    audiences: [],
    media: [],
    translations: [],
    ministryTags: [],
    versions: [],
    ...patch,
  };
}

describe('selectPublishedPastoralDocs', () => {
  it('drops drafts and sorts by publishedAt newest first', () => {
    const selected = selectPublishedPastoralDocs([
      doc({
        id: 'older',
        status: 'published',
        publishedAt: '2026-01-01T00:00:00.000Z',
      }),
      doc({ id: 'draft', status: 'draft' }),
      doc({
        id: 'newer',
        status: 'published',
        publishedAt: '2026-06-01T00:00:00.000Z',
      }),
    ]);
    assert.deepEqual(
      selected.map((d) => d.id),
      ['newer', 'older'],
    );
  });
});

describe('isDueScheduledPastoral', () => {
  const now = Date.parse('2026-06-01T12:00:00.000Z');

  it('does not promote a published row that still has a past schedule stamp', () => {
    assert.equal(
      isDueScheduledPastoral(
        doc({
          id: 'already',
          status: 'published',
          scheduledPublishAt: '2026-01-01T00:00:00.000Z',
        }),
        now,
      ),
      false,
    );
  });

  it('promotes only scheduled rows whose time has passed', () => {
    assert.equal(
      isDueScheduledPastoral(
        doc({
          id: 'due',
          status: 'scheduled',
          scheduledPublishAt: '2026-06-01T11:00:00.000Z',
        }),
        now,
      ),
      true,
    );
  });
});
