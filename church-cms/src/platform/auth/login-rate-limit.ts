import { rateLimited } from '@/platform/errors';

/** Match platform reauth lockout (ADR-0002 residual PIN risk). */
export const LOGIN_RATE_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_RATE_MAX_FAILURES = 5;

type Bucket = { failures: number; resetAt: number };

const buckets = new Map<string, Bucket>();

/** Test helper — clears in-process buckets. */
export function resetLoginRateLimitForTests(): void {
  buckets.clear();
}

function bucket(key: string, now: number): Bucket {
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    const next: Bucket = { failures: 0, resetAt: now + LOGIN_RATE_WINDOW_MS };
    buckets.set(key, next);
    return next;
  }
  return existing;
}

/**
 * Throws 429 when the identifier/IP pair has too many recent failures.
 * Call before attempting Better Auth sign-in.
 */
export function assertLoginNotRateLimited(key: string, now = Date.now()): void {
  const b = bucket(key, now);
  if (b.failures >= LOGIN_RATE_MAX_FAILURES) {
    throw rateLimited(
      'Too many sign-in attempts. Wait a few minutes and try again.',
    );
  }
}

export function recordLoginFailure(key: string, now = Date.now()): void {
  const b = bucket(key, now);
  b.failures += 1;
}

export function clearLoginFailures(key: string): void {
  buckets.delete(key);
}

/**
 * Stable rate-limit key from login identifier + client IP.
 * Prefer phone/email; fall back to IP-only when neither is present.
 */
export function loginRateLimitKey(input: {
  email?: string | null;
  phoneE164?: string | null;
  clientIp?: string | null;
}): string {
  const id =
    input.phoneE164?.trim() ||
    input.email?.trim().toLowerCase() ||
    'unknown';
  const ip = input.clientIp?.trim() || 'unknown';
  return `${id}|${ip}`;
}

/** Best-effort client IP from proxy headers (single-hop). */
export function clientIpFromRequest(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  return realIp || null;
}
