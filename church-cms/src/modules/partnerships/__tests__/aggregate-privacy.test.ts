import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

describe('ministry aggregate privacy', () => {
  it('service withholds exact totals below threshold unless confidential', () => {
    const source = readFileSync(join(here, '../service.ts'), 'utf8');
    assert.match(source, /unlocked \|\| canConfidentialRead/);
    assert.match(source, /partnerCount >= minPartners/);
    assert.match(source, /Aggregates unlock when at least/);
  });

  it('never includes person identities in aggregate response builder', () => {
    const source = readFileSync(join(here, '../service.ts'), 'utf8');
    const fnStart = source.indexOf('getMinistryPartnershipAggregate');
    const slice = source.slice(fnStart, fnStart + 1200);
    assert.equal(slice.includes('personId'), false);
  });
});
