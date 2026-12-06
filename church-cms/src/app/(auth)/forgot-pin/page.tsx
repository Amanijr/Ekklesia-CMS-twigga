import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { ForgotPinClient } from './forgot-pin-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Meta');
  return {
    title: t('forgotPinTitle'),
    description: t('forgotPinDescription'),
  };
}

export default function ForgotPinPage(): React.ReactElement {
  return <ForgotPinClient />;
}
