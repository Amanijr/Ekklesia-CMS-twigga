import type { Metadata } from 'next';
import { PastoralContentReader } from './pastoral-content-reader';

export const metadata: Metadata = {
  title: 'Spiritual growth',
  description: 'Read pastoral content from your church.',
};

export default async function SpiritualGrowthContentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  return <PastoralContentReader contentId={id} />;
}
