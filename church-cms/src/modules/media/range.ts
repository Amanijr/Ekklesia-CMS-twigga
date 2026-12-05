/**
 * Parse a single HTTP Range header for byte ranges.
 *
 * Multi-range requests (comma-separated) are treated as "ignore Range"
 * so the caller returns the full body (200). Unsatisfiable single ranges
 * return `'unsatisfiable'` for a 416 response.
 */
export function parseRangeHeader(
  header: string | null | undefined,
  size: number,
): { start: number; end: number } | 'unsatisfiable' | null {
  if (!header || size <= 0) return null;

  const trimmed = header.trim();
  if (!trimmed.toLowerCase().startsWith('bytes=')) return null;

  const spec = trimmed.slice('bytes='.length).trim();
  // Multi-range → full response (plan: single range only).
  if (spec.includes(',')) return null;

  const dash = spec.indexOf('-');
  if (dash < 0) return null;

  const startRaw = spec.slice(0, dash).trim();
  const endRaw = spec.slice(dash + 1).trim();

  // Suffix: bytes=-500 → last 500 bytes.
  if (startRaw === '' && endRaw !== '') {
    const suffix = Number(endRaw);
    if (!Number.isInteger(suffix) || suffix <= 0) return null;
    if (suffix >= size) {
      return { start: 0, end: size - 1 };
    }
    return { start: size - suffix, end: size - 1 };
  }

  if (startRaw === '') return null;

  const start = Number(startRaw);
  if (!Number.isInteger(start) || start < 0) return null;

  // Open-ended: bytes=100-
  if (endRaw === '') {
    if (start >= size) return 'unsatisfiable';
    return { start, end: size - 1 };
  }

  const end = Number(endRaw);
  if (!Number.isInteger(end) || end < 0) return null;
  if (start > end) return null;
  if (start >= size) return 'unsatisfiable';

  return { start, end: Math.min(end, size - 1) };
}
