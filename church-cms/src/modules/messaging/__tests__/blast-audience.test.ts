import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

type Candidate = {
  personId: string;
  toAddress: string;
  emailAddress: string;
  smsOptIn: boolean | null;
  whatsappOptIn: boolean | null;
  emailOptIn: boolean | null;
};

function selectRecipients(
  channel: 'sms' | 'whatsapp' | 'email' | 'in_app',
  candidates: Candidate[],
) {
  let skippedNoContact = 0;
  let skippedOptOut = 0;
  const recipients: { personId: string; toAddress: string }[] = [];
  for (const c of candidates) {
    const optedIn =
      channel === 'sms'
        ? c.smsOptIn !== false
        : channel === 'whatsapp'
          ? c.whatsappOptIn !== false
          : channel === 'email'
            ? c.emailOptIn !== false
            : true;
    if (!optedIn) {
      skippedOptOut += 1;
      continue;
    }
    const toAddress = channel === 'email' ? c.emailAddress || '' : c.toAddress;
    if (!toAddress) {
      skippedNoContact += 1;
      continue;
    }
    recipients.push({ personId: c.personId, toAddress });
  }
  return { recipients, skippedNoContact, skippedOptOut };
}

describe('leadership blast recipient filter', () => {
  const people: Candidate[] = [
    {
      personId: 'a',
      toAddress: '+255700000001',
      emailAddress: 'a@example.com',
      smsOptIn: true,
      whatsappOptIn: true,
      emailOptIn: true,
    },
    {
      personId: 'b',
      toAddress: '+255700000002',
      emailAddress: 'b@example.com',
      smsOptIn: false,
      whatsappOptIn: true,
      emailOptIn: true,
    },
    {
      personId: 'c',
      toAddress: '',
      emailAddress: '',
      smsOptIn: true,
      whatsappOptIn: true,
      emailOptIn: true,
    },
    {
      personId: 'd',
      toAddress: '+255700000004',
      emailAddress: 'd@example.com',
      smsOptIn: null,
      whatsappOptIn: null,
      emailOptIn: null,
    },
  ];

  it('includes sms opt-in and default-null, skips opt-out and no phone', () => {
    const result = selectRecipients('sms', people);
    assert.equal(result.recipients.length, 2);
    assert.deepEqual(
      result.recipients.map((r) => r.personId).sort(),
      ['a', 'd'],
    );
    assert.equal(result.skippedOptOut, 1);
    assert.equal(result.skippedNoContact, 1);
  });

  it('filters whatsapp opt-out separately', () => {
    const result = selectRecipients('whatsapp', [
      ...people,
      {
        personId: 'e',
        toAddress: '+255700000005',
        emailAddress: 'e@example.com',
        smsOptIn: true,
        whatsappOptIn: false,
        emailOptIn: true,
      },
    ]);
    assert.ok(result.recipients.every((r) => r.personId !== 'e'));
    assert.ok(result.skippedOptOut >= 1);
  });

  it('honors emailOptIn and uses emailAddress', () => {
    const result = selectRecipients('email', [
      ...people,
      {
        personId: 'f',
        toAddress: '+255700000006',
        emailAddress: 'f@example.com',
        smsOptIn: true,
        whatsappOptIn: true,
        emailOptIn: false,
      },
    ]);
    assert.ok(result.recipients.every((r) => r.personId !== 'f'));
    assert.ok(result.recipients.every((r) => r.toAddress.includes('@')));
    assert.deepEqual(
      result.recipients.map((r) => r.personId).sort(),
      ['a', 'b', 'd'],
    );
    assert.equal(result.skippedOptOut, 1);
    assert.equal(result.skippedNoContact, 1);
  });
});
