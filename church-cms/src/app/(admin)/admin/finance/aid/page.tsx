import type { Metadata } from 'next';
import { FinanceAidClient } from './aid-client';

export const metadata: Metadata = {
  title: 'Financial aid queue',
  description: 'Approved member aid requests ready for finance action.',
};

export default function FinanceAidPage(): React.ReactElement {
  return <FinanceAidClient />;
}
