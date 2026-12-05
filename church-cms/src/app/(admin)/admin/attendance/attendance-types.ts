/** Admin-local attendance session shape from `/api/v1/.../attendance-sessions`. */
export interface AttendanceSession {
  id: string;
  eventId: string;
  mode: string;
  status: string;
  recordedAt: string;
  finalizedAt: string | null;
  summary: {
    menCount: number;
    womenCount: number;
    childrenCount: number;
    visitorsCount: number;
    totalCount: number;
  } | null;
  recordCount?: number;
}

/** Row from `GET /api/v1/attendance-sessions/:id/records`. */
export interface AttendanceRecord {
  id: string;
  personId: string | null;
  presence: string;
  source: string;
  checkedInAt: string;
  checkInName: string | null;
  checkInPhone: string | null;
}

/** Row from `GET /api/v1/attendance/correction-requests`. */
export interface AttendanceCorrectionRequest {
  id: string;
  personId: string;
  sessionId: string;
  requestedPresence: string;
  status: string;
  note: string | null;
  resolutionNote: string | null;
  resolvedByUserId: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export const PRESENCE_OPTIONS = [
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
  { value: 'absent', label: 'Absent' },
] as const;

export type PresenceValue = (typeof PRESENCE_OPTIONS)[number]['value'];

export const ATTENDANCE_MODE_OPTIONS = [
  {
    value: 'qr_mixed',
    label: 'QR + roll call',
    hint: 'Show a scannable QR for guests; ushers can still mark people by name.',
  },
  {
    value: 'roll_call',
    label: 'Roll call',
    hint: 'Mark people present by name (QR can still be issued).',
  },
  {
    value: 'headcount',
    label: 'Headcount',
    hint: 'Record men, women, children, and visitors totals (no QR).',
  },
] as const;

export type AttendanceModeOption = (typeof ATTENDANCE_MODE_OPTIONS)[number]['value'];

/** Local calendar date as `YYYY-MM-DD` (browser timezone). */
export function localDateISO(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Prefer QR + roll call for Sunday services; still choosable elsewhere. */
export function defaultModeForEvent(event: {
  eventTypeCode?: string | null;
  title?: string | null;
}): AttendanceModeOption {
  const code = (event.eventTypeCode ?? '').toLowerCase();
  const title = (event.title ?? '').toLowerCase();
  if (code.includes('sunday') || title.includes('sunday')) {
    return 'qr_mixed';
  }
  return 'qr_mixed';
}

/** Mask a phone for guest rows (show last 4 digits when possible). */
export function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '••••';
  return `••••${digits.slice(-4)}`;
}
