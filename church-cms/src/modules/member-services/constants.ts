export const SERVICE_TYPES = [
  'pastoral_appointment',
  'marriage_counselling',
  'counselling',
  'child_dedication',
  'baptism_enquiry',
  'visitation',
  'bereavement_support',
  'membership_transfer_letter',
  'introduction_letter',
  'volunteer_interest',
  'testimony',
  'financial_aid',
] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export const APPOINTMENT_LIKE_TYPES = [
  'pastoral_appointment',
  'marriage_counselling',
  'counselling',
  'child_dedication',
] as const satisfies readonly ServiceType[];

export const ENQUIRY_TYPES = [
  'baptism_enquiry',
  'visitation',
  'bereavement_support',
] as const satisfies readonly ServiceType[];

export const LETTER_TYPES = [
  'membership_transfer_letter',
  'introduction_letter',
] as const satisfies readonly ServiceType[];

export const SERVICE_STATUSES = [
  'pending',
  'pending_department',
  'offered',
  'scheduled',
  'acknowledged',
  'approved',
  'ready',
  'awaiting_finance',
  'presented',
  'declined',
  'cancelled',
  'completed',
] as const;
export type ServiceStatus = (typeof SERVICE_STATUSES)[number];

export const AID_KINDS = [
  'medical',
  'school_fees',
  'food',
  'housing',
  'funeral',
  'other',
] as const;
export type AidKind = (typeof AID_KINDS)[number];

export const VISIT_KINDS = ['hospital', 'home'] as const;
export type VisitKind = (typeof VISIT_KINDS)[number];

export const LETTER_PURPOSES = ['work', 'school', 'travel', 'other'] as const;

export const PASTOR_ROLE_CODES = [
  'senior_pastor',
  'pastoral_leadership',
  'pastor',
] as const;

export const MAX_OFFERED_SLOTS = 3;

export const SERVICE_SHORTCUTS = [
  {
    id: 'join_ministry',
    href: '/community',
    family: 'shortcut' as const,
  },
  {
    id: 'register_event',
    href: '/events',
    family: 'shortcut' as const,
  },
  {
    id: 'attendance_help',
    href: '/attendance',
    family: 'shortcut' as const,
  },
  {
    id: 'giving',
    href: '/giving',
    family: 'shortcut' as const,
  },
] as const;

export function isAppointmentLike(type: ServiceType): boolean {
  return (APPOINTMENT_LIKE_TYPES as readonly string[]).includes(type);
}

export function isEnquiry(type: ServiceType): boolean {
  return (ENQUIRY_TYPES as readonly string[]).includes(type);
}

export function isLetter(type: ServiceType): boolean {
  return (LETTER_TYPES as readonly string[]).includes(type);
}
