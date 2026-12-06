/**
 * Attendance demography helpers.
 *
 * Present total = Men + Women + Children.
 * Visitors are an of-which overlay (already counted inside those groups).
 */

export interface AttendanceDayBreakdown {
  men?: number;
  women?: number;
  children?: number;
  visitors?: number;
}

export interface AttendanceDayLike {
  serviceDate?: string;
  totalCount: number;
  breakdown?: AttendanceDayBreakdown | Record<string, unknown> | null;
}

export interface AttendanceDemography {
  men: number;
  women: number;
  children: number;
  visitors: number;
  /** Present total — Men + Women + Children (visitors not added). */
  total: number;
  hasSplit: boolean;
}

export function demographicFromDay(day: AttendanceDayLike): AttendanceDemography {
  const b = day.breakdown;
  if (b && typeof b === 'object' && ('men' in b || 'women' in b || 'children' in b)) {
    const men = Number((b as AttendanceDayBreakdown).men ?? 0);
    const women = Number((b as AttendanceDayBreakdown).women ?? 0);
    const children = Number((b as AttendanceDayBreakdown).children ?? 0);
    const visitors = Number((b as AttendanceDayBreakdown).visitors ?? 0);
    const total = men + women + children;
    return {
      men,
      women,
      children,
      visitors,
      total: total > 0 ? total : day.totalCount,
      hasSplit: total > 0 || visitors > 0,
    };
  }
  return {
    men: 0,
    women: 0,
    children: 0,
    visitors: 0,
    total: day.totalCount,
    hasSplit: false,
  };
}

/** Flatten a breakdown for CSV export columns (visitors overlay, not part of total). */
export function flattenAttendanceBreakdown(
  breakdown: unknown,
  fallbackTotal: number,
): {
  men: number;
  women: number;
  children: number;
  visitors: number;
  total: number;
} {
  return demographicFromDay({
    totalCount: fallbackTotal,
    breakdown:
      breakdown && typeof breakdown === 'object'
        ? (breakdown as AttendanceDayBreakdown)
        : null,
  });
}
