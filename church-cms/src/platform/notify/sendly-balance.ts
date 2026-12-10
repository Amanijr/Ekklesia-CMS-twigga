import { sendlyConfigured, sendlyRequest } from './sendly-client';

export type SendlyBalanceSnapshot = {
  available: string;
  held: string;
  currency: string;
  livemode: boolean;
  lowBalanceThreshold: string | null;
};

type Money = { amount?: string; currency?: string };

/** Read the Sendly workspace balance for the platform console. */
export async function getSendlyBalance(): Promise<SendlyBalanceSnapshot | null> {
  if (!sendlyConfigured()) return null;
  const result = await sendlyRequest<{
    livemode?: boolean;
    available?: Money;
    held?: Money;
    low_balance_threshold?: Money;
  }>({
    method: 'GET',
    path: '/v1/balance',
  });
  if (!result.ok) return null;
  return {
    available: result.data.available?.amount ?? '0',
    held: result.data.held?.amount ?? '0',
    currency:
      result.data.available?.currency ?? result.data.held?.currency ?? 'TZS',
    livemode: result.data.livemode === true,
    lowBalanceThreshold: result.data.low_balance_threshold?.amount ?? null,
  };
}
