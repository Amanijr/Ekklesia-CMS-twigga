import type { Metadata } from 'next';
import { ChurchProfileForm } from '../settings/church-profile-form';

export const metadata: Metadata = {
  title: 'Church profile',
  description: 'Organisation profile and branding for this church.',
};

export default function ChurchProfilePage(): React.ReactElement {
  return <ChurchProfileForm />;
}
