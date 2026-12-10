import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { toFinancialQueryResponse, toPrivateOfferingNoteResponse } from '../mappers.ts';
import { buildStatementLines } from '../statement-calc.ts';

const here = dirname(fileURLToPath(import.meta.url));

describe('giving privacy invariants', () => {
  it('private note DTO is marked private and has no ledger fields', () => {
    const dto = toPrivateOfferingNoteResponse({
      id: '11111111-1111-4111-8111-111111111111',
      churchId: '22222222-2222-4222-8222-222222222222',
      personId: '33333333-3333-4333-8333-333333333333',
      serviceDate: '2026-03-01',
      serviceLabel: 'First',
      amountMinor: 5000,
      currency: 'TZS',
      note: 'private',
      createdAt: new Date('2026-03-01T10:00:00Z'),
      updatedAt: new Date('2026-03-01T10:00:00Z'),
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
    } as never);
    assert.equal(dto.kind, 'private_personal_record');
    assert.equal('journalId' in dto, false);
    assert.equal('personId' in dto, false);
    assert.equal('churchId' in dto, false);
  });

  it('statement lines never invent private notes or pending partnership payments', () => {
    const lines = buildStatementLines({
      periodFrom: '2026-01-01',
      periodTo: '2026-12-31',
      offerings: [
        {
          id: 'o1',
          serviceDate: '2026-02-01',
          amountMinor: 1000,
          currency: 'TZS',
          categoryCode: 'TITHE',
          categoryName: 'Tithes',
        },
      ],
      partnershipContributions: [],
    });
    assert.equal(lines.length, 1);
    assert.equal(lines[0]?.sourceType, 'offering');
    assert.ok(lines.every((l) => l.sourceType !== 'private_note'));
  });

  it('member financial query DTO omits resolver user id', () => {
    const dto = toFinancialQueryResponse({
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      churchId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
      personId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      category: 'incorrect_amount',
      subjectType: 'offering',
      subjectId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
      message: 'Amount looks wrong',
      status: 'resolved',
      resolutionNote: 'Matches bank',
      resolvedAt: new Date('2026-04-01T12:00:00Z'),
      resolvedBy: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      createdAt: new Date('2026-03-01T12:00:00Z'),
      updatedAt: new Date('2026-04-01T12:00:00Z'),
      createdBy: null,
      updatedBy: null,
      deletedAt: null,
    } as never);
    assert.equal(dto.status, 'resolved');
    assert.equal('resolvedBy' in dto, false);
    assert.equal('personId' in dto, false);
    assert.equal('churchId' in dto, false);
  });

  it('private-note and statement services stay self-scoped (session person)', () => {
    const privateService = readFileSync(join(here, '../service.ts'), 'utf8');
    assert.match(privateService, /assertMemberPerson|resolveMemberPersonId/);
    assert.match(privateService, /giving\.private_note/);
    assert.doesNotMatch(privateService, /body\.personId/);

    const statementsRepo = readFileSync(
      join(here, '../statements-repository.ts'),
      'utf8',
    );
    assert.match(statementsRepo, /listGivingStatementsForPersonTwigga\(ctx, personId/);
    const statementsTwigga = readFileSync(
      join(here, '../repository-twigga.ts'),
      'utf8',
    );
    assert.match(statementsTwigga, /statementsPath\(ctx\.churchId\)/);
    assert.match(statementsTwigga, /personId/);
  });

  it('finance decide does not mutate offerings or journals', () => {
    const service = readFileSync(join(here, '../service.ts'), 'utf8');
    const decideStart = service.indexOf('export async function decideFinancialQuery');
    assert.ok(decideStart >= 0);
    const decideBlock = service.slice(decideStart, decideStart + 1800);
    assert.doesNotMatch(decideBlock, /offerings/);
    assert.doesNotMatch(decideBlock, /insertJournal|markJournalPosted/);
  });

  it('partnership contribution export omits person_id (static contract)', () => {
    const exportService = readFileSync(
      join(here, '../../exports/service.ts'),
      'utf8',
    );
    assert.match(exportService, /finance_partnership_contributions/);
    assert.match(exportService, /person_id is never exported for partnership/);
    const repo = readFileSync(join(here, '../../exports/repository.ts'), 'utf8');
    const fnStart = repo.indexOf(
      'export async function exportFinancePartnershipContributionRows',
    );
    assert.ok(fnStart >= 0);
    const fnBlock = repo.slice(fnStart, fnStart + 1200);
    assert.doesNotMatch(fnBlock, /personId:/);
  });
});
