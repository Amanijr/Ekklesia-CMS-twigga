import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  rejectPastoralContentBodySchema,
  schedulePastoralContentBodySchema,
} from '../schemas.ts';

describe('schedulePastoralContentBodySchema', () => {
  it('accepts a future ISO timestamp', () => {
    const when = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const parsed = schedulePastoralContentBodySchema.parse({
      scheduledPublishAt: when,
    });
    assert.equal(parsed.scheduledPublishAt, when);
  });

  it('rejects a past timestamp', () => {
    assert.throws(() =>
      schedulePastoralContentBodySchema.parse({
        scheduledPublishAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    );
  });
});

describe('rejectPastoralContentBodySchema', () => {
  it('allows empty body and optional note', () => {
    assert.deepEqual(rejectPastoralContentBodySchema.parse({}), {});
    assert.equal(
      rejectPastoralContentBodySchema.parse({ note: 'Needs scripture' }).note,
      'Needs scripture',
    );
  });
});
