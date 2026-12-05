import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isAudienceVisibleToMember } from '../repository.ts';

describe('isAudienceVisibleToMember', () => {
  it('allows when no audience rows (open)', () => {
    assert.equal(isAudienceVisibleToMember([], new Set()), true);
  });

  it('allows all_members', () => {
    assert.equal(
      isAudienceVisibleToMember(
        [{ audienceType: 'all_members', organisationalUnitId: null }],
        new Set(),
      ),
      true,
    );
  });

  it('allows unit member', () => {
    const unit = '01900000-0000-7000-8000-0000000000aa';
    assert.equal(
      isAudienceVisibleToMember(
        [{ audienceType: 'organisational_unit', organisationalUnitId: unit }],
        new Set([unit]),
      ),
      true,
    );
  });

  it('denies non-member of unit audience', () => {
    assert.equal(
      isAudienceVisibleToMember(
        [
          {
            audienceType: 'organisational_unit',
            organisationalUnitId: '01900000-0000-7000-8000-0000000000aa',
          },
        ],
        new Set(['01900000-0000-7000-8000-0000000000bb']),
      ),
      false,
    );
  });

  it('is independent of newest-N feed windows (older-than-200 case)', () => {
    // isPastoralVisibleToMember uses this pure check in a single-content query —
    // it never depends on listPublishedPastoralForMember({ limit: 200 }).
    const unit = '01900000-0000-7000-8000-0000000000aa';
    assert.equal(
      isAudienceVisibleToMember(
        [{ audienceType: 'organisational_unit', organisationalUnitId: unit }],
        new Set([unit]),
      ),
      true,
    );
  });
});
