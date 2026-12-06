import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Ctx } from '@/platform/auth';
import { assertCanPostAs, canPostAsChurchWide } from '../post-as.ts';

function ctxWith(permissions: string[], personId: string | null = null): Ctx {
  return {
    requestId: 'test',
    churchId: '01900000-0000-7000-8000-000000000099',
    actor: {
      userAccountId: '01900000-0000-7000-8000-000000000098',
      personId,
      authMode: 'session',
    },
    permissions: new Set(permissions),
    roles: [],
  } as unknown as Ctx;
}

describe('assertCanPostAs / canPostAsChurchWide', () => {
  it('church-wide publish may post as church (null)', async () => {
    await assert.doesNotReject(() =>
      assertCanPostAs(ctxWith(['pastoral_content:publish']), null),
    );
    assert.equal(canPostAsChurchWide(ctxWith(['pastoral_content:publish'])), true);
  });

  it('write permission may post as church (null)', async () => {
    await assert.doesNotReject(() =>
      assertCanPostAs(ctxWith(['pastoral_content:write']), null),
    );
  });

  it('read-only cannot post as church', async () => {
    await assert.rejects(() =>
      assertCanPostAs(ctxWith(['pastoral_content:read']), null),
    );
  });

  it('ministry leader without publish needs personId for unit posts', async () => {
    await assert.rejects(() =>
      assertCanPostAs(
        ctxWith(['pastoral_content:write'], null),
        '01900000-0000-7000-8000-000000000001',
      ),
    );
  });
});
