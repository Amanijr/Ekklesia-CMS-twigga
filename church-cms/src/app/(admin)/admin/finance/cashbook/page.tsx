import type { Metadata } from 'next';
import { CashbookClient } from './cashbook-client';

export const metadata: Metadata = {
  title: 'Cashbook',
  description: 'Financial account balances and transfers.',
};

export default function CashbookPage(): React.ReactElement {
  return <CashbookClient />;
}
