import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { shouldScopeUnpaidPledgesToActor } from '../pledge-scope.ts';

describe('shouldScopeUnpaidPledgesToActor', () => {
  it('scopes members with read-only pledge access', () => {
    assert.equal(
      shouldScopeUnpaidPledgesToActor({
        canWrite: false,
        canFollowUp: false,
        canReadReports: false,
      }),
      true,
    );
  });

  it('does not scope finance writers / follow-up / reports', () => {
    assert.equal(
      shouldScopeUnpaidPledgesToActor({
        canWrite: true,
        canFollowUp: false,
        canReadReports: false,
      }),
      false,
    );
    assert.equal(
      shouldScopeUnpaidPledgesToActor({
        canWrite: false,
        canFollowUp: true,
        canReadReports: false,
      }),
      false,
    );
    assert.equal(
      shouldScopeUnpaidPledgesToActor({
        canWrite: false,
        canFollowUp: false,
        canReadReports: true,
      }),
      false,
    );
  });
});
