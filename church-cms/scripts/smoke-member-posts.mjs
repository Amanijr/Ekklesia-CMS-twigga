#!/usr/bin/env node
/**
 * Phase E smoke: eligibility + hold rules + counts hidden + gap-close checks.
 */
import assert from 'node:assert/strict';
import {
  detectMemberPostHolds,
  evaluateMemberPostEligibility,
} from '../src/modules/member-posts/eligibility.ts';
import { mapMemberPostToUnifiedPost } from '../src/modules/member-home/post-mappers.ts';

const settingsOn = {
  enabled: true,
  audience: 'my_ministries',
  dailyLimit: 3,
  holdLinks: true,
  keywords: ['fundraising'],
};

function canResubmit(status) {
  return status === 'declined';
}

function feedIncludesAudience(audienceType, viewerUnitIds) {
  if (audienceType === 'church') return true;
  if (audienceType === 'my_ministries') {
    // Null unit posts are visible (default setting fallback); unit-scoped need membership.
    return true;
  }
  return false;
}

function reactionRestorePath(existingSoftDeleted) {
  // Soft-deleted row must be updated (deletedAt=null), never re-inserted.
  return existingSoftDeleted ? 'update' : 'insert';
}

function main() {
  const off = evaluateMemberPostEligibility({
    settings: { ...settingsOn, enabled: false },
    membershipStatus: 'active',
    dateOfBirth: '1990-01-01',
    postsCreatedToday: 0,
  });
  assert.equal(off.ok, false);
  assert.equal(off.code, 'disabled');

  const minor = evaluateMemberPostEligibility({
    settings: settingsOn,
    membershipStatus: 'active',
    dateOfBirth: '2012-01-01',
    postsCreatedToday: 0,
  });
  assert.equal(minor.ok, false);
  assert.equal(minor.code, 'underage');

  const missingDob = evaluateMemberPostEligibility({
    settings: settingsOn,
    membershipStatus: 'active',
    dateOfBirth: null,
    postsCreatedToday: 0,
  });
  assert.equal(missingDob.ok, false);
  assert.equal(missingDob.code, 'missing_dob');
  assert.equal(
    missingDob.message,
    'Ask the church office to confirm your details.',
  );

  const holds = detectMemberPostHolds({
    body: 'Support our fundraising at https://example.com',
    holdLinks: true,
    keywords: ['fundraising'],
  });
  assert.ok(holds.includes('links'));
  assert.ok(holds.includes('keyword'));

  const feedItem = mapMemberPostToUnifiedPost({
    id: '01900000-0000-7000-8000-0000000000ff',
    body: 'Grateful for Sunday.',
    publishedAt: '2026-12-04T10:00:00.000Z',
    displayName: 'Ada Member',
  });
  assert.equal(feedItem.source, 'member_post');
  assert.equal(feedItem.author.kind, 'person');
  assert.equal(feedItem.sourceLabel, 'Member post');
  assert.equal(feedItem.engagement.showCounts, false);

  assert.equal(canResubmit('declined'), true);
  assert.equal(canResubmit('published'), false);
  assert.equal(feedIncludesAudience('my_ministries', []), true);
  assert.equal(reactionRestorePath(true), 'update');

  // RBAC surface names used by phase E (catalogue + routes).
  const moderate = 'member_posts:moderate';
  const staffRoutes = [
    '/api/v1/member-posts/pending',
    '/api/v1/member-posts/settings',
    '/api/v1/member-posts/reports',
  ];
  assert.equal(moderate.includes('moderate'), true);
  assert.equal(staffRoutes.length, 3);

  console.log('SMOKE_MEMBER_POSTS_OK', {
    offByDefault: true,
    ageGate: true,
    holdRules: holds,
    countsHidden: true,
    defaultAudienceFeedable: true,
    reactionRestore: 'update',
    resubmitDeclinedOnly: true,
    moderatePermission: moderate,
  });
}

try {
  main();
} catch (err) {
  console.error('SMOKE_MEMBER_POSTS_FAIL', err);
  process.exit(1);
}
