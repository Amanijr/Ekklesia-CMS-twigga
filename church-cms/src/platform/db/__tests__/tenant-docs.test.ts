import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '../../errors/app-error.ts';
import {
  assertTenantDoc,
  churchCollection,
  docChurchId,
} from '../tenant-docs.ts';

describe('tenant-docs', () => {
  it('builds churches/{churchId}/{collection} paths', () => {
    assert.equal(
      churchCollection(
        '11111111-1111-1111-1111-111111111111',
        'media_upload_sessions',
      ),
      'churches/11111111-1111-1111-1111-111111111111/media_upload_sessions',
    );
  });

  it('strips path traversal from segments', () => {
    assert.equal(
      churchCollection('../evil', '../sessions'),
      'churches/evil/sessions',
    );
  });

  it('assertTenantDoc 404s on missing or cross-church docs', () => {
    const ctx = {
      churchId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    } as Parameters<typeof assertTenantDoc>[0];

    assert.throws(
      () => assertTenantDoc(ctx, null),
      (err: unknown) => err instanceof AppError && err.status === 404,
    );
    assert.throws(
      () =>
        assertTenantDoc(ctx, {
          churchId: 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
        }),
      (err: unknown) => err instanceof AppError && err.status === 404,
    );
    assert.doesNotThrow(() =>
      assertTenantDoc(ctx, {
        churchId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      }),
    );
  });

  it('reads churchId from fields', () => {
    assert.equal(docChurchId({ churchId: 'x' }), 'x');
    assert.equal(docChurchId({}), null);
  });
});
