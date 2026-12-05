import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  deepMergeSettings,
  normalizeLogoKeys,
  resolveChurchSettings,
  validateChurchSettingsDocument,
} from '../settings-schema.ts';

describe('resolveChurchSettings', () => {
  it('applies defaults when empty', () => {
    const resolved = resolveChurchSettings({});
    assert.equal(resolved.branding.productName, 'Ekklesia');
    assert.equal(resolved.modules.finance, true);
    assert.equal(resolved.workflows.announcementDualControl, true);
  });

  it('prefers branding.logoMediaId over flat key', () => {
    const resolved = resolveChurchSettings({
      logoMediaId: '00000000-0000-4000-8000-000000000001',
      branding: { logoMediaId: '00000000-0000-4000-8000-000000000002' },
    });
    assert.equal(
      resolved.branding.logoMediaId,
      '00000000-0000-4000-8000-000000000002',
    );
  });
});

describe('validateChurchSettingsDocument', () => {
  it('rejects invalid branding productName type', () => {
    const errors = validateChurchSettingsDocument({
      branding: { productName: 12 },
    });
    assert.ok(errors.length > 0);
  });

  it('accepts valid namespaces', () => {
    const errors = validateChurchSettingsDocument({
      branding: { productName: 'CrossLife', primaryColor: '#1B3A4B' },
      modules: { finance: false },
      identity: { motto: 'Raising Sons, Revealing Christ' },
      location: { country: 'Tanzania', city: 'Dar es Salaam' },
      presence: { website: 'https://www.crosslife.live' },
    });
    assert.equal(errors.length, 0);
  });

  it('resolves identity and location defaults as null', () => {
    const resolved = resolveChurchSettings({});
    assert.equal(resolved.identity.motto, null);
    assert.equal(resolved.location.country, null);
    assert.equal(resolved.presence.website, null);
    assert.equal(resolved.branding.primaryColor, null);
  });

  it('defaults finance approval caps to null (always dual-control)', () => {
    const resolved = resolveChurchSettings({});
    assert.equal(resolved.thresholds.expenseAutoApproveMaxMinor, null);
    assert.equal(resolved.thresholds.budgetAutoApproveMaxMinor, null);
  });

  it('keeps explicit null approval caps (not overridden by defaults)', () => {
    const resolved = resolveChurchSettings({
      thresholds: {
        expenseAutoApproveMaxMinor: null,
        budgetAutoApproveMaxMinor: null,
      },
    });
    assert.equal(resolved.thresholds.expenseAutoApproveMaxMinor, null);
    assert.equal(resolved.thresholds.budgetAutoApproveMaxMinor, null);
  });

  it('resolves expense and budget auto-approve caps', () => {
    const resolved = resolveChurchSettings({
      thresholds: {
        expenseAutoApproveMaxMinor: 5_000_000,
        budgetAutoApproveMaxMinor: 100_000_000,
      },
    });
    assert.equal(resolved.thresholds.expenseAutoApproveMaxMinor, 5_000_000);
    assert.equal(resolved.thresholds.budgetAutoApproveMaxMinor, 100_000_000);
  });
});

describe('validateChurchSettingsDocument thresholds', () => {
  it('accepts approval amount caps', () => {
    const errors = validateChurchSettingsDocument({
      thresholds: {
        expenseAutoApproveMaxMinor: 10_000,
        budgetAutoApproveMaxMinor: null,
      },
    });
    assert.equal(errors.length, 0);
  });

  it('rejects negative approval caps', () => {
    const errors = validateChurchSettingsDocument({
      thresholds: { expenseAutoApproveMaxMinor: -1 },
    });
    assert.ok(errors.length > 0);
  });
});

describe('memberPosts settings', () => {
  it('defaults member posts to disabled', () => {
    const resolved = resolveChurchSettings({});
    assert.equal(resolved.memberPosts.enabled, false);
    assert.equal(resolved.memberPosts.dailyLimit, 3);
    assert.equal(resolved.memberPosts.holdLinks, true);
  });
});

describe('deepMergeSettings', () => {
  it('merges nested objects and deletes nulls', () => {
    const merged = deepMergeSettings(
      { branding: { productName: 'A', logoMediaId: 'x' }, modules: { finance: true } },
      { branding: { productName: 'B' }, modules: { finance: null } },
    );
    assert.deepEqual(merged.branding, { productName: 'B', logoMediaId: 'x' });
    assert.deepEqual(merged.modules, {});
  });

  it('clears coverMediaId when patched to null', () => {
    const merged = deepMergeSettings(
      {
        branding: {
          productName: 'CrossLife',
          coverMediaId: '00000000-0000-4000-8000-000000000099',
        },
      },
      { branding: { coverMediaId: null } },
    );
    assert.deepEqual(merged.branding, { productName: 'CrossLife' });
    assert.equal(resolveChurchSettings(merged).branding.coverMediaId, null);
  });
});

describe('normalizeLogoKeys', () => {
  it('prefers branding.logoMediaId over a stale flat key', () => {
    const normalized = normalizeLogoKeys({
      logoMediaId: '00000000-0000-4000-8000-000000000001',
      branding: {
        productName: 'CrossLife',
        logoMediaId: '00000000-0000-4000-8000-000000000002',
      },
    });
    assert.equal(
      (normalized.branding as { logoMediaId: string }).logoMediaId,
      '00000000-0000-4000-8000-000000000002',
    );
    assert.equal(
      normalized.logoMediaId,
      '00000000-0000-4000-8000-000000000002',
    );
  });

  it('does not resurrect a logo from a stale flat key after branding clear', () => {
    const merged = deepMergeSettings(
      {
        logoMediaId: '00000000-0000-4000-8000-000000000001',
        branding: {
          productName: 'CrossLife',
          logoMediaId: '00000000-0000-4000-8000-000000000001',
        },
      },
      { branding: { logoMediaId: null } },
    );
    const { logoMediaId: _cleared, ...withoutFlat } = merged;
    const normalized = normalizeLogoKeys(withoutFlat);
    assert.equal(
      (normalized.branding as { logoMediaId?: string } | undefined)
        ?.logoMediaId,
      undefined,
    );
    assert.equal(normalized.logoMediaId, undefined);
    assert.equal(resolveChurchSettings(normalized).branding.logoMediaId, null);
  });
});
