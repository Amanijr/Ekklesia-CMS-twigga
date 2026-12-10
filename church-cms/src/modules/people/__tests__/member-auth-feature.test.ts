import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

describe('Feature 01 member auth surfaces', () => {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.join(here, '../../..');

  it('ships pin recovery and member invite public routes', () => {
    assert.ok(
      fs.existsSync(
        path.join(root, 'app/api/v1/public/pin-recovery/request/route.ts'),
      ),
    );
    assert.ok(
      fs.existsSync(
        path.join(root, 'app/api/v1/public/pin-recovery/confirm/route.ts'),
      ),
    );
    assert.ok(
      fs.existsSync(
        path.join(root, 'app/api/v1/public/member-invites/accept/route.ts'),
      ),
    );
    assert.ok(
      fs.existsSync(path.join(root, 'app/api/v1/onboarding/route.ts')),
    );
  });

  it('ships auth + onboarding screens', () => {
    assert.ok(fs.existsSync(path.join(root, 'app/(auth)/forgot-pin/page.tsx')));
    assert.ok(fs.existsSync(path.join(root, 'app/(auth)/reset-pin/page.tsx')));
    assert.ok(fs.existsSync(path.join(root, 'app/(auth)/activate/page.tsx')));
    assert.ok(
      fs.existsSync(path.join(root, 'app/(member)/onboarding/page.tsx')),
    );
  });

  it('stores recovery tokens, member invites, and onboarding completion', () => {
    const recovery = fs.readFileSync(
      path.join(root, 'platform/auth/pin-recovery-twigga.ts'),
      'utf8',
    );
    const invites = fs.readFileSync(
      path.join(root, 'modules/people/member-invites-twigga.ts'),
      'utf8',
    );
    const orgUsers = fs.readFileSync(
      path.join(root, 'modules/people/organisation-users-twigga.ts'),
      'utf8',
    );
    assert.match(recovery, /pin_recovery/);
    assert.match(invites, /member_invites/);
    assert.match(orgUsers, /onboardingCompletedAt/);
  });

  it('post-auth routes incomplete onboarding to /onboarding', () => {
    const source = fs.readFileSync(
      path.join(root, 'app/_ekklesia/session/post-auth.ts'),
      'utf8',
    );
    assert.match(source, /onboardingCompleted/);
    assert.match(source, /\/onboarding/);
  });
});
