import type { Metadata } from 'next';
import { PastoralStudioClient } from './pastoral-studio-client';

export const metadata: Metadata = {
  title: 'Pastoral content',
};

export default function PastoralStudioPage(): React.ReactElement {
  return <PastoralStudioClient />;
}
