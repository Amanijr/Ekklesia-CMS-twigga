'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch, normalizePhoneE164 } from '@/app/_ekklesia/session';
import {
  Avatar,
  Button,
  Field,
  Input,
  Select,
  Spinner,
  StatusPill,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { syncLocaleCookie } from '@/i18n/sync-locale-cookie';

type Step = 'welcome' | 'profile' | 'membership' | 'done';

interface OnboardingState {
  completed: boolean;
  profile: {
    id: string;
    displayName: string;
    preferredLocale: string;
    directoryOptIn: boolean;
    contacts: Array<{ channel: string; value: string; isPrimary: boolean }>;
  };
  church: {
    id: string;
    name: string;
    logoUrl: string | null;
  } | null;
  membership: {
    id: string;
    status: string;
    membershipType: string;
  } | null;
  organisationUserStatus: string;
}

export function OnboardingClient(): React.ReactElement {
  const t = useTranslations('Onboarding');
  const tLocale = useTranslations('Locale');
  const router = useRouter();
  const [step, setStep] = useState<Step>('welcome');
  const [state, setState] = useState<OnboardingState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [locale, setLocale] = useState<'en' | 'sw'>('en');
  const [directoryOptIn, setDirectoryOptIn] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<OnboardingState>('/api/v1/onboarding');
      setState(data);
      if (data.completed) {
        router.replace('/home');
        return;
      }
      const primaryPhone =
        data.profile.contacts.find((c) => c.channel === 'phone' && c.isPrimary)
          ?.value ??
        data.profile.contacts.find((c) => c.channel === 'phone')?.value ??
        '';
      const primaryEmail =
        data.profile.contacts.find((c) => c.channel === 'email' && c.isPrimary)
          ?.value ??
        data.profile.contacts.find((c) => c.channel === 'email')?.value ??
        '';
      setPhone(primaryPhone);
      setEmail(primaryEmail);
      setLocale(data.profile.preferredLocale === 'sw' ? 'sw' : 'en');
      setDirectoryOptIn(data.profile.directoryOptIn);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('loadError'));
    } finally {
      setLoading(false);
    }
  }, [router, t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/people/me', {
        method: 'PATCH',
        json: {
          phoneE164: phone.trim() ? normalizePhoneE164(phone) : undefined,
          email: email.trim() || undefined,
          preferredLocale: locale,
          directoryOptIn,
        },
      });
      await syncLocaleCookie(locale);
      setStep('membership');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('saveError'));
    } finally {
      setSaving(false);
    }
  }

  async function finish(): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      await apiFetch('/api/v1/onboarding', { method: 'POST' });
      setStep('done');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('completeError'));
    } finally {
      setSaving(false);
    }
  }

  if (loading && !state) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted-foreground">
        <Spinner size="md" />
      </div>
    );
  }

  if (!state) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-10">
        <p className="text-sm text-[color:var(--danger-ink)]">{error ?? t('loadError')}</p>
        <Button onClick={() => void load()}>{t('welcomeContinue')}</Button>
      </div>
    );
  }

  const churchName = state.church?.name ?? '…';
  const membershipStatus = state.membership?.status ?? state.organisationUserStatus;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-8">
      <ol className="flex flex-wrap gap-2 text-xs font-medium text-muted-foreground">
        {(
          [
            ['welcome', t('stepWelcome')],
            ['profile', t('stepProfile')],
            ['membership', t('stepChurch')],
            ['done', t('stepDone')],
          ] as const
        ).map(([id, label]) => (
          <li
            key={id}
            className={
              step === id
                ? 'rounded-full bg-[color:var(--brand-gold-tint)] px-2.5 py-1 text-[color:var(--brand-gold-ink)]'
                : 'rounded-full px-2.5 py-1'
            }
          >
            {label}
          </li>
        ))}
      </ol>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]"
        >
          {error}
        </div>
      ) : null}

      {step === 'welcome' ? (
        <section className="space-y-5">
          <div className="flex items-center gap-3">
            {state.church?.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={state.church.logoUrl}
                alt=""
                className="h-12 w-12 rounded-full object-cover"
              />
            ) : (
              <Avatar name={churchName} size="lg" />
            )}
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                {t('welcomeTitle')}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {t('welcomeBody', { church: churchName })}
              </p>
            </div>
          </div>
          <Button
            variant="gold"
            size="lg"
            block
            iconRight="arrow-right"
            className="rounded-2xl font-semibold"
            onClick={() => setStep('profile')}
          >
            {t('welcomeContinue')}
          </Button>
        </section>
      ) : null}

      {step === 'profile' ? (
        <section className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t('profileTitle')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('profileBody')}</p>
          </div>
          <form className="flex flex-col gap-4" onSubmit={(e) => void saveProfile(e)}>
            <Field label={t('phone')}>
              <Input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
              />
            </Field>
            <Field label={t('email')}>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </Field>
            <Field label={t('language')}>
              <Select
                value={locale}
                onChange={(e) => setLocale(e.target.value === 'sw' ? 'sw' : 'en')}
              >
                <option value="en">{tLocale('en')}</option>
                <option value="sw">{tLocale('sw')}</option>
              </Select>
            </Field>
            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={directoryOptIn}
                onChange={(e) => setDirectoryOptIn(e.target.checked)}
                className="size-4 rounded border-border"
              />
              {t('directory')}
            </label>
            <Button
              type="submit"
              variant="gold"
              size="lg"
              block
              loading={saving}
              iconRight={saving ? undefined : 'arrow-right'}
              className="rounded-2xl font-semibold"
            >
              {t('profileContinue')}
            </Button>
          </form>
        </section>
      ) : null}

      {step === 'membership' ? (
        <section className="space-y-5">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{t('membershipTitle')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{t('membershipBody')}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center gap-3">
              {state.church?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={state.church.logoUrl}
                  alt=""
                  className="h-12 w-12 rounded-full object-cover"
                />
              ) : (
                <Avatar name={churchName} size="lg" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-medium text-foreground">{churchName}</p>
                <p className="mt-1 inline-flex items-center gap-2 text-xs text-muted-foreground">
                  {t('membershipStatus')}
                  <StatusPill
                    tone={
                      membershipStatus === 'active'
                        ? 'success'
                        : membershipStatus === 'inactive'
                          ? 'danger'
                          : 'pending'
                    }
                  >
                    {membershipStatus === 'active'
                      ? t('statusActive')
                      : membershipStatus === 'inactive'
                        ? t('statusInactive')
                        : t('statusVisitor')}
                  </StatusPill>
                </p>
              </div>
            </div>
            {membershipStatus === 'inactive' ? (
              <p className="mt-3 flex gap-2 text-sm text-muted-foreground">
                <Icon name="info" size={16} className="mt-0.5 shrink-0" />
                {t('inactiveNotice')}
              </p>
            ) : null}
          </div>
          <Button
            variant="gold"
            size="lg"
            block
            loading={saving}
            iconRight={saving ? undefined : 'arrow-right'}
            className="rounded-2xl font-semibold"
            onClick={() => void finish()}
          >
            {t('membershipContinue')}
          </Button>
        </section>
      ) : null}

      {step === 'done' ? (
        <section className="space-y-5 text-center">
          <h1 className="text-2xl font-semibold tracking-tight">{t('doneTitle')}</h1>
          <p className="text-sm text-muted-foreground">{t('doneBody')}</p>
          <Button
            variant="gold"
            size="lg"
            block
            iconRight="arrow-right"
            className="rounded-2xl font-semibold"
            onClick={() => {
              window.location.assign('/home');
            }}
          >
            {t('enterHome')}
          </Button>
        </section>
      ) : null}
    </div>
  );
}
