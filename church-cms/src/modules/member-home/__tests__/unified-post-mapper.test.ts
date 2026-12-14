import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  mapAnnouncementToUnifiedPost,
  mapMemberPostToUnifiedPost,
  mapPastoralToUnifiedPost,
} from '../post-mappers.ts';

describe('unified post mappers', () => {
  it('maps pastoral content into the Post contract', () => {
    const post = mapPastoralToUnifiedPost({
      id: '01900000-0000-7000-8000-0000000000aa',
      contentType: 'sermon',
      title: 'Walk in light',
      summary: 'Sunday message',
      body: 'Long body text here',
      verseText: null,
      authorLabel: null,
      speakerName: 'Pastor Ada',
      coverMediaId: '01900000-0000-7000-8000-0000000000bb',
      publishedAt: new Date('2026-05-01T10:00:00.000Z'),
      createdAt: new Date('2026-04-30T10:00:00.000Z'),
      showInHome: true,
      showInSpiritualGrowth: true,
      reactionsEnabled: true,
      commentsEnabled: true,
      repliesEnabled: false,
      media: [
        {
          id: 'm1',
          mediaAssetId: '01900000-0000-7000-8000-0000000000cc',
          role: 'audio',
          url: '/api/v1/media/01900000-0000-7000-8000-0000000000cc/content',
          kind: 'audio',
          contentType: 'audio/mpeg',
        },
        {
          id: 'm2',
          mediaAssetId: '01900000-0000-7000-8000-0000000000dd',
          role: 'cover',
          url: '/api/v1/media/01900000-0000-7000-8000-0000000000dd/content',
          kind: 'image',
          contentType: 'image/jpeg',
          variants: {
            thumb: '/api/v1/media/01900000-0000-7000-8000-0000000000dd/content?size=thumb',
            card: '/api/v1/media/01900000-0000-7000-8000-0000000000dd/content?size=card',
            full: '/api/v1/media/01900000-0000-7000-8000-0000000000dd/content?size=full',
          },
          blurDataUrl: 'data:image/webp;base64,AAAA',
          altText: 'Sunday cover',
          aspect: '16:9',
          focal: { x: 0.5, y: 0.4 },
        },
      ],
      engagement: {
        reactionTotal: 4,
        commentTotal: 2,
        myReaction: 'amen',
        saved: true,
        showCounts: true,
      },
    });

    assert.equal(post.key, 'pastoral:01900000-0000-7000-8000-0000000000aa');
    assert.equal(post.source, 'pastoral');
    assert.equal(post.status, 'published');
    assert.equal(post.author.label, 'Pastor Ada');
    assert.equal(post.author.kind, 'church');
    assert.deepEqual(post.surfaces.sort(), [
      'home',
      'notifications',
      'spiritual_growth',
    ]);
    assert.equal(post.engagementPolicy.reactionsEnabled, true);
    assert.equal(post.engagementPolicy.shareEnabled, false);
    assert.equal(post.engagement.reactionTotal, 4);
    assert.equal(post.engagement.myReaction, 'amen');
    assert.equal(post.engagement.saved, true);
    assert.equal(post.engagement.showCounts, true);
    assert.ok(post.media.some((m) => m.role === 'cover'));
    assert.ok(post.media.some((m) => m.kind === 'audio'));
    const image = post.media.find(
      (m) => m.mediaAssetId === '01900000-0000-7000-8000-0000000000dd',
    );
    assert.ok(image?.variants?.card);
    assert.equal(image?.variants?.full, undefined);
    assert.equal(image?.altText, 'Sunday cover');
    assert.equal(image?.focal?.y, 0.4);
  });

  it('falls back when variants are missing', () => {
    const post = mapPastoralToUnifiedPost({
      id: '01900000-0000-7000-8000-0000000000ee',
      contentType: 'devotional',
      title: 'Morning',
      summary: null,
      body: 'Grace',
      verseText: null,
      authorLabel: null,
      speakerName: null,
      coverMediaId: null,
      publishedAt: new Date('2026-05-01T10:00:00.000Z'),
      createdAt: new Date('2026-05-01T10:00:00.000Z'),
      showInHome: true,
      showInSpiritualGrowth: false,
      reactionsEnabled: true,
      commentsEnabled: true,
      repliesEnabled: true,
      media: [
        {
          id: 'img1',
          mediaAssetId: '01900000-0000-7000-8000-0000000000ff',
          role: 'cover',
          url: '/api/v1/media/01900000-0000-7000-8000-0000000000ff/content',
          kind: 'image',
          contentType: 'image/jpeg',
        },
      ],
    });
    assert.equal(
      post.coverUrl,
      '/api/v1/media/01900000-0000-7000-8000-0000000000ff/content?size=card',
    );
    assert.equal(
      post.media[0]?.url,
      '/api/v1/media/01900000-0000-7000-8000-0000000000ff/content?size=card',
    );
    assert.ok(post.media[0]?.variants?.card);
    assert.equal(post.media[0]?.variants?.full, undefined);
  });

  it('maps member posts with person author and hidden counts', () => {
    const post = mapMemberPostToUnifiedPost({
      id: '01900000-0000-7000-8000-0000000000mp',
      body: 'Thankful for fellowship today.',
      publishedAt: '2026-12-04T09:00:00.000Z',
      displayName: 'Ada Member',
      engagement: {
        reactionTotal: 3,
        commentTotal: 1,
        myReaction: 'amen',
        showCounts: true,
      },
    });
    assert.equal(post.source, 'member_post');
    assert.equal(post.author.kind, 'person');
    assert.equal(post.sourceLabel, 'Member post');
    assert.equal(post.engagement.showCounts, false);
    assert.equal(post.engagementPolicy.shareEnabled, false);
  });

  it('maps announcements as notice posts without engagement', () => {
    const post = mapAnnouncementToUnifiedPost({
      id: 'a1',
      title: 'Choir practice',
      body: 'Meet at 5pm',
      publishedAt: '2026-05-02T08:00:00.000Z',
      audiences: [{ audienceType: 'all_members', organisationalUnitId: null }],
    });

    assert.equal(post.source, 'announcement');
    assert.equal(post.engagementPolicy.reactionsEnabled, false);
    assert.equal(post.engagementPolicy.commentsEnabled, false);
    assert.deepEqual(post.surfaces, ['home', 'notifications']);
    assert.equal(post.media.length, 0);
    assert.equal(post.audience[0]?.type, 'all_members');
  });
});
