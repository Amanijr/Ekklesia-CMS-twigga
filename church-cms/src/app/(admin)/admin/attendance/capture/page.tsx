import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Skeleton } from '@/app/_ekklesia/ui';
import { CaptureClient } from './capture-client';

export const metadata: Metadata = {
  title: 'Record attendance',
  description: 'Capture attendance for a service — roster, QR, headcount, finalize.',
};

export default function AttendanceCapturePage(): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <Skeleton size="heading" className="w-64" />
          <Skeleton size="block" />
          <Skeleton size="block" />
        </div>
      }
    >
      <CaptureClient />
    </Suspense>
  );
}
