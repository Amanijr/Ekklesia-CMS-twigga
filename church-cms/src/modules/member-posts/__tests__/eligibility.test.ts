import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  detectMemberPostHolds,
  evaluateMemberPostEligibility,
} from '../eligibility.ts';

const enabledSettings = {
  enabled: true,
  audience: 'church' as const,
  dailyLimit: 3,
  holdLinks: true,
  keywords: ['fundraising'],
};

describe('evaluateMemberPostEligibility', () => {
  it('blocks when member posts are off by default', () => {
    const result = evaluateMemberPostEligibility({
      settings: { ...enabledSettings, enabled: false },
      membershipStatus: 'active',
      dateOfBirth: '1990-01-01',
      postsCreatedToday: 0,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'disabled');
  });

  it('blocks missing date of birth', () => {
    const result = evaluateMemberPostEligibility({
      settings: enabledSettings,
      membershipStatus: 'active',
      dateOfBirth: null,
      postsCreatedToday: 0,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'missing_dob');
      assert.equal(
        result.message,
        'Ask the church office to confirm your details.',
      );
    }
  });

  it('blocks under-18 members', () => {
    const result = evaluateMemberPostEligibility({
      settings: enabledSettings,
      membershipStatus: 'active',
      dateOfBirth: '2015-06-01',
      postsCreatedToday: 0,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'underage');
  });

  it('enforces daily limit', () => {
    const result = evaluateMemberPostEligibility({
      settings: enabledSettings,
      membershipStatus: 'active',
      dateOfBirth: '1990-01-01',
      postsCreatedToday: 3,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.code, 'daily_limit');
  });

  it('allows eligible adults under the daily limit', () => {
    const result = evaluateMemberPostEligibility({
      settings: enabledSettings,
      membershipStatus: 'active',
      dateOfBirth: '1990-01-01',
      postsCreatedToday: 1,
    });
    assert.equal(result.ok, true);
  });
});

describe('detectMemberPostHolds', () => {
  it('holds links when holdLinks is enabled', () => {
    const holds = detectMemberPostHolds({
      body: 'Join us at https://example.com tonight',
      holdLinks: true,
      keywords: [],
    });
    assert.deepEqual(holds, ['links']);
  });

  it('holds keyword matches', () => {
    const holds = detectMemberPostHolds({
      body: 'Please support our fundraising drive',
      holdLinks: false,
      keywords: ['fundraising'],
    });
    assert.deepEqual(holds, ['keyword']);
  });
});
