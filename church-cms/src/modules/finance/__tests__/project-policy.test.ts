import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertProjectPolicyAllowed } from '../project-policy';

describe('assertProjectPolicyAllowed', () => {
  it('allows voluntary and voluntary_commitment', () => {
    assert.doesNotThrow(() => assertProjectPolicyAllowed('voluntary'));
    assert.doesNotThrow(() => assertProjectPolicyAllowed('voluntary_commitment'));
    assert.doesNotThrow(() => assertProjectPolicyAllowed(undefined));
  });

  it('rejects required in v1', () => {
    assert.throws(
      () => assertProjectPolicyAllowed('required'),
      (err: unknown) => {
        const e = err as { code?: string; details?: Array<{ code?: string }> };
        return (
          e?.code === 'validation_failed' ||
          e?.details?.[0]?.code === 'not_enabled' ||
          String(err).includes('not enabled')
        );
      },
    );
  });
});
