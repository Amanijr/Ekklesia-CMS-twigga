import { z } from 'zod';
import { Resend } from 'resend';
import { getEnv } from '@/platform/config';
import { resolveRequestId, REQUEST_ID_HEADER, toProblemResponse } from '@/platform/http';
import { unauthorized, validationFailed } from '@/platform/errors';
import { recordAndProcessIncomingWebhook } from '@/modules/platform-ops/integrations-service';

/**
 * Resend delivery webhooks. Verify Svix signatures over the raw body.
 * Register `https://<host>/api/v1/webhooks/resend` in the Resend dashboard.
 */
export async function POST(request: Request): Promise<Response> {
  const requestId = resolveRequestId(request);
  try {
    const env = getEnv();
    const secret = env.RESEND_WEBHOOK_SECRET;
    const raw = await request.text();

    if (!secret) {
      if (env.NODE_ENV === 'production') {
        throw unauthorized('RESEND_WEBHOOK_SECRET required in production');
      }
    } else {
      const apiKey = env.RESEND_API_KEY;
      if (!apiKey) throw unauthorized('RESEND_API_KEY required to verify webhooks');
      const resend = new Resend(apiKey);
      try {
        resend.webhooks.verify({
          payload: raw,
          headers: {
            id: request.headers.get('svix-id') ?? '',
            timestamp: request.headers.get('svix-timestamp') ?? '',
            signature: request.headers.get('svix-signature') ?? '',
          },
          webhookSecret: secret,
        });
      } catch {
        throw unauthorized('Invalid Resend webhook signature');
      }
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw validationFailed([
        { field: 'body', code: 'invalid_json', message: 'Body must be JSON' },
      ]);
    }

    const envelope = resendEnvelopeSchema.safeParse(parsed);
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
      request.headers.get('svix-id') ??
      `${envelope.data.type}:${envelope.data.data?.email_id ?? 'event'}`;

    const recorded = await recordAndProcessIncomingWebhook({
      integrationCode: 'email.resend',
      eventType: envelope.data.type,
      correlationId: requestId,
      idempotencyKey: `resend:${eventId}`,
      payload: envelope.data,
      process: async () => ({
        result: {
          accepted: true,
          type: envelope.data.type,
          emailId: envelope.data.data?.email_id ?? null,
        },
      }),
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

const resendEnvelopeSchema = z
  .object({
    type: z.string().min(1),
    data: z
      .object({
        email_id: z.string().optional(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();
