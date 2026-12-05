import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  upsertProgressBodySchema,
  upsertReflectionBodySchema,
} from '../member-library.ts';

describe('member library schemas', () => {
  it('accepts progress position updates', () => {
    const parsed = upsertProgressBodySchema.parse({
      positionSeconds: 120,
      status: 'in_progress',
    });
    assert.equal(parsed.positionSeconds, 120);
  });

  it('rejects empty progress patch', () => {
    assert.throws(() => upsertProgressBodySchema.parse({}));
  });

  it('requires reflection body', () => {
    assert.throws(() => upsertReflectionBodySchema.parse({ body: '  ' }));
    assert.equal(
      upsertReflectionBodySchema.parse({ body: 'Grateful today' }).body,
      'Grateful today',
    );
  });
});
