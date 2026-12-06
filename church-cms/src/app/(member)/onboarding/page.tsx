import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { OnboardingClient } from './onboarding-client';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Meta');
  return {
    title: t('onboardingTitle'),
    description: t('onboardingDescription'),
  };
}

export default function OnboardingPage(): React.ReactElement {
  return <OnboardingClient />;
}
