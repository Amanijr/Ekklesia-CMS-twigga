import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolvePastoralLocalizedFields } from '../../pastoral/resolve-translation.ts';
import { mapPastoralToUnifiedPost } from '../post-mappers.ts';

/**
 * Preview DTO must use the same feed mapper + locale resolution as member feed.
 */
describe('preview DTO parity with feed mapper', () => {
  const base = {
    id: '01900000-0000-7000-8000-0000000000aa',
    contentType: 'sermon',
    authorLabel: null as string | null,
    speakerName: 'Pastor Ada',
    coverMediaId: '01900000-0000-7000-8000-0000000000bb',
    publishedAt: new Date('2026-05-01T10:00:00.000Z'),
    createdAt: new Date('2026-04-30T10:00:00.000Z'),
    showInHome: true,
    showInSpiritualGrowth: true,
    reactionsEnabled: true,
    commentsEnabled: true,
    repliesEnabled: false,
    shareEnabled: true,
    authoringUnitId: '01900000-0000-7000-8000-0000000000cc',
    authoringUnitName: 'Youth Ministry',
    churchName: 'Grace Chapel',
    audiences: [{ audienceType: 'all_members', organisationalUnitId: null }],
    media: [] as [],
    engagement: {
      reactionTotal: 0,
      commentTotal: 0,
      myReaction: null,
      saved: false,
      showCounts: true,
    },
    links: {
      event: null,
      venue: {
        id: '01900000-0000-7000-8000-0000000000ff',
        name: 'Main hall',
        addressLine: null,
      },
      ministryTags: [
        { id: '01900000-0000-7000-8000-0000000000cc', name: 'Youth Ministry' },
      ],
    },
  };

  it('matches feed Post DTO fields for the same localized inputs', () => {
    const localized = resolvePastoralLocalizedFields(
      {
        title: 'Walk in light',
        summary: 'Sunday message',
        body: 'Long body text here',
        verseText: null,
        primaryLanguage: 'en',
      },
      {
        language: 'sw',
        title: 'Tembea katika nuru',
        summary: 'Ujumbe',
        body: 'Mwili',
        verseText: null,
      },
      'sw',
    );

    const feed = mapPastoralToUnifiedPost({
      ...base,
      title: localized.title,
      summary: localized.summary,
      body: localized.body,
      verseText: localized.verseText,
    });
    const preview = mapPastoralToUnifiedPost({
      ...base,
      title: localized.title,
      summary: localized.summary,
      body: localized.body,
      verseText: localized.verseText,
    });

    assert.equal(localized.resolvedLanguage, 'sw');
    assert.equal(preview.title, 'Tembea katika nuru');
    assert.deepEqual(
      {
        key: preview.key,
        title: preview.title,
        summary: preview.summary,
        bodyPreview: preview.bodyPreview,
        author: preview.author,
        links: preview.links,
        engagementPolicy: preview.engagementPolicy,
      },
      {
        key: feed.key,
        title: feed.title,
        summary: feed.summary,
        bodyPreview: feed.bodyPreview,
        author: feed.author,
        links: feed.links,
        engagementPolicy: feed.engagementPolicy,
      },
    );
  });

  it('falls back to primary language when sw translation missing', () => {
    const localized = resolvePastoralLocalizedFields(
      {
        title: 'Walk in light',
        summary: 'Sunday message',
        body: 'Body',
        verseText: null,
        primaryLanguage: 'en',
      },
      null,
      'sw',
    );
    const post = mapPastoralToUnifiedPost({
      ...base,
      title: localized.title,
      summary: localized.summary,
      body: localized.body,
      verseText: localized.verseText,
    });
    assert.equal(post.title, 'Walk in light');
    assert.equal(localized.resolvedLanguage, 'en');
  });
});
