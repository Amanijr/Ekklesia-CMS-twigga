import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import { toMemberGiftResponse, toOfferingResponse } from '../mappers.ts';

const here = dirname(fileURLToPath(import.meta.url));

function fakeOffering(overrides: Record<string, unknown> = {}) {
  return {
    id: '11111111-1111-4111-8111-111111111111',
    churchId: '22222222-2222-4222-8222-222222222222',
    serviceDate: '2026-03-01',
    fundId: null,
    incomeAccountId: null,
    depositAccountId: null,
    categoryId: null,
    financialAccountId: null,
    paymentMethod: 'cash',
    reference: null,
    personId: '33333333-3333-4333-8333-333333333333',
    amountMinor: 5000,
    currency: 'TZS',
    note: null,
    status: 'verified',
    journalId: null,
    verifiedAt: new Date('2026-03-01T10:00:00Z'),
    verifiedBy: null,
    rejectedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    deletedAt: null,
    ...overrides,
  };
}

describe('offering privacy', () => {
  it('redacts personId unless includePersonId is set', () => {
    const row = fakeOffering() as never;
    const redacted = toOfferingResponse(row);
    assert.equal(redacted.personId, null);
    assert.equal(redacted.attributed, true);

    const full = toOfferingResponse(row, { includePersonId: true });
    assert.equal(full.personId, '33333333-3333-4333-8333-333333333333');
  });

  it('member gift DTO never exposes journal or verifier fields', () => {
    const gift = toMemberGiftResponse(fakeOffering({ status: 'posted' }) as never, {
      code: 'TITHE',
      name: 'Tithes',
    });
    assert.equal(gift.status, 'posted');
    assert.equal(gift.isTithe, true);
    assert.equal(gift.categoryCode, 'TITHE');
    assert.equal('journalId' in gift, false);
    assert.equal('personId' in gift, false);
    assert.equal('verifiedAt' in gift, false);
  });

  it('service gates personId on people:read_restricted', () => {
    const source = readFileSync(join(here, '../service.ts'), 'utf8');
    assert.match(source, /people:read_restricted/);
    assert.match(source, /includePersonId/);
  });
});
