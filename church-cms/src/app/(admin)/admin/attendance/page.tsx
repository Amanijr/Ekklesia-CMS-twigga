import type { Metadata } from 'next';
import { AttendanceClient } from './attendance-client';

export const metadata: Metadata = {
  title: 'Attendance',
  description:
    'Today’s attendance hub — open capture, continue sessions, reopen, and resolve corrections.',
};

export default function AttendancePage(): React.ReactElement {
  return <AttendanceClient />;
}
