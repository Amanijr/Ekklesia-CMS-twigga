import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const PREFIX = 'twigga-scrypt';
const KEY_LEN = 32;

/** Hash a PIN for Twigga credential documents. Never log the PIN. */
export async function hashPinTwigga(pin: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(pin, salt, KEY_LEN)) as Buffer;
  return `${PREFIX}$${salt}$${derived.toString('hex')}`;
}

/** Verify a PIN against a Twigga credential hash. */
export async function verifyPinTwigga(
  hash: string,
  pin: string,
): Promise<boolean> {
  const [prefix, salt, stored] = hash.split('$');
  if (prefix !== PREFIX || !salt || !stored) return false;
  const derived = (await scryptAsync(pin, salt, KEY_LEN)) as Buffer;
  const expected = Buffer.from(stored, 'hex');
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}
