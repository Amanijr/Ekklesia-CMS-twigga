import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  TWIGGA_CMS_SESSION_COOKIE,
  twiggaCmsSessionClearCookieHeader,
  twiggaCmsSessionSetCookieHeader,
} from '../twigga-cms-session.ts';

describe('session cookie headers', () => {
  it('is HTTP-only with SameSite=Lax', () => {
    const header = twiggaCmsSessionSetCookieHeader('tok');
    assert.match(header, new RegExp(`^${TWIGGA_CMS_SESSION_COOKIE}=`));
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    assert.match(header, /Path=\//);
  });

  it('clear cookie uses the same name and Path', () => {
    const header = twiggaCmsSessionClearCookieHeader();
    assert.match(header, new RegExp(`^${TWIGGA_CMS_SESSION_COOKIE}=`));
    assert.match(header, /Max-Age=0/);
    assert.match(header, /Path=\//);
  });
});