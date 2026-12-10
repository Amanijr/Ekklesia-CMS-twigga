import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertOpenGraphHasNoContentLeak,
  buildWhatsAppShareText,
  classifyShareLinkAccess,
  pastoralShareOgImagePath,
  pastoralSharePath,
  pastoralShareUrl,
} from '../sharing.ts';
import { recordPastoralShareEventBodySchema } from '../schemas.ts';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyticsSourceTables } from '../analytics.ts';

const CONTENT_ID = '00000000-0000-4000-8000-000000000099';
const CHURCH_A = '00000000-0000-4000-8000-0000000000aa';
const CHURCH_B = '00000000-0000-4000-8000-0000000000bb';

describe('pastoral share helpers', () => {
  it('builds /p paths without content body', () => {
    assert.equal(pastoralSharePath(CONTENT_ID), `/p/${CONTENT_ID}`);
    assert.match(pastoralShareUrl(CONTENT_ID), new RegExp(`/p/${CONTENT_ID}$`));
  });

  it('OG image path is public (not auth media)', () => {
    const path = pastoralShareOgImagePath(CONTENT_ID);
    assert.match(path, /^\/api\/v1\/public\/pastoral\/share-og-image\//);
    assert.equal(path.includes('/api/v1/media/'), false);
  });

  it('WhatsApp text uses church name + url only (no post title)', () => {
    const text = buildWhatsAppShareText(
      'Grace Chapel',
      'https://example.test/p/abc',
    );
    assert.match(text, /Grace Chapel/);
    assert.match(text, /Ekklesia/);
    assert.match(text, /\/p\/abc/);
    assert.equal(text.includes('Sunday sermon'), false);
  });

  it('OG helper rejects content leaks', () => {
    assert.throws(() =>
      assertOpenGraphHasNoContentLeak(
        {
          title: 'Secret sermon title',
          description: 'Shared from Grace on Ekklesia',
          imageUrl: 'https://example.test/logo.png',
        },
        ['Secret sermon title'],
      ),
    );
    assert.doesNotThrow(() =>
      assertOpenGraphHasNoContentLeak(
        {
          title: 'Grace Chapel',
          description: 'Shared from Grace Chapel on Ekklesia',
          imageUrl: `https://example.test${pastoralShareOgImagePath(CONTENT_ID)}`,
        },
        ['Secret sermon', 'verse body'],
      ),
    );
  });

  it('share event schema only allows channels', () => {
    assert.equal(
      recordPastoralShareEventBodySchema.parse({ channel: 'copy_link' })
        .channel,
      'copy_link',
    );
    assert.throws(() =>
      recordPastoralShareEventBodySchema.parse({
        channel: 'copy_link',
        personId: 'nope',
      }),
    );
  });

  it('share events store no person id; rate limits stay person-scoped', () => {
    const here = dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(join(here, '../share-twigga.ts'), 'utf8');
    const eventsStart = source.indexOf('export async function insertShareEventTwigga');
    const rateStart = source.indexOf('export async function insertShareRateLimitTwigga');
    assert.ok(eventsStart >= 0 && rateStart >= 0);
    const eventsBlock = source.slice(eventsStart, source.indexOf('export async function listShareEventsTwigga'));
    assert.equal(eventsBlock.includes('personId'), false);
    assert.match(eventsBlock, /channel/);
    assert.match(source.slice(rateStart, eventsStart), /personId/);
    assert.equal(
      analyticsSourceTables().includes('pastoral_share_rate_limits'),
      false,
    );
  });

  it('analytics includes anonymous share events table only', () => {
    assert.ok(analyticsSourceTables().includes('pastoral_share_events'));
  });
});

describe('classifyShareLinkAccess (link guards)', () => {
  const published = {
    id: CONTENT_ID,
    status: 'published',
    churchId: CHURCH_A,
  };

  it('signed-out / no person → unavailable', () => {
    const result = classifyShareLinkAccess({
      hasPersonId: false,
      content: published,
      viewerChurchId: CHURCH_A,
      visible: true,
    });
    assert.equal(result.status, 'unavailable');
  });

  it('other church → unavailable', () => {
    const result = classifyShareLinkAccess({
      hasPersonId: true,
      content: published,
      viewerChurchId: CHURCH_B,
      visible: true,
    });
    assert.equal(result.status, 'unavailable');
  });

  it('outside audience → unavailable', () => {
    const result = classifyShareLinkAccess({
      hasPersonId: true,
      content: published,
      viewerChurchId: CHURCH_A,
      visible: false,
    });
    assert.equal(result.status, 'unavailable');
  });

  it('missing / unpublished → not_found', () => {
    assert.equal(
      classifyShareLinkAccess({
        hasPersonId: true,
        content: null,
        viewerChurchId: CHURCH_A,
        visible: false,
      }).status,
      'not_found',
    );
    assert.equal(
      classifyShareLinkAccess({
        hasPersonId: true,
        content: { ...published, status: 'draft' },
        viewerChurchId: CHURCH_A,
        visible: true,
      }).status,
      'not_found',
    );
  });

  it('visible member of same church → ok reader href', () => {
    const result = classifyShareLinkAccess({
      hasPersonId: true,
      content: published,
      viewerChurchId: CHURCH_A,
      visible: true,
      churchName: 'Grace Chapel',
    });
    assert.equal(result.status, 'ok');
    if (result.status === 'ok') {
      assert.equal(result.readerHref, `/spiritual-growth/${CONTENT_ID}`);
      assert.equal(result.churchName, 'Grace Chapel');
      assert.match(result.shareUrl, new RegExp(`/p/${CONTENT_ID}$`));
    }
  });
});
