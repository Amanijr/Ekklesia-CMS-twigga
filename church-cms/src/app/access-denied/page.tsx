import Link from 'next/link';

export default async function AccessDeniedPage({
  searchParams,
}: {
  searchParams?: Promise<{ reason?: string }>;
}) {
  const params = searchParams ? await searchParams : {};
  const reason = params.reason;
  const noMembership = reason === 'no_membership';

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-6 py-16">
      <p className="text-sm font-medium text-muted-foreground">Ekklesia</p>
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">
        {noMembership ? 'No church membership on this account' : 'You cannot open this application'}
      </h1>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {noMembership
          ? 'Platform administration does not create a church membership. Sign in on the member site only if you belong to a local church.'
          : 'This address is a separate Ekklesia application. Your account does not have permission here. Sign in on the site you are allowed to use, or return to the previous page.'}
      </p>
      <p>
        <Link href="/sign-in" className="text-sm font-medium underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </main>
  );
}