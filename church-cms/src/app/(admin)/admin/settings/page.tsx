import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/app/_ekklesia/ui';
import { SettingsAccessClient } from './settings-access-client';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Roles, invitations, and access for this church.',
};

export default async function ChurchSettingsPage(): Promise<React.ReactElement> {
  const t = await getTranslations('AdminPages');
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('settings')} lede={t('settingsLede')} />
      <SettingsAccessClient />
    </div>
  );
}
