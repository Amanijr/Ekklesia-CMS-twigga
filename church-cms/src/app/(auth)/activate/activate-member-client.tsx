'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, Field, Input, Spinner } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';

export function ActivateMemberClient(): React.ReactElement {
  const t = useTranslations('ActivateMember');
  const tCommon = useTranslations('Common');
  const params = useSearchParams();
  const token = params.get('token') ?? '';
  const [peek, setPeek] = useState<{
    displayName: string;
    churchName: string | null;
  } | null>(null);
  const [peekError, setPeekError] = useState(false);
  const [loadingPeek, setLoadingPeek] = useState(Boolean(token));
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [doneChurch, setDoneChurch] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    void (async () => {
      try {
        const data = await apiFetch<{
          displayName: string;
          churchName: string | null;
        }>('/api/v1/public/member-invites/peek', {
          method: 'POST',
          json: { token },
          skipDevAuth: true,
        });
        if (!alive) return;
        setPeek(data);
      } catch {
        if (!alive) return;
        setPeekError(true);
      } finally {
        if (alive) setLoadingPeek(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    if (!/^\d{4,8}$/.test(pin)) {
      setError(t('pinInvalid'));
      return;
    }
    if (pin !== confirm) {
      setError(t('pinMismatch'));
      return;
    }
    setSubmitting(true);
    try {
      const result = await apiFetch<{ churchName: string | null }>(
        '/api/v1/public/member-invites/accept',
        {
          method: 'POST',
          json: { token, pin },
          skipDevAuth: true,
        },
      );
      setDoneChurch(result.churchName ?? t('fallbackChurch'));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setError(t('invalidBody'));
      } else if (e instanceof ApiError) {
        setError(e.message || t('errorGeneric'));
      } else {
        setError(t('errorNetwork'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (!token || peekError) {
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold tracking-tight">{t('invalidTitle')}</h1>
        <p className="text-sm text-muted-foreground">{t('invalidBody')}</p>
        <Link href="/sign-in" className="link-ink text-sm font-medium underline-offset-2 hover:underline">
          {t('signInLink')}
        </Link>
      </div>
    );
  }

  if (loadingPeek) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
        <Spinner size="md" />
      </div>
    );
  }

  if (doneChurch) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t('doneTitle')}</h1>
        <p className="text-sm text-muted-foreground">
          {t('doneBody', { church: doneChurch })}
        </p>
        <Link href="/sign-in" className="link-ink text-sm font-medium underline-offset-2 hover:underline">
          {t('signInLink')}
        </Link>
      </div>
    );
  }

  const churchName = peek?.churchName ?? t('fallbackChurch');

  return (
    <div className="flex flex-col">
      <div className="mb-8 text-center lg:text-left">
        {peek?.displayName ? (
          <p className="mb-2 text-sm font-medium text-[color:var(--brand-gold-ink)]">
            {t('welcomeName', { name: peek.displayName })}
          </p>
        ) : null}
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
          {t('title')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t('subtitle', { church: churchName })}
        </p>
      </div>

      <form className="flex flex-col gap-5" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <Field
          label={t('pinLabel')}
          required
          labelAccessory={
            <button
              type="button"
              onClick={() => setShowPin((v) => !v)}
              className="-my-3 -mr-2 inline-flex min-h-10 items-center gap-1 rounded-sm px-2 text-xs font-medium text-muted-foreground hover:text-[color:var(--brand-gold-ink)] focus-ring"
              aria-pressed={showPin}
            >
              <Icon name={showPin ? 'eye-off' : 'eye'} size={14} />
              {showPin ? tCommon('hide') : tCommon('show')}
            </button>
          }
        >
          <Input
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            autoComplete="new-password"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/[^\d]/g, ''))}
            maxLength={8}
          />
        </Field>
        <Field label={t('confirmLabel')} required>
          <Input
            type={showPin ? 'text' : 'password'}
            inputMode="numeric"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value.replace(/[^\d]/g, ''))}
            maxLength={8}
          />
        </Field>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2.5 text-sm text-[color:var(--danger-ink)]"
          >
            <Icon name="alert-circle" size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <Button type="submit" size="lg" block loading={submitting}>
          {submitting ? t('submitting') : t('submit')}
        </Button>
      </form>
    </div>
  );
}
