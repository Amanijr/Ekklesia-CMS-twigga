import { z } from 'zod';
import { getEnv } from '@/platform/config';
import {
  sendlyErrorFromEvent,
  sendlyMessageIdFromEvent,
  verifySendlySignature,
} from '@/platform/notify/sendly-webhook';
import { resolveRequestId, REQUEST_ID_HEADER, toProblemResponse } from '@/platform/http';
import { unauthorized, validationFailed } from '@/platform/errors';
import { applySendlyWebhookEvent } from '@/modules/messaging';
import { recordAndProcessIncomingWebhook } from '@/modules/platform-ops/integrations-service';

/**
 * Sendly SMS / email / Verify webhooks (Standard Webhooks signatures).
 * Register `https://<host>/api/v1/webhooks/sendly` on the Sendly Developers page.
 * @see https://docs.usesendly.cc/sms/delivery
 */
export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const env = getEnv();
    const secret = env.SENDLY_WEBHOOK_SECRET ?? env.NOTIFY_WEBHOOK_SECRET;
    const raw = await request.text();

    if (secret) {
      const ok = verifySendlySignature(raw, secret, {
        id: request.headers.get('webhook-id') ?? '',
        timestamp: request.headers.get('webhook-timestamp') ?? '',
        signature: request.headers.get('webhook-signature') ?? '',
      });
      if (!ok) throw unauthorized('Invalid Sendly webhook signature');
    } else if (env.NODE_ENV === 'production') {
      throw unauthorized('SENDLY_WEBHOOK_SECRET required in production');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw validationFailed([
        { field: 'body', code: 'invalid_json', message: 'Body must be JSON' },
      ]);
    }

    const envelope = sendlyEnvelopeSchema.safeParse(parsed);
    if (!envelope.success) {
      throw validationFailed(
        envelope.error.issues.map((i) => ({
          field: i.path.join('.') || 'body',
          code: 'invalid',
          message: i.message,
        })),
      );
    }

    const eventId =
      request.headers.get('webhook-id') ??
      `${envelope.data.type}:${envelope.data.timestamp ?? 'event'}`;

    const recorded = await recordAndProcessIncomingWebhook({
      integrationCode: 'notify.sendly',
      eventType: envelope.data.type,
      correlationId: requestId,
      idempotencyKey: `sendly:${eventId}`,
      payload: envelope.data,
      process: async () => {
        const result = await applySendlyWebhookEvent({
          type: envelope.data.type,
          messageId: sendlyMessageIdFromEvent(envelope.data.data),
          error: sendlyErrorFromEvent(envelope.data.data),
        });
        return { result };
      },
    });

    return Response.json(
      {
        data: {
          accepted: true,
          eventId,
          platformEventId: recorded.eventId,
          replayed: recorded.replayed,
        },
      },
      { status: 200, headers: { [REQUEST_ID_HEADER]: requestId } },
    );
  } catch (error) {
    return toProblemResponse(error, requestId);
  }
}

const sendlyEnvelopeSchema = z
  .object({
    type: z.string().min(1),
    timestamp: z.string().optional(),
    data: z.unknown().optional(),
  })
  .passthrough();
