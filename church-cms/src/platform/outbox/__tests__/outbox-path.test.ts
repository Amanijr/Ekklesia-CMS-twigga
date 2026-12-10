import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { churchCollection } from '../../db/tenant-docs.ts';

describe('outbox Twigga paths', () => {
  it('nests domain_event_outbox under churches/{churchId}', () => {
    assert.equal(
      churchCollection(
        '11111111-1111-1111-1111-111111111111',
        'domain_event_outbox',
      ),
      'churches/11111111-1111-1111-1111-111111111111/domain_event_outbox',
    );
  });
});
