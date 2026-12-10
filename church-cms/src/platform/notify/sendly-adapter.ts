import { normalizeTanzaniaPhoneE164 } from '@/platform/phone';
import { sendlyRequest, type SendlyErrorBody } from './sendly-client';
import type {
  NotifyAdapter,
  NotifyBatchItemResult,
  NotifyMessage,
  NotifySendResult,
} from './types';

export type SendlyConfig = {
  apiKey: string;
  baseUrl?: string;
  senderId?: string;
};

type SendlyMessage = { id?: string } & SendlyErrorBody;
type SendlyBatch = {
  data?: Array<SendlyMessage | SendlyErrorBody>;
};

/**
 * Sendly SMS adapter — https://docs.usesendly.cc/sms
 * POST /v1/messages and POST /v1/messages/batch.
 */
export function createSendlyNotifyAdapter(config: SendlyConfig): NotifyAdapter {
  return {
    name: 'sendly',
    async send(message: NotifyMessage): Promise<NotifySendResult> {
      const prepared = prepareSms(message, config.senderId);
      if (!prepared.ok) return prepared;
      const result = await sendlyRequest<SendlyMessage>({
        method: 'POST',
        path: '/v1/messages',
        body: prepared.payload,
        idempotencyKey: message.idempotencyKey,
        apiKey: config.apiKey,
        baseUrl: config.baseUrl,
      });
      if (!result.ok) {
        return { ok: false, error: result.error, retryable: result.retryable };
      }
      if (!result.data.id) {
        return { ok: false, error: 'missing_message_id', retryable: true };
      }
      return { ok: true, providerRef: sendlyProviderRef(result.data.id) };
    },
    async sendBatch(messages: NotifyMessage[]): Promise<NotifyBatchItemResult[]> {
      const out: NotifyBatchItemResult[] = [];
      for (let i = 0; i < messages.length; i += 100) {
        const chunk = messages.slice(i, i + 100);
        out.push(...(await sendChunk(chunk, config)));
      }
      return out;
    },
  };
}

/** Prefer Tanzania E.164; otherwise keep a leading-plus international number. */
export function normalizeSendlyRecipient(raw: string): string | null {
  const tz = normalizeTanzaniaPhoneE164(raw);
  if (tz) return tz;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '');
    return digits ? `+${digits}` : null;
  }
  const digits = trimmed.replace(/\D/g, '');
  return digits ? `+${digits}` : null;
}

export function sendlyProviderRef(messageId: string): string {
  return `sendly:msg:${messageId}`;
}

function prepareSms(
  message: NotifyMessage,
  senderId: string | undefined,
):
  | { ok: true; payload: Record<string, string> }
  | { ok: false; error: string; retryable: false } {
  if (message.channel !== 'sms') {
    return { ok: false, error: 'sendly_sms_only', retryable: false };
  }
  const to = normalizeSendlyRecipient(message.to);
  if (!to) return { ok: false, error: 'invalid_phone', retryable: false };
  if (!message.body.trim()) {
    return { ok: false, error: 'invalid_content', retryable: false };
  }
  const payload: Record<string, string> = {
    channel: 'sms',
    to,
    text: message.body,
  };
  const from = message.senderId ?? senderId;
  if (from) payload.from = from;
  return { ok: true, payload };
}

async function sendChunk(
  messages: NotifyMessage[],
  config: SendlyConfig,
): Promise<NotifyBatchItemResult[]> {
  const prepared = messages.map((message) => ({
    message,
    prepared: prepareSms(message, config.senderId),
  }));
  const sendable = prepared.filter((row) => row.prepared.ok);
  if (sendable.length === 0) {
    return prepared.map((row) => ({
      idempotencyKey: row.message.idempotencyKey,
      result: row.prepared.ok
        ? { ok: false, error: 'invalid_content', retryable: false }
        : row.prepared,
    }));
  }

  const result = await sendlyRequest<SendlyBatch>({
    method: 'POST',
    path: '/v1/messages/batch',
    body: {
      messages: sendable.map((row) =>
        row.prepared.ok ? row.prepared.payload : {},
      ),
    },
    idempotencyKey: `batch:${messages[0]?.idempotencyKey ?? 'empty'}`.slice(
      0,
      255,
    ),
    timeoutMs: 30_000,
    apiKey: config.apiKey,
    baseUrl: config.baseUrl,
  });

  if (!result.ok) {
    return prepared.map((row) => ({
      idempotencyKey: row.message.idempotencyKey,
      result: row.prepared.ok
        ? { ok: false, error: result.error, retryable: result.retryable }
        : row.prepared,
    }));
  }

  const items = result.data.data ?? [];
  let cursor = 0;
  return prepared.map((row) => {
    if (!row.prepared.ok) {
      return { idempotencyKey: row.message.idempotencyKey, result: row.prepared };
    }
    const item = items[cursor];
    cursor += 1;
    return {
      idempotencyKey: row.message.idempotencyKey,
      result: batchItemResult(item),
    };
  });
}

function batchItemResult(
  item: SendlyMessage | SendlyErrorBody | undefined,
): NotifySendResult {
  if (!item) {
    return { ok: false, error: 'missing_batch_item', retryable: true };
  }
  if ('error' in item && item.error) {
    const code = item.error.code;
    const message = item.error.message ?? 'sendly_batch_item_failed';
    return {
      ok: false,
      error: `${code ? `${code}: ` : ''}${message}`.slice(0, 300),
      retryable: item.error.retryable ?? false,
    };
  }
  const id = 'id' in item ? item.id : undefined;
  if (!id) {
    return { ok: false, error: 'missing_message_id', retryable: true };
  }
  return { ok: true, providerRef: sendlyProviderRef(id) };
}
