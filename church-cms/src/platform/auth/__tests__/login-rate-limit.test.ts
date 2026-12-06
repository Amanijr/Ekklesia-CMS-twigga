import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';

import { AppError } from '../../errors/app-error.ts';
import {
  LOGIN_RATE_MAX_FAILURES,
  assertLoginNotRateLimited,
  clearLoginFailures,
  clientIpFromRequest,
  loginRateLimitKey,
  recordLoginFailure,
  resetLoginRateLimitForTests,
} from '../login-rate-limit.ts';

describe('login rate limit', () => {
  beforeEach(() => {
    resetLoginRateLimitForTests();
  });

  it('builds a stable key from phone and IP', () => {
    assert.equal(
      loginRateLimitKey({
        phoneE164: '+255712345678',
        clientIp: '1.2.3.4',
      }),
      '+255712345678|1.2.3.4',
    );
  });

  it('prefers email lowercased when phone absent', () => {
    assert.equal(
      loginRateLimitKey({
        email: 'Member@Example.Test',
        clientIp: '10.0.0.1',
      }),
      'member@example.test|10.0.0.1',
    );
  });

  it('reads first x-forwarded-for hop', () => {
    const request = new Request('http://localhost/api/v1/auth/login', {
      headers: { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' },
    });
    assert.equal(clientIpFromRequest(request), '9.9.9.9');
  });

  it('allows attempts under the threshold', () => {
    const key = 'user|ip';
    for (let i = 0; i < LOGIN_RATE_MAX_FAILURES - 1; i += 1) {
      assertLoginNotRateLimited(key);
      recordLoginFailure(key);
    }
    assert.doesNotThrow(() => assertLoginNotRateLimited(key));
  });

  it('locks after max failures and clears on success path', () => {
    const key = 'locked|ip';
    for (let i = 0; i < LOGIN_RATE_MAX_FAILURES; i += 1) {
      recordLoginFailure(key);
    }
    assert.throws(
      () => assertLoginNotRateLimited(key),
      (err: unknown) =>
        err instanceof AppError &&
        err.code === 'rate_limited' &&
        err.status === 429,
    );

    clearLoginFailures(key);
    assert.doesNotThrow(() => assertLoginNotRateLimited(key));
  });
});
