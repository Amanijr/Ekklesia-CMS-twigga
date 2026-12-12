import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { Ctx } from '@/platform/auth';
import { assertCanReadMedia, assertCanUploadMedia } from '../policies';

const member: Ctx = {
  actor: { userAccountId: 'demo-user', personId: 'demo-person' },
  churchId: 'demo-church',
  requestId: 'test',
  locale: 'en',
  permissions: new Set(['preferences:self']),
  scopesByPermission: new Map([['preferences:self', [{ type: 'self' }]]]),
};

it('allows a member to upload profile and post images with self scope', () => {
  assert.doesNotThrow(() => assertCanUploadMedia(member, 'person_photo'));
  assert.doesNotThrow(() => assertCanUploadMedia(member, 'member_post_image'));
  assert.doesNotThrow(() => assertCanReadMedia(member));
});

it('keeps administrative uploads restricted for members', () => {
  assert.throws(() => assertCanUploadMedia(member, 'event_poster'));
  assert.throws(() => assertCanUploadMedia(member, 'finance_attachment'));
});

it('rejects self-scoped media access without a linked person', () => {
  const unlinked = { ...member, actor: { userAccountId: 'demo-user' } };
  assert.throws(() => assertCanUploadMedia(unlinked, 'person_photo'));
  assert.throws(() => assertCanReadMedia(unlinked));
});
