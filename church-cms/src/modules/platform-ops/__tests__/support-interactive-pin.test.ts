import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { AppError } from '@/platform/errors/app-error.ts';
import type { PlatformCtx } from '@/platform/auth';
import { enterTenantBodySchema } from '../schemas.ts';
import {
  enterTenantSupportBodySchema,
  startSupportSessionBodySchema,
} from '../support-schemas.ts';
import { authorizeInteractiveSupportPin } from '../support-interactive-pin.ts';

const CASE_ID = 'cccccccc-dddd-4eee-8fff-000000000000';
const CHURCH = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const REASON = 'Investigating failed notify delivery';

function platformCtx(): PlatformCtx {
  return {
    actor: { userAccountId: 'op-1' },
    requestId: 'req-1',
    locale: 'en',
    platformPermissions: new Set(['platform:impersonate_tenant']),
    isPlatformOperator: true,
  };
}

describe('interactive support PIN schemas', () => {
  it('rejects interactive enter without PIN', () => {
    assert.equal(
      enterTenantBodySchema.safeParse({
        reason: REASON,
        caseId: CASE_ID,
        accessLevel: 'interactive',
      }).success,
      false,
    );
    assert.equal(
      enterTenantSupportBodySchema.safeParse({
        reason: REASON,
        caseId: CASE_ID,
        accessLevel: 'interactive',
      }).success,
      false,
    );
  });

  it('rejects interactive start-session without PIN', () => {
    assert.equal(
      startSupportSessionBodySchema.safeParse({
        churchId: CHURCH,
        purpose: REASON,
        caseId: CASE_ID,
        accessLevel: 'interactive',
      }).success,
      false,
    );
  });

  it('rejects interactive access with an invalid PIN format', () => {
    assert.equal(
      enterTenantBodySchema.safeParse({
        reason: REASON,
        caseId: CASE_ID,
        accessLevel: 'interactive',
        pin: '12',
      }).success,
      false,
    );
  });

  it('accepts interactive access with a well-formed PIN', () => {
    const parsed = enterTenantBodySchema.parse({
      reason: REASON,
      caseId: CASE_ID,
      accessLevel: 'interactive',
      pin: '123456',
    });
    assert.equal(parsed.pin, '123456');
  });

  it('accepts read-only access without PIN', () => {
    const enter = enterTenantBodySchema.parse({
      reason: REASON,
      caseId: CASE_ID,
    });
    assert.equal(enter.accessLevel, 'read');
    assert.equal(enter.pin, undefined);
    const start = startSupportSessionBodySchema.parse({
      churchId: CHURCH,
      purpose: REASON,
      caseId: CASE_ID,
    });
    assert.equal(start.accessLevel, 'read');
  });
});

describe('authorizeInteractiveSupportPin', () => {
  it('does not confirm PIN for read access', async () => {
    let called = false;
    const result = await authorizeInteractiveSupportPin(
      platformCtx(),
      'read',
      undefined,
      async () => {
        called = true;
        return { confirmed: true as const };
      },
    );
    assert.equal(result.confirmed, false);
    assert.equal(called, false);
  });

  it('rejects missing PIN before confirmation', async () => {
    let called = false;
    await assert.rejects(
      () =>
        authorizeInteractiveSupportPin(platformCtx(), 'interactive', undefined, async () => {
          called = true;
          return { confirmed: true as const };
        }),
      (err: unknown) =>
        err instanceof AppError &&
        err.status === 422 &&
        called === false,
    );
  });

  it('rejects invalid PIN format before confirmation', async () => {
    let called = false;
    await assert.rejects(
      () =>
        authorizeInteractiveSupportPin(platformCtx(), 'interactive', 'abc', async () => {
          called = true;
          return { confirmed: true as const };
        }),
      (err: unknown) => err instanceof AppError && err.status === 422 && !called,
    );
  });

  it('rejects when confirmOperatorPin fails and does not report success', async () => {
    await assert.rejects(
      () =>
        authorizeInteractiveSupportPin(
          platformCtx(),
          'interactive',
          '123456',
          async () => {
            throw new AppError({
              code: 'forbidden',
              status: 403,
              title: 'Forbidden',
              detail: 'PIN confirmation failed.',
            });
          },
        ),
      (err: unknown) => err instanceof AppError && err.status === 403,
    );
  });

  it('succeeds when confirmOperatorPin accepts the PIN', async () => {
    const result = await authorizeInteractiveSupportPin(
      platformCtx(),
      'interactive',
      '123456',
      async (_ctx, body) => {
        assert.equal(body.pin, '123456');
        return { confirmed: true as const };
      },
    );
    assert.equal(result.confirmed, true);
  });
});
