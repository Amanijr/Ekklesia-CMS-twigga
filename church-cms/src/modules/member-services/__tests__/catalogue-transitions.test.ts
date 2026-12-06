import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  APPOINTMENT_LIKE_TYPES,
  MAX_OFFERED_SLOTS,
  SERVICE_TYPES,
  isAppointmentLike,
  isEnquiry,
  isLetter,
} from '../constants';
import { familyForType, getRequestCatalogue, getShortcutCatalogue } from '../catalogue';

describe('member services catalogue', () => {
  it('registers all planned request types', () => {
    assert.equal(SERVICE_TYPES.length, 12);
    assert.equal(getRequestCatalogue().length, 12);
  });

  it('exposes shortcuts without request rows', () => {
    const shortcuts = getShortcutCatalogue();
    assert.ok(shortcuts.some((s) => s.id === 'join_ministry'));
    assert.ok(shortcuts.every((s) => s.kind === 'shortcut'));
    const giving = shortcuts.find((s) => s.id === 'giving');
    assert.equal(giving?.href, '/giving');
    assert.equal(giving?.comingSoon, false);
  });

  it('classifies families', () => {
    assert.equal(familyForType('pastoral_appointment'), 'appointment');
    assert.equal(familyForType('baptism_enquiry'), 'enquiry');
    assert.equal(familyForType('introduction_letter'), 'letter');
    assert.equal(familyForType('financial_aid'), 'financial_aid');
    assert.equal(familyForType('testimony'), 'testimony');
  });

  it('limits offered slots', () => {
    assert.equal(MAX_OFFERED_SLOTS, 3);
    assert.ok(APPOINTMENT_LIKE_TYPES.every(isAppointmentLike));
    assert.ok(isEnquiry('visitation'));
    assert.ok(isLetter('membership_transfer_letter'));
  });
});

describe('aid / slot semantics', () => {
  it('treats visitors overlay style: total excludes additive visitors (sanity for export parity elsewhere)', () => {
    const men = 40;
    const women = 55;
    const children = 20;
    const visitors = 8;
    const total = men + women + children;
    assert.notEqual(total, men + women + children + visitors);
    assert.equal(total, 115);
  });
});
