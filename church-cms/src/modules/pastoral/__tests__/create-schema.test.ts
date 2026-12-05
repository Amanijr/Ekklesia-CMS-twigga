import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createPastoralContentBodySchema } from '../schemas.ts';

describe('createPastoralContentBodySchema', () => {
  it('accepts a minimal native draft', () => {
    const parsed = createPastoralContentBodySchema.parse({
      contentType: 'devotional',
      title: 'Morning mercy',
    });
    assert.equal(parsed.contentType, 'devotional');
    assert.equal(parsed.title, 'Morning mercy');
  });

  it('requires unit id for organisational audience', () => {
    assert.throws(() =>
      createPastoralContentBodySchema.parse({
        contentType: 'pastoral_message',
        title: 'Welcome',
        audiences: [{ audienceType: 'organisational_unit' }],
      }),
    );
  });

  it('accepts upload source with media links', () => {
    const parsed = createPastoralContentBodySchema.parse({
      contentType: 'sermon',
      title: 'Faith that walks',
      sourceKind: 'upload',
      speakerName: 'Pastor Amani',
      media: [
        {
          mediaAssetId: '01900000-0000-7000-8000-000000000001',
          role: 'audio',
        },
      ],
    });
    assert.equal(parsed.sourceKind, 'upload');
    assert.equal(parsed.media?.[0]?.role, 'audio');
  });

  it('accepts external YouTube video media', () => {
    const parsed = createPastoralContentBodySchema.parse({
      contentType: 'sermon',
      title: 'Live service',
      media: [
        {
          role: 'video',
          external: { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
        },
      ],
    });
    assert.equal(parsed.media?.[0]?.external?.url.includes('youtube'), true);
  });

  it('accepts composer fields: authoring, venue, translations, share', () => {
    const parsed = createPastoralContentBodySchema.parse({
      contentType: 'sermon',
      title: 'Youth night',
      authoringUnitId: '01900000-0000-7000-8000-000000000001',
      venueId: '01900000-0000-7000-8000-000000000002',
      eventId: '01900000-0000-7000-8000-000000000003',
      shareEnabled: true,
      primaryLanguage: 'en',
      ministryTagIds: ['01900000-0000-7000-8000-000000000001'],
      translations: {
        sw: { title: 'Usiku wa vijana', summary: 'Muhtasari' },
      },
      media: [
        {
          mediaAssetId: '01900000-0000-7000-8000-000000000010',
          role: 'cover',
          altText: 'Worship night',
          aspect: '16:9',
        },
      ],
    });
    assert.equal(parsed.translations?.sw?.title, 'Usiku wa vijana');
    assert.equal(parsed.shareEnabled, true);
  });
});
