'use client';

/**
 * @deprecated Prefer the capture workspace at `/admin/attendance/capture`.
 * Kept as a thin redirect shim so older imports still resolve.
 */

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import type { AttendanceSession } from './attendance-types';

interface ManageSessionDialogProps {
  open: boolean;
  session: AttendanceSession | null;
  eventTitle: string;
  onClose: () => void;
  onChanged: (session: AttendanceSession) => void;
}

/** Redirects open manage flows into the full-page capture workspace. */
export function ManageSessionDialog({
  open,
  session,
  onClose,
}: ManageSessionDialogProps): null {
  const router = useRouter();

  useEffect(() => {
    if (!open || !session) return;
    const params = new URLSearchParams({
      eventId: session.eventId,
      sessionId: session.id,
    });
    router.push(`/admin/attendance/capture?${params.toString()}`);
    onClose();
  }, [open, onClose, router, session]);

  return null;
}
