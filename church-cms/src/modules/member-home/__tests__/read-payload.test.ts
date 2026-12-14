import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('member home read payload', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const moduleRoot = path.join(here, '..');

  it('does not merge the feed on Home GET', () => {
    const home = fs.readFileSync(path.join(moduleRoot, 'service.ts'), 'utf8');
    assert.doesNotMatch(home, /listMemberFeed/);
    assert.match(home, /limit: 5/);
  });

  it('feed GET does not register indexes or promote scheduled posts', () => {
    const feed = fs.readFileSync(path.join(moduleRoot, 'feed.ts'), 'utf8');
    assert.doesNotMatch(feed, /ensureChurchQueryIndexes/);
    assert.doesNotMatch(feed, /promoteDueScheduledPastoral/);
  });

  it('sized media GET does not fall back to the original', () => {
    const media = fs.readFileSync(
      path.join(moduleRoot, '../media/service.ts'),
      'utf8',
    );
    assert.match(media, /if \(opts\.size && !variantKey\) throw notFound\(\)/);
  });
});
