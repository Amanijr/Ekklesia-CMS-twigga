'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Avatar,
  Button,
  Dialog,
  DialogFooter,
  EmptyState,
  Skeleton,
  StatusPill,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  buttonClassName,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { cn } from '@/app/_ekklesia/ui/utils';
import { MemberServicesPanel } from './member-services-panel';

interface MemberChurchProfile {
  membership: {
    status: string;
    membershipType: string;
    effectiveFrom: string;
  } | null;
  church: {
    id: string;
    name: string;
    shortName: string | null;
    displayName: string | null;
    timezone: string;
    defaultLocale: string;
    logoMediaId: string | null;
    logoUrl: string | null;
    coverMediaId: string | null;
    coverUrl: string | null;
    hasCustomCover: boolean;
  };
  about: {
    description: string | null;
    category: string | null;
    motto: string | null;
    secondaryMotto: string | null;
    vision: string | null;
    mission: string | null;
    mandate: string | null;
    coreValues: string | null;
    history: string | null;
  };
  services: Array<{
    id: string;
    name: string;
    dayOfWeek: string;
    startTime: string;
    endTime: string | null;
    location: string | null;
    description: string | null;
  }>;
  ministries: Array<{
    id: string;
    name: string;
    kind: string;
    description: string | null;
    participationStatus: 'member' | 'none';
    roleInUnit: string | null;
  }>;
  myMinistries: Array<{
    organisationalUnitId: string;
    name: string;
    roleInUnit: string | null;
  }>;
  contact: {
    primaryContactName: string | null;
    email: string | null;
    phone: string | null;
    website: string | null;
    addressSummary: string | null;
    location: {
      country: string | null;
      region: string | null;
      city: string | null;
      addressLine1: string | null;
      addressLine2: string | null;
      postalCode: string | null;
    };
    socials: {
      facebook: string | null;
      instagram: string | null;
      youtube: string | null;
      twitter: string | null;
      telegram: string | null;
      tiktok: string | null;
    };
  };
  access: {
    canViewDetails: boolean;
    reason: string | null;
  };
}

/**
 * Feature 04 — My Church: cover + overlapping logo, membership badge,
 * About / Services / Ministries / Contact tabs.
 */
export function ChurchClient(): React.ReactElement {
  const t = useTranslations('MyChurch');
  const tProfile = useTranslations('Profile');
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [data, setData] = useState<MemberChurchProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [tab, setTab] = useState(
    initialTab === 'services' ||
      initialTab === 'ministries' ||
      initialTab === 'contact' ||
      initialTab === 'about'
      ? initialTab
      : 'about',
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<MemberChurchProfile>('/api/v1/member/church');
      setData(res);
    } catch (e) {
      setData(null);
      setError(e instanceof ApiError ? e.message : t('loadFail'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
        <Skeleton size="block" className="aspect-[16/9] w-full rounded-2xl" />
        <Skeleton size="heading" className="w-48" />
        <Skeleton size="block" className="h-40 w-full" />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon="building"
        title={t('unavailable')}
        description={error ?? t('noChurchBody')}
        action={
          <Button variant="secondary" onClick={() => void load()}>
            {t('tryAgain')}
          </Button>
        }
      />
    );
  }

  const { church, about, membership, access } = data;
  const displayTitle = church.displayName || church.name;
  const statusLabel =
    membership?.status === 'active'
      ? tProfile('statusActive')
      : membership?.status === 'visitor'
        ? tProfile('statusVisitor')
        : membership?.status === 'inactive'
          ? tProfile('statusInactive')
          : t('statusUnknown');

  const directionsUrl = mapsUrl(data.contact.addressSummary);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col pb-4">
      <header className="relative z-10 mb-2 flex items-center px-1 pt-1">
        <Link
          href="/home"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-surface-muted focus-ring"
          aria-label={t('back')}
        >
          <Icon name="chevron-left" size={22} />
        </Link>
      </header>

      {/* Full-bleed cover + overlapping logo (visual reference) */}
      <div className="relative -mx-4 mb-14 sm:-mx-6">
        <div className="aspect-[16/10] w-full overflow-hidden bg-surface-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={church.coverUrl || '/brand/imagery/hero-church.jpg'}
            alt=""
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15" />
        </div>

        <div className="absolute -bottom-12 left-1/2 -translate-x-1/2 sm:left-6 sm:translate-x-0">
          <button
            type="button"
            onClick={() => setViewOpen(true)}
            className="rounded-full focus-ring active:opacity-90"
            aria-label={t('viewChurch')}
          >
            <span className="block rounded-full bg-surface p-1.5 shadow-pop ring-1 ring-border">
              <Avatar
                name={displayTitle}
                src={church.logoUrl}
                size="xl"
                tone="brand"
                ring
                className="!h-[5.5rem] !w-[5.5rem] text-2xl"
              />
            </span>
          </button>
        </div>
      </div>

      <header className="mb-4 px-1 text-center sm:text-left">
        <h1 className="text-[1.65rem] font-semibold leading-tight tracking-tight text-foreground">
          {displayTitle}
        </h1>
        {about.motto ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{about.motto}</p>
        ) : church.shortName ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{church.shortName}</p>
        ) : null}
        {membership ? (
          <div className="mt-3 flex justify-center sm:justify-start">
            <span
              className={
                'inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ' +
                (membership.status === 'active'
                  ? 'bg-[color:var(--success-soft)] text-[color:var(--success-ink)]'
                  : 'bg-surface-muted text-muted-foreground')
              }
            >
              {statusLabel}
            </span>
          </div>
        ) : null}
      </header>

      <Dialog
        open={viewOpen}
        onClose={() => setViewOpen(false)}
        title={t('viewChurch')}
        size="sm"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          {church.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={church.logoUrl}
              alt={displayTitle}
              className="h-44 w-44 rounded-full object-cover shadow-md ring-2 ring-[color:var(--brand-gold-soft)]"
            />
          ) : (
            <Avatar
              name={displayTitle}
              size="xl"
              tone="brand"
              ring
              className="!h-44 !w-44 text-4xl"
            />
          )}
          <div className="space-y-1">
            <p className="text-lg font-semibold text-foreground">{displayTitle}</p>
            {about.motto ? (
              <p className="text-sm text-muted-foreground">{about.motto}</p>
            ) : null}
            {membership ? (
              <p className="pt-1 text-xs text-muted-foreground">{statusLabel}</p>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => setViewOpen(false)}>
            {t('close')}
          </Button>
        </DialogFooter>
      </Dialog>

      {!access.canViewDetails ? (
        <EmptyState
          icon="building"
          tone="peach"
          title={t('membershipRestrictedTitle')}
          description={
            access.reason === 'membership_inactive'
              ? t('membershipInactiveBody')
              : t('noMembershipBody')
          }
          action={
            <Link href="/profile">
              <Button variant="secondary" size="sm">
                {t('openProfile')}
              </Button>
            </Link>
          }
        />
      ) : (
        <Tabs value={tab} onValueChange={setTab} className="gap-3">
          <TabList className="px-0">
            <Tab value="about">{t('tabAbout')}</Tab>
            <Tab value="services">{t('tabServices')}</Tab>
            <Tab value="ministries">{t('tabMinistries')}</Tab>
            <Tab value="contact">{t('tabContact')}</Tab>
          </TabList>

          <TabPanel value="about" className="px-1">
            <AboutTab
              about={about}
              services={data.services}
              directionsUrl={directionsUrl}
              t={t}
            />
          </TabPanel>
          <TabPanel value="services" className="px-1">
            <ServicesTab services={data.services} timezone={church.timezone} t={t} />
          </TabPanel>
          <TabPanel value="ministries" className="px-1">
            <MinistriesTab
              ministries={data.ministries}
              myCount={data.myMinistries.length}
              t={t}
            />
          </TabPanel>
          <TabPanel value="contact" className="px-1">
            <ContactTab
              contact={data.contact}
              directionsUrl={directionsUrl}
              t={t}
            />
          </TabPanel>
        </Tabs>
      )}
    </div>
  );
}

function mapsUrl(address: string | null): string | null {
  if (!address?.trim()) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

function AboutTab({
  about,
  services,
  directionsUrl,
  t,
}: {
  about: MemberChurchProfile['about'];
  services: MemberChurchProfile['services'];
  directionsUrl: string | null;
  t: ReturnType<typeof useTranslations<'MyChurch'>>;
}): React.ReactElement {
  const visionBody = about.vision || about.description || about.mission;
  const blocks = [
    { key: 'vision', title: t('ourVision'), body: visionBody },
    { key: 'mission', title: t('mission'), body: about.vision ? about.mission : null },
    { key: 'mandate', title: t('mandate'), body: about.mandate },
    { key: 'coreValues', title: t('coreValues'), body: about.coreValues },
    { key: 'history', title: t('history'), body: about.history },
  ].filter((b) => b.body);

  const hasContent = blocks.length > 0 || services.length > 0;

  if (!hasContent) {
    return (
      <EmptyState
        icon="book"
        tone="sage"
        title={t('aboutEmpty')}
        description={t('aboutEmptyBody')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {blocks.map((b) => (
        <section key={b.key}>
          <h2 className="text-sm font-medium text-foreground">{b.title}</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {b.body}
          </p>
        </section>
      ))}

      {services.length > 0 ? (
        <section>
          <h2 className="text-sm font-medium text-foreground">
            {t('serviceTimes')}
          </h2>
          <ul className="mt-2 flex flex-col gap-2">
            {services.slice(0, 4).map((s) => (
              <li
                key={s.id}
                className="flex items-start justify-between gap-3 text-sm"
              >
                <span className="font-medium text-foreground">{s.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {t(`day_${s.dayOfWeek}` as 'day_sunday')}{' '}
                  {formatClock(s.startTime)}
                  {s.endTime ? ` – ${formatClock(s.endTime)}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {directionsUrl ? (
        <a
          href={directionsUrl}
          target="_blank"
          rel="noreferrer"
          className={cn(
            buttonClassName({ variant: 'gold', size: 'lg', block: true }),
            'rounded-2xl font-semibold',
          )}
        >
          <Icon name="pin" size={18} />
          <span>{t('getDirections')}</span>
        </a>
      ) : null}
    </div>
  );
}

function ServicesTab({
  services,
  timezone,
  t,
}: {
  services: MemberChurchProfile['services'];
  timezone: string;
  t: ReturnType<typeof useTranslations<'MyChurch'>>;
}): React.ReactElement {
  const gathering = (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        {t('timezoneNote', { timezone })}
      </p>
      {services.length === 0 ? (
        <EmptyState
          icon="calendar"
          tone="sky"
          title={t('servicesEmpty')}
          description={t('servicesEmptyBody')}
          action={
            <Link href="/events">
              <Button variant="secondary" size="sm">
                {t('browseEvents')}
              </Button>
            </Link>
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {services.map((s) => (
            <li
              key={s.id}
              className="rounded-2xl border border-border/70 bg-surface p-4"
            >
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-muted text-muted-foreground">
                  <Icon name="calendar" size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-medium text-foreground">{s.name}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t(`day_${s.dayOfWeek}` as 'day_sunday')}
                    {' · '}
                    {formatClock(s.startTime)}
                    {s.endTime ? ` – ${formatClock(s.endTime)}` : ''}
                  </p>
                  {s.location ? (
                    <p className="mt-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Icon name="pin" size={12} />
                      {s.location}
                    </p>
                  ) : null}
                  {s.description ? (
                    <p className="mt-2 text-sm text-muted-foreground">
                      {s.description}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return <MemberServicesPanel gatheringSchedules={gathering} />;
}

function MinistriesTab({
  ministries,
  myCount,
  t,
}: {
  ministries: MemberChurchProfile['ministries'];
  myCount: number;
  t: ReturnType<typeof useTranslations<'MyChurch'>>;
}): React.ReactElement {
  if (ministries.length === 0) {
    return (
      <EmptyState
        icon="users"
        tone="sage"
        title={t('ministriesEmpty')}
        description={t('ministriesEmptyBody')}
        action={
          <Link href="/community">
            <Button variant="secondary" size="sm">
              {t('exploreMinistries')}
            </Button>
          </Link>
        }
      />
    );
  }

  const mine = ministries.filter((m) => m.participationStatus === 'member');
  const discover = ministries.filter((m) => m.participationStatus === 'none');

  return (
    <div className="flex flex-col gap-5">
      {myCount > 0 ? (
        <p className="text-xs text-muted-foreground">
          {t('myMinistriesCount', { count: myCount })}
        </p>
      ) : null}

      {mine.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">
            {t('ministriesMine')}
          </h2>
          <ul className="flex flex-col gap-2">
            {mine.map((m) => (
              <MinistryRow key={m.id} ministry={m} t={t} mine />
            ))}
          </ul>
        </section>
      ) : null}

      {discover.length > 0 ? (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold text-foreground">
            {t('ministriesDiscover')}
          </h2>
          <ul className="flex flex-col gap-2">
            {discover.map((m) => (
              <MinistryRow key={m.id} ministry={m} t={t} mine={false} />
            ))}
          </ul>
        </section>
      ) : null}

      <Link
        href="/community"
        className="inline-flex items-center gap-1 text-sm font-medium text-[color:var(--brand-gold-ink)] hover:underline"
      >
        {t('exploreMinistries')}
        <Icon name="chevron-right" size={14} />
      </Link>
    </div>
  );
}

function MinistryRow({
  ministry,
  t,
  mine,
}: {
  ministry: MemberChurchProfile['ministries'][number];
  t: ReturnType<typeof useTranslations<'MyChurch'>>;
  mine: boolean;
}): React.ReactElement {
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-border/70 bg-surface p-3">
      <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl tone-sage">
        <Icon name="users" size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="font-medium text-foreground">{ministry.name}</h3>
          {mine ? (
            <StatusPill tone="success" hideDot>
              {t('participationMember')}
            </StatusPill>
          ) : null}
        </div>
        {ministry.roleInUnit ? (
          <p className="text-xs text-muted-foreground">{ministry.roleInUnit}</p>
        ) : null}
        {ministry.description ? (
          <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
            {ministry.description}
          </p>
        ) : null}
      </div>
    </li>
  );
}

function ContactTab({
  contact,
  directionsUrl,
  t,
}: {
  contact: MemberChurchProfile['contact'];
  directionsUrl: string | null;
  t: ReturnType<typeof useTranslations<'MyChurch'>>;
}): React.ReactElement {
  const socials = Object.entries(contact.socials).filter(
    ([, url]) => Boolean(url),
  ) as Array<[string, string]>;

  const hasAny =
    contact.phone ||
    contact.email ||
    contact.website ||
    contact.addressSummary ||
    socials.length > 0;

  if (!hasAny) {
    return (
      <EmptyState
        icon="mail"
        tone="peach"
        title={t('contactEmpty')}
        description={t('contactEmptyBody')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <dl className="space-y-3 rounded-2xl border border-border/70 bg-surface p-4 text-sm">
        {contact.addressSummary ? (
          <div className="flex items-start justify-between gap-3">
            <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
              <Icon name="pin" size={14} />
              {t('address')}
            </dt>
            <dd className="max-w-[60%] text-right font-medium text-foreground">
              {contact.addressSummary}
            </dd>
          </div>
        ) : null}
        {contact.phone ? (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('phone')}</dt>
            <dd className="font-medium text-foreground">
              <a href={`tel:${contact.phone}`} className="hover:underline">
                {contact.phone}
              </a>
            </dd>
          </div>
        ) : null}
        {contact.email ? (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('email')}</dt>
            <dd className="max-w-[60%] truncate text-right font-medium">
              <a
                href={`mailto:${contact.email}`}
                className="hover:underline text-foreground"
              >
                {contact.email}
              </a>
            </dd>
          </div>
        ) : null}
        {contact.website ? (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('website')}</dt>
            <dd className="max-w-[60%] truncate text-right font-medium">
              <a
                href={contact.website}
                target="_blank"
                rel="noreferrer"
                className="hover:underline text-foreground"
              >
                {contact.website.replace(/^https?:\/\//, '')}
              </a>
            </dd>
          </div>
        ) : null}
        {contact.primaryContactName ? (
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t('primaryContact')}</dt>
            <dd className="font-medium text-foreground">
              {contact.primaryContactName}
            </dd>
          </div>
        ) : null}
      </dl>

      {socials.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {socials.map(([key, url]) => (
            <li key={key}>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted focus-ring"
              >
                {t(`social_${key}` as 'social_facebook')}
              </a>
            </li>
          ))}
        </ul>
      ) : null}

      {directionsUrl ? (
        <a
          href={directionsUrl}
          target="_blank"
          rel="noreferrer"
          className={cn(
            buttonClassName({ variant: 'gold', size: 'lg', block: true }),
            'rounded-2xl font-semibold',
          )}
        >
          <Icon name="pin" size={18} />
          <span>{t('getDirections')}</span>
        </a>
      ) : null}
    </div>
  );
}

function formatClock(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
