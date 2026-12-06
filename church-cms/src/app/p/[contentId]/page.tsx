import type { Metadata } from 'next';
import { getPastoralShareOpenGraph } from '@/modules/pastoral';
import { ShareLinkClient } from './share-link-client';

type PageProps = {
  params: Promise<{ contentId: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { contentId } = await params;
  const og = await getPastoralShareOpenGraph(contentId).catch(() => null);

  if (!og) {
    return {
      title: 'Shared on Ekklesia',
      description: 'A post shared on Ekklesia',
      robots: { index: false, follow: false },
    };
  }

  return {
    title: og.title,
    description: og.description,
    robots: { index: false, follow: false },
    openGraph: {
      title: og.title,
      description: og.description,
      url: og.url,
      siteName: 'Ekklesia',
      images: [{ url: og.imageUrl }],
      type: 'website',
    },
    twitter: {
      card: 'summary',
      title: og.title,
      description: og.description,
      images: [og.imageUrl],
    },
  };
}

export default async function PastoralShareLinkPage({
  params,
}: PageProps): Promise<React.ReactElement> {
  const { contentId } = await params;
  return <ShareLinkClient contentId={contentId} />;
}
