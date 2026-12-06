import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { MemberFeedItem } from '../feed-types.ts';

function encodeCursor(item: MemberFeedItem): string {
  return Buffer.from(
    JSON.stringify({
      at: item.publishedAt,
      source: item.source,
      id: item.sourceId,
    }),
    'utf8',
  ).toString('base64url');
}

function decodeCursor(raw: string) {
  return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as {
    at: string;
    source: string;
    id: string;
  };
}

function sortDesc(a: MemberFeedItem, b: MemberFeedItem): number {
  const byTime = b.publishedAt.localeCompare(a.publishedAt);
  if (byTime !== 0) return byTime;
  return b.sourceId.localeCompare(a.sourceId);
}

describe('member feed cursor', () => {
  it('round-trips publishedAt/source/id', () => {
    const item: MemberFeedItem = {
      key: 'pastoral:abc',
      source: 'pastoral',
      sourceId: '01900000-0000-7000-8000-0000000000aa',
      contentType: 'devotional',
      status: 'published',
      title: 'Mercy',
      summary: null,
      bodyPreview: 'Grace today',
      publishedAt: '2026-05-01T10:00:00.000Z',
      href: '/spiritual-growth/01900000-0000-7000-8000-0000000000aa',
      coverUrl: null,
      authorLabel: null,
      sourceLabel: 'pastoral',
      author: { label: null, kind: 'church' },
      media: [],
      audience: [{ type: 'all_members', organisationalUnitId: null }],
      surfaces: ['home'],
      engagementPolicy: {
        reactionsEnabled: true,
        commentsEnabled: true,
        repliesEnabled: true,
        shareEnabled: false,
      },
      engagement: { reactionTotal: 0, commentTotal: 0, myReaction: null },
    };
    const decoded = decodeCursor(encodeCursor(item));
    assert.equal(decoded.at, item.publishedAt);
    assert.equal(decoded.source, 'pastoral');
    assert.equal(decoded.id, item.sourceId);
  });

  it('orders pastoral and announcements by publishedAt desc', () => {
    const base = {
      status: 'published' as const,
      summary: null,
      bodyPreview: null,
      coverUrl: null,
      authorLabel: null,
      author: { label: null, kind: 'church' as const },
      media: [],
      audience: [
        { type: 'all_members' as const, organisationalUnitId: null },
      ],
      surfaces: ['home' as const],
      engagementPolicy: {
        reactionsEnabled: false,
        commentsEnabled: false,
        repliesEnabled: false,
        shareEnabled: false,
      },
      engagement: { reactionTotal: 0, commentTotal: 0, myReaction: null },
    };
    const items: MemberFeedItem[] = [
      {
        ...base,
        key: 'announcement:1',
        source: 'announcement',
        sourceId: '1',
        contentType: 'announcement',
        title: 'A',
        publishedAt: '2026-04-01T00:00:00.000Z',
        href: '/announcements/1',
        sourceLabel: 'announcement',
      },
      {
        ...base,
        key: 'pastoral:2',
        source: 'pastoral',
        sourceId: '2',
        contentType: 'bible_verse',
        title: 'B',
        publishedAt: '2026-05-01T00:00:00.000Z',
        href: '/spiritual-growth/2',
        sourceLabel: 'pastoral',
      },
    ];
    items.sort(sortDesc);
    assert.equal(items[0]?.key, 'pastoral:2');
    assert.equal(items[1]?.key, 'announcement:1');
  });
});
