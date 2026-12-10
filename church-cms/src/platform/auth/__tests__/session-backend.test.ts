import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { resetEnvCache } from '../../config/env.ts';
import {
  getSessionBackend,
  setSessionBackendForTests,
  type RawAuthSession,
  type SessionBackend,
} from '../session-backend.ts';

describe('getSessionBackend', () => {
  afterEach(() => {
    setSessionBackendForTests(null);
    resetEnvCache();
    delete process.env.AUTH_PROVIDER;
  });

  it('honours test override', async () => {
    const expected: RawAuthSession = {
      userAccountId: '00000000-0000-0000-0000-000000000001',
      activeChurchId: '00000000-0000-0000-0000-000000000002',
      twoFactorEnabled: false,
    };
    const fake: SessionBackend = {
      async getRawSession() {
        return expected;
      },
    };
    setSessionBackendForTests(fake);
    const raw = await getSessionBackend().getRawSession(
      new Request('http://localhost/'),
    );
    assert.deepEqual(raw, expected);
  });

  it('defaults to the Twigga session backend when AUTH_PROVIDER unset', async () => {
    delete process.env.AUTH_PROVIDER;
    resetEnvCache();
    const raw = await getSessionBackend().getRawSession(
      new Request('http://localhost/'),
    );
    assert.equal(raw, null);
  });
});
