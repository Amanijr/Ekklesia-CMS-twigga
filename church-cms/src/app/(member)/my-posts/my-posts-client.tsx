'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { MyPostsPanel } from '../_shared/member-posts/my-posts-panel';

/** Member-authored posts UI — compose deferred for this version. */
export function MyPostsClient(): React.ReactElement {
  const t = useTranslations('MemberPosts');

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 pb-8">
      <header className="pt-1">
        <p className="text-sm text-muted-foreground">
          <Link href="/home" className="hover:underline">
            {t('backHome')}
          </Link>
        </p>
        <h1 className="mt-2 font-[family-name:var(--font-scripture)] text-[1.65rem] font-medium tracking-tight text-foreground">
          {t('myPostsTitle')}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">{t('myPostsBody')}</p>
      </header>
      <MyPostsPanel />
    </div>
  );
}
