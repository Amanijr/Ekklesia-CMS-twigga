import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  applyBuiltInTemplate,
  BUILT_IN_TEMPLATES,
  stripAudienceSpecificTemplateData,
} from '../templates.ts';
import {
  createPastoralTemplateBodySchema,
  pastoralTemplatePayloadSchema,
} from '../schemas.ts';
import {
  verseCardAltText,
  verseCardOutputDimensions,
} from '../verse-card.ts';

describe('built-in pastoral templates', () => {
  it('includes the seven planned built-ins', () => {
    assert.equal(BUILT_IN_TEMPLATES.length, 7);
    assert.ok(BUILT_IN_TEMPLATES.some((t) => t.id === 'daily_verse'));
    assert.ok(BUILT_IN_TEMPLATES.some((t) => t.id === 'sunday_sermon_recap'));
  });

  it('applies daily verse with verse-card hint', () => {
    const applied = applyBuiltInTemplate('daily_verse');
    assert.ok(applied);
    assert.equal(applied.contentType, 'bible_verse');
    assert.equal(applied.aspect, '1:1');
    assert.equal(applied.suggestVerseCard, true);
  });

  it('applies sermon with speaker/date prompts and comments on', () => {
    const applied = applyBuiltInTemplate('sunday_sermon_recap');
    assert.ok(applied);
    assert.equal(applied.contentType, 'sermon');
    assert.equal(applied.aspect, '16:9');
    assert.equal(applied.commentsEnabled, true);
    assert.ok(applied.fieldPrompts.includes('speakerName'));
    assert.ok(applied.fieldPrompts.includes('sermonDate'));
  });

  it('applies prayer with a starter prayer-point row', () => {
    const applied = applyBuiltInTemplate('call_to_prayer');
    assert.ok(applied);
    assert.equal(applied.contentType, 'prayer_resource');
    assert.deepEqual(applied.prayerPoints, ['']);
    assert.ok(applied.fieldPrompts.includes('prayerPoints'));
  });

  it('applies bible study with reflection prompts', () => {
    const applied = applyBuiltInTemplate('bible_study_guide');
    assert.ok(applied);
    assert.equal(applied.contentType, 'bible_study');
    assert.deepEqual(applied.reflectionQuestions, ['']);
  });

  it('applies ministry update with preferMinistryAuthor', () => {
    const applied = applyBuiltInTemplate('ministry_update');
    assert.ok(applied);
    assert.equal(applied.preferMinistryAuthor, true);
  });

  it('applies event recap with event link and carousel hints', () => {
    const applied = applyBuiltInTemplate('event_recap');
    assert.ok(applied);
    assert.equal(applied.suggestEventLink, true);
    assert.equal(applied.suggestCarousel, true);
  });
});

describe('pastoralTemplatePayloadSchema', () => {
  it('accepts payload without audience/event/venue', () => {
    const parsed = pastoralTemplatePayloadSchema.parse({
      contentType: 'devotional',
      title: 'Grace today',
      summary: 'A short word',
      showInHome: true,
      showInSpiritualGrowth: true,
    });
    assert.equal(parsed.title, 'Grace today');
  });

  it('rejects audiences in template payload', () => {
    assert.throws(() =>
      pastoralTemplatePayloadSchema.parse({
        contentType: 'devotional',
        title: 'x',
        audiences: [{ audienceType: 'all_members' }],
      }),
    );
  });

  it('rejects authoringUnitId and ministryTagIds in template payload', () => {
    assert.throws(() =>
      pastoralTemplatePayloadSchema.parse({
        contentType: 'devotional',
        title: 'x',
        authoringUnitId: '00000000-0000-4000-8000-000000000001',
      }),
    );
    assert.throws(() =>
      pastoralTemplatePayloadSchema.parse({
        contentType: 'devotional',
        title: 'x',
        ministryTagIds: ['00000000-0000-4000-8000-000000000002'],
      }),
    );
  });

  it('allows optional translation content without title', () => {
    const parsed = pastoralTemplatePayloadSchema.parse({
      contentType: 'devotional',
      title: 'Grace',
      translations: { sw: { summary: 'Muhtasari' } },
    });
    assert.equal(parsed.translations?.sw?.summary, 'Muhtasari');
  });
});

describe('stripAudienceSpecificTemplateData', () => {
  it('removes audience, event, venue, schedule, authoring unit', () => {
    const stripped = stripAudienceSpecificTemplateData({
      title: 'Keep',
      audiences: [{ audienceType: 'all_members' }],
      eventId: 'e1',
      venueId: 'v1',
      scheduledPublishAt: '2026-01-01T00:00:00.000Z',
      authoringUnitId: 'u1',
      ministryTagIds: ['m1'],
    });
    assert.equal(stripped.title, 'Keep');
    assert.equal(stripped.audiences, undefined);
    assert.equal(stripped.eventId, undefined);
    assert.equal(stripped.venueId, undefined);
    assert.equal(stripped.scheduledPublishAt, undefined);
    assert.equal(stripped.authoringUnitId, undefined);
    assert.equal(stripped.ministryTagIds, undefined);
  });
});

describe('createPastoralTemplateBodySchema', () => {
  it('requires name + contentType + payload', () => {
    const row = createPastoralTemplateBodySchema.parse({
      name: 'Youth update',
      contentType: 'ministry_publication',
      payload: {
        contentType: 'ministry_publication',
        title: 'Youth update',
      },
    });
    assert.equal(row.name, 'Youth update');
  });
});

describe('verse card output', () => {
  it('returns 1080 square and 4:5 dimensions', () => {
    assert.deepEqual(verseCardOutputDimensions('1:1'), {
      width: 1080,
      height: 1080,
    });
    assert.deepEqual(verseCardOutputDimensions('4:5'), {
      width: 1080,
      height: 1350,
    });
  });

  it('builds alt text from verse + reference', () => {
    assert.equal(
      verseCardAltText('For God so loved…', 'John 3:16'),
      'For God so loved… — John 3:16',
    );
  });
});
