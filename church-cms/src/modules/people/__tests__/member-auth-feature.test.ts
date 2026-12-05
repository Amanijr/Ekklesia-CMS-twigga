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

  it('migration 0030 adds recovery, invites, onboarding column', () => {
    const sql = fs.readFileSync(
      path.join(root, '../drizzle/0030_member_auth_onboarding.sql'),
      'utf8',
    );
    assert.match(sql, /pin_recovery_tokens/);
    assert.match(sql, /member_invites/);
    assert.match(sql, /onboarding_completed_at/);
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
