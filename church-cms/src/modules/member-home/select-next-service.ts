/**
 * Pure selection of the next featured service/event for the member home.
 * Prefers worship/service-typed gatherings; otherwise the soonest upcoming event.
 */

export type NextServiceCandidate = {
  id: string;
  title: string;
  serviceDate: string;
  startsAt: string | null;
  endsAt: string | null;
  status: string;
  eventTypeCode: string | null;
  eventTypeName: string | null;
  posterMediaId: string | null;
  posterUrl: string | null;
  description: string | null;
  location: string | null;
  organisationalUnitId: string | null;
};

const CANCELLED = new Set(['cancelled', 'canceled', 'draft']);

const SERVICE_TYPE_RE = /service|worship|prayer|liturgy|mass/i;

function isServiceLike(c: NextServiceCandidate): boolean {
  const code = c.eventTypeCode ?? '';
  const name = c.eventTypeName ?? '';
  const title = c.title ?? '';
  return (
    code === 'sunday_service' ||
    SERVICE_TYPE_RE.test(code) ||
    SERVICE_TYPE_RE.test(name) ||
    SERVICE_TYPE_RE.test(title)
  );
}

function sortKey(c: NextServiceCandidate): number {
  if (c.startsAt) {
    const t = Date.parse(c.startsAt);
    if (!Number.isNaN(t)) return t;
  }
  // Midday local-ish for date-only rows
  const [y, m, d] = c.serviceDate.split('-').map(Number);
  if (y && m && d) return Date.UTC(y, m - 1, d, 12, 0, 0);
  return Number.MAX_SAFE_INTEGER;
}

/** Pick the next relevant service from an already church-scoped upcoming list. */
export function selectNextService(
  candidates: readonly NextServiceCandidate[],
  nowMs = Date.now(),
): NextServiceCandidate | null {
  const upcoming = candidates
    .filter((c) => !CANCELLED.has(c.status.toLowerCase()))
    .filter((c) => sortKey(c) >= nowMs - 60 * 60 * 1000) // allow in-progress
    .slice()
    .sort((a, b) => sortKey(a) - sortKey(b));

  if (upcoming.length === 0) return null;

  const services = upcoming.filter(isServiceLike);
  return services[0] ?? upcoming[0] ?? null;
}
