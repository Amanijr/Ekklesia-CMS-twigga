import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('Feature 03 member home', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const srcRoot = path.join(here, '../../..');

  it('exposes member home aggregation route', () => {
    assert.ok(
      fs.existsSync(path.join(srcRoot, 'app/api/v1/member/home/route.ts')),
    );
  });

  it('home client uses dashboard composition (greeting, featured, shortcuts, social feed)', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'app/(member)/home/home-client.tsx'),
      'utf8',
    );
    assert.match(source, /\/api\/v1\/member\/home/);
    assert.match(source, /nextService|featured/i);
    assert.match(source, /coverUrl|logoUrl|church\?\.coverUrl/);
    assert.match(source, /welcomeChurchBody|bg-brand-gold/);
    assert.match(source, /\/church/);
    assert.match(source, /\/community/);
    assert.match(source, /\/events/);
    assert.match(source, /\/profile/);
    assert.match(source, /ImmediateAnnouncementsSection|SocialFeedSection|PostCard/);
    assert.match(source, /HOME_ANNOUNCEMENT_PREVIEW|announcementsSeeMore/);
    assert.match(source, /IntersectionObserver|member\/feed|FEED_PAGE_SIZE/);
    assert.doesNotMatch(source, /MemberPostComposer/);
  });

  it('exposes paginated member feed route', () => {
    assert.ok(
      fs.existsSync(path.join(srcRoot, 'app/api/v1/member/feed/route.ts')),
    );
    const feed = fs.readFileSync(
      path.join(srcRoot, 'modules/member-home/feed.ts'),
      'utf8',
    );
    assert.match(feed, /listMemberFeed/);
    assert.match(feed, /pastoral/);
    assert.match(feed, /announcement/);
  });

  it('wires Spiritual Growth hub into bottom nav and APIs', () => {
    const shell = fs.readFileSync(
      path.join(srcRoot, 'app/(member)/member-shell-mount.tsx'),
      'utf8',
    );
    assert.match(shell, /\/spiritual-growth/);
    assert.match(shell, /spiritualGrowth/);
    assert.doesNotMatch(
      shell.slice(shell.indexOf('bottomItems'), shell.indexOf('desktopItems')),
      /\/notifications/,
    );
    assert.ok(
      fs.existsSync(
        path.join(srcRoot, 'app/api/v1/member/spiritual-growth/route.ts'),
      ),
    );
    assert.ok(
      fs.existsSync(
        path.join(srcRoot, 'app/(member)/spiritual-growth/page.tsx'),
      ),
    );
  });

  it('establishes My Church and announcements member routes', () => {
    assert.ok(fs.existsSync(path.join(srcRoot, 'app/(member)/church/page.tsx')));
    assert.ok(
      fs.existsSync(path.join(srcRoot, 'app/(member)/announcements/page.tsx')),
    );
    assert.ok(
      fs.existsSync(
        path.join(srcRoot, 'app/(member)/announcements/[id]/page.tsx'),
      ),
    );
  });

  it('allows members to read published announcements', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'modules/messaging/service.ts'),
      'utf8',
    );
    const start = source.indexOf('export async function getAnnouncement');
    const end = source.indexOf('export async function updateAnnouncement');
    const body = source.slice(start, end);
    assert.doesNotMatch(body, /assertCanWriteAnnouncements/);
    assert.match(body, /listAnnouncementsForMember|all_members/);
  });

  it('marks announcement reads and exposes unread API', () => {
    const service = fs.readFileSync(
      path.join(srcRoot, 'modules/messaging/service.ts'),
      'utf8',
    );
    assert.match(service, /upsertAnnouncementRead/);
    assert.match(service, /countMyUnreadAnnouncements/);
    assert.ok(
      fs.existsSync(
        path.join(srcRoot, 'app/api/v1/announcements/unread/route.ts'),
      ),
    );
    const reads = fs.readFileSync(
      path.join(srcRoot, 'modules/messaging/announcements-twigga.ts'),
      'utf8',
    );
    assert.match(reads, /upsertAnnouncementReadTwigga/);
  });

  it('events carry a location field through storage and home venue', () => {
    const events = fs.readFileSync(
      path.join(srcRoot, 'modules/events/events-twigga.ts'),
      'utf8',
    );
    assert.match(events, /location/);
    const home = fs.readFileSync(
      path.join(srcRoot, 'modules/member-home/service.ts'),
      'utf8',
    );
    assert.match(home, /picked\.location|venueLabel/);
    assert.match(home, /countMyUnreadAnnouncements/);
  });

  it('desktop member rail can retract to icons', () => {
    const rail = fs.readFileSync(
      path.join(srcRoot, 'app/_ekklesia/shell/member-side-rail.tsx'),
      'utf8',
    );
    assert.match(rail, /ek-member-rail-collapsed/);
    assert.match(rail, /MEMBER_RAIL_ITEM_CLASS/);
    const mount = fs.readFileSync(
      path.join(srcRoot, 'app/(member)/member-shell-mount.tsx'),
      'utf8',
    );
    assert.match(mount, /tNav\('more'\)/);
    assert.match(mount, /collapseSidebar/);
  });
});
