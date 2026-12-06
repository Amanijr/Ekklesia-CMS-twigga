import type { Metadata } from 'next';
import { SpiritualGrowthClient } from './spiritual-growth-client';

export const metadata: Metadata = {
  title: 'Spiritual Growth',
  description: 'Discover devotionals, verses, sermons, and pastoral messages.',
};

export default function SpiritualGrowthPage(): React.ReactElement {
  return <SpiritualGrowthClient />;
}
