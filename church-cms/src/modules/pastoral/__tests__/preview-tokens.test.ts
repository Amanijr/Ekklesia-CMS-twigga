import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  evaluatePreviewTokenAccess,
  hashPreviewToken,
  isPreviewTokenExpired,
  previewTokensEqual,
} from '../preview-tokens.ts';

describe('preview token helpers', () => {
  it('hashes deterministically and compares safely', () => {
    const a = hashPreviewToken('preview-token-alpha');
    const b = hashPreviewToken('preview-token-alpha');
    const c = hashPreviewToken('preview-token-beta');
    assert.equal(a, b);
    assert.equal(previewTokensEqual(a, b), true);
    assert.equal(previewTokensEqual(a, c), false);
    assert.notEqual(a, 'preview-token-alpha');
  });

  it('detects expiry', () => {
    const past = new Date(Date.now() - 60_000);
    const future = new Date(Date.now() + 60_000);
    assert.equal(isPreviewTokenExpired(past), true);
    assert.equal(isPreviewTokenExpired(future), false);
  });

  it('rejects wrong church as forbidden', () => {
    const hash = hashPreviewToken('tok');
    const access = evaluatePreviewTokenAccess({
      row: {
        churchId: 'church-a',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        tokenHash: hash,
      },
      expectedHash: hash,
      ctxChurchId: 'church-b',
    });
    assert.equal(access, 'forbidden');
  });

  it('rejects revoked and expired as not_found', () => {
    const hash = hashPreviewToken('tok');
    assert.equal(
      evaluatePreviewTokenAccess({
        row: {
          churchId: 'church-a',
          revokedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
          tokenHash: hash,
        },
        expectedHash: hash,
        ctxChurchId: 'church-a',
      }),
      'not_found',
    );
    assert.equal(
      evaluatePreviewTokenAccess({
        row: {
          churchId: 'church-a',
          revokedAt: null,
          expiresAt: new Date(Date.now() - 60_000),
          tokenHash: hash,
        },
        expectedHash: hash,
        ctxChurchId: 'church-a',
      }),
      'not_found',
    );
  });

  it('allows valid same-church token', () => {
    const hash = hashPreviewToken('tok');
    assert.equal(
      evaluatePreviewTokenAccess({
        row: {
          churchId: 'church-a',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          tokenHash: hash,
        },
        expectedHash: hash,
        ctxChurchId: 'church-a',
      }),
      'ok',
    );
  });
});
