import type { ServiceRequestRow } from './repository';

function icsEscape(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

function toIcsUtc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Build a minimal VEVENT ICS for a scheduled service request. */
export function buildServiceRequestIcs(
  row: ServiceRequestRow,
  churchName: string,
): string {
  if (!row.scheduledStartsAt) {
    throw new Error('scheduled_starts_at required');
  }
  const start = row.scheduledStartsAt;
  const end =
    row.scheduledEndsAt ??
    new Date(row.scheduledStartsAt.getTime() + 60 * 60 * 1000);
  const summary = icsEscape(
    `${row.serviceType.replace(/_/g, ' ')} — ${churchName}`,
  );
  const description = icsEscape(
    [row.title, row.memberNote, row.reviewerNote].filter(Boolean).join(' · ') ||
      'Church service appointment',
  );
  const uid = `${row.id}@ekklesia`;
  const stamp = toIcsUtc(new Date());

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Ekklesia//Member Services//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function googleCalendarUrl(row: ServiceRequestRow, title: string): string {
  if (!row.scheduledStartsAt) return '';
  const start = row.scheduledStartsAt;
  const end =
    row.scheduledEndsAt ??
    new Date(row.scheduledStartsAt.getTime() + 60 * 60 * 1000);
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${fmt(start)}/${fmt(end)}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
