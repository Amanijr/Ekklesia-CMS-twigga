import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { toPrivateOfferingNoteResponse } from '../mappers.ts';

describe('toPrivateOfferingNoteResponse', () => {
  it('marks the record as private and omits ledger fields', () => {
    const dto = toPrivateOfferingNoteResponse({
      id: '11111111-1111-4111-8111-111111111111',
      churchId: '22222222-2222-4222-8222-222222222222',
      personId: '33333333-3333-4333-8333-333333333333',
      serviceDate: '2026-03-01',
      serviceLabel: 'Sunday first service',
      amountMinor: 10_000,
      currency: 'TZS',
      note: 'Personal reminder',
      createdAt: new Date('2026-03-01T10:00:00Z'),
      updatedAt: new Date('2026-03-01T10:00:00Z'),
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
    });

    assert.equal(dto.kind, 'private_personal_record');
    assert.equal(dto.amountMinor, 10_000);
    assert.equal(
      'journalId' in dto || 'personId' in dto || 'churchId' in dto,
      false,
    );
  });
});
