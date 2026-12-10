import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';

import {
  createSendlyNotifyAdapter,
  normalizeSendlyRecipient,
} from '../sendly-adapter.ts';
import { verifySendlySignature } from '../sendly-webhook.ts';

describe('normalizeSendlyRecipient', () => {
  it('maps Tanzania local numbers to E.164', () => {
    assert.equal(normalizeSendlyRecipient('0700000001'), '+255700000001');
  });
});

describe('sendly adapter', () => {
  it('posts SMS with bearer auth and idempotency key', async () => {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url, init) => {
      calls.push({ url: String(url), init: init ?? {} });
      return new Response(JSON.stringify({ id: 'msg_01TEST' }), {
        status: 202,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const adapter = createSendlyNotifyAdapter({
        apiKey: 'test-key',
        senderId: 'EKKLESIA',
      });
      const result = await adapter.send({
        channel: 'sms',
        to: '0700000001',
        body: 'Hello',
        idempotencyKey: 'delivery-1',
      });
      assert.equal(result.ok, true);
      if (result.ok) assert.equal(result.providerRef, 'sendly:msg:msg_01TEST');
      assert.equal(calls.length, 1);
      assert.equal(calls[0]?.url, 'https://api.usesendly.cc/v1/messages');
      const headers = calls[0]?.init.headers as Record<string, string>;
      assert.equal(headers.authorization, 'Bearer test-key');
      assert.equal(headers['idempotency-key'], 'delivery-1');
      assert.deepEqual(JSON.parse(String(calls[0]?.init.body)), {
        channel: 'sms',
        to: '+255700000001',
        text: 'Hello',
        from: 'EKKLESIA',
      });
    } finally {
      globalThis.fetch = original;
    }
  });

  it('refuses WhatsApp on the Sendly SMS path', async () => {
    const adapter = createSendlyNotifyAdapter({ apiKey: 'test-key' });
    const result = await adapter.send({
      channel: 'whatsapp',
      to: '+255700000001',
      body: 'Hello',
      idempotencyKey: 'wa-1',
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.error, 'sendly_sms_only');
  });

  it('maps batch results in request order', async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          object: 'batch',
          data: [
            { id: 'msg_A' },
            { error: { code: 'invalid_number', message: 'bad', retryable: false } },
          ],
        }),
        { status: 202, headers: { 'content-type': 'application/json' } },
      )) as typeof fetch;

    try {
      const adapter = createSendlyNotifyAdapter({ apiKey: 'test-key' });
      const results = await adapter.sendBatch!([
        {
          channel: 'sms',
          to: '+255700000001',
          body: 'One',
          idempotencyKey: 'd1',
        },
        {
          channel: 'sms',
          to: '+255700000002',
          body: 'Two',
          idempotencyKey: 'd2',
        },
      ]);
      assert.equal(results[0]?.result.ok, true);
      assert.equal(results[1]?.result.ok, false);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe('sendly webhook signature', () => {
  it('accepts a valid Standard Webhooks signature', () => {
    const body = '{"type":"message.delivered","data":{"id":"msg_1"}}';
    const secretRaw = Buffer.from('super-secret-key').toString('base64');
    const secret = `whsec_${secretRaw}`;
    const id = 'msg_evt_1';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const expected =
      'v1,' +
      createHmac('sha256', Buffer.from(secretRaw, 'base64'))
        .update(`${id}.${timestamp}.${body}`)
        .digest('base64');
    assert.equal(
      verifySendlySignature(body, secret, {
        id,
        timestamp,
        signature: expected,
      }),
      true,
    );
  });

  it('rejects a bad signature', () => {
    assert.equal(
      verifySendlySignature('{}', 'whsec_abc', {
        id: 'id',
        timestamp: String(Math.floor(Date.now() / 1000)),
        signature: 'v1,nope',
      }),
      false,
    );
  });
});
