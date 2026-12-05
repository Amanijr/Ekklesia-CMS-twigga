import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('Feature 02 profile surfaces', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const srcRoot = path.join(here, '../../..');

  it('exposes change-PIN, sessions, and affiliations routes', () => {
    assert.ok(
      fs.existsSync(path.join(srcRoot, 'app/api/v1/auth/change-pin/route.ts')),
    );
    assert.ok(
      fs.existsSync(path.join(srcRoot, 'app/api/v1/auth/sessions/route.ts')),
    );
    assert.ok(
      fs.existsSync(
        path.join(srcRoot, 'app/api/v1/auth/sessions/[id]/route.ts'),
      ),
    );
    assert.ok(
      fs.existsSync(
        path.join(srcRoot, 'app/api/v1/people/me/affiliations/route.ts'),
      ),
    );
  });

  it('allows member person_photo uploads via preferences:self', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'modules/media/policies.ts'),
      'utf8',
    );
    assert.match(source, /person_photo/);
    assert.match(source, /preferences:self/);
  });

  it('getMyMembership does not require memberships:read', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'modules/membership/service.ts'),
      'utf8',
    );
    const fn = source.slice(source.indexOf('export async function getMyMembership'));
    const end = fn.indexOf('export async function', 1);
    const body = end === -1 ? fn : fn.slice(0, end);
    assert.doesNotMatch(body, /assertCanReadMemberships/);
    assert.match(body, /findPersonIdForUser/);
  });

  it('profile client wires photo upload, change PIN, and sessions', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'app/(member)/profile/profile-client.tsx'),
      'utf8',
    );
    assert.match(source, /person_photo/);
    assert.match(source, /\/api\/v1\/auth\/change-pin/);
    assert.match(source, /\/api\/v1\/auth\/sessions/);
    assert.match(source, /\/api\/v1\/people\/me\/affiliations/);
    assert.match(source, /syncLocaleCookie/);
  });

  it('retires previous person photo on replace/remove', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'modules/people/service.ts'),
      'utf8',
    );
    assert.match(source, /retireMediaAsset/);
    assert.match(source, /maybeRetirePreviousPhoto/);
  });

  it('notifications surface includes emailOptIn', () => {
    const source = fs.readFileSync(
      path.join(srcRoot, 'app/(member)/notifications/notifications-client.tsx'),
      'utf8',
    );
    assert.match(source, /emailOptIn/);
  });
});
