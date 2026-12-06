import {
  SERVICE_SHORTCUTS,
  SERVICE_TYPES,
  type ServiceType,
  isAppointmentLike,
  isEnquiry,
  isLetter,
} from './constants';

export type CatalogueFamily =
  | 'appointment'
  | 'enquiry'
  | 'letter'
  | 'volunteer'
  | 'testimony'
  | 'financial_aid'
  | 'shortcut';

export function familyForType(type: ServiceType): CatalogueFamily {
  if (isAppointmentLike(type)) return 'appointment';
  if (isEnquiry(type)) return 'enquiry';
  if (isLetter(type)) return 'letter';
  if (type === 'volunteer_interest') return 'volunteer';
  if (type === 'testimony') return 'testimony';
  if (type === 'financial_aid') return 'financial_aid';
  return 'enquiry';
}

/** Static catalogue metadata for member UI (labels come from i18n). */
export function getRequestCatalogue() {
  return SERVICE_TYPES.map((id) => ({
    id,
    family: familyForType(id),
    kind: 'request' as const,
  }));
}

export function getShortcutCatalogue() {
  return SERVICE_SHORTCUTS.map((s) => ({
    id: s.id,
    family: 'shortcut' as const,
    kind: 'shortcut' as const,
    href: s.href,
    comingSoon: 'comingSoon' in s ? Boolean(s.comingSoon) : false,
  }));
}
