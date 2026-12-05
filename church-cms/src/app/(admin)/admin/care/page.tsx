import type { Metadata } from 'next';
import { CareClient } from './care-client';

export const metadata: Metadata = {
  title: 'Care & member services',
  description: 'Respond to pastoral bookings, letters, testimonies, and aid.',
};

export default function CarePage(): React.ReactElement {
  return <CareClient />;
}
