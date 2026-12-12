import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyAppPlane,
  isPlatformApiPath,
  planeAllowsPagePath,
} from '../../auth/app-plane.ts';

describe('production plane hosts', () => {
  it('does not treat the member host as platform or church admin', () => {
    assert.equal(classifyAppPlane('ekklessia.app'), 'member');
    assert.equal(planeAllowsPagePath('member', '/platform'), false);
    assert.equal(planeAllowsPagePath('member', '/admin'), false);
  });

  it('identifies platform APIs for host enforcement', () => {
    assert.equal(isPlatformApiPath('/api/v1/platform/me'), true);
    assert.equal(isPlatformApiPath('/api/v1/auth/me'), false);
    assert.equal(isPlatformApiPath('/api/v1/people'), false);
  });
});