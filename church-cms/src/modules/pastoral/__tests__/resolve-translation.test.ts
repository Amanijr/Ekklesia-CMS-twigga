import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolvePastoralLocalizedFields } from '../resolve-translation.ts';

const primary = {
  title: 'Sunday hope',
  summary: 'EN summary',
  body: 'EN body',
  verseText: null as string | null,
  primaryLanguage: 'en' as const,
};

const sw = {
  language: 'sw' as const,
  title: 'Tumaini la Jumapili',
  summary: 'Muhtasari',
  body: 'Mwili',
  verseText: null as string | null,
};

describe('resolvePastoralLocalizedFields', () => {
  it('returns primary for en viewer even when sw exists', () => {
    const out = resolvePastoralLocalizedFields(primary, sw, 'en');
    assert.equal(out.title, 'Sunday hope');
    assert.equal(out.resolvedLanguage, 'en');
  });

  it('returns sw for sw viewer when translation present', () => {
    const out = resolvePastoralLocalizedFields(primary, sw, 'sw');
    assert.equal(out.title, 'Tumaini la Jumapili');
    assert.equal(out.summary, 'Muhtasari');
    assert.equal(out.resolvedLanguage, 'sw');
  });

  it('falls back to primary when sw viewer has no translation', () => {
    const out = resolvePastoralLocalizedFields(primary, null, 'sw');
    assert.equal(out.title, 'Sunday hope');
    assert.equal(out.resolvedLanguage, 'en');
  });
});
