import type { Metadata } from 'next';
import { ProgrammeReader } from './programme-reader';

export const metadata: Metadata = {
  title: 'Programme',
};

export default async function ProgrammePage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<React.ReactElement> {
  const { id } = await params;
  return <ProgrammeReader programmeId={id} />;
}
