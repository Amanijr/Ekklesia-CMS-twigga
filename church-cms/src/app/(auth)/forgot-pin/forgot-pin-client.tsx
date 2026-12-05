'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type FormEvent } from 'react';
import {
  ApiError,
  apiFetch,
  normalizePhoneE164,
} from '@/app/_ekklesia/session';
import { Button, Field, Input } from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { cn } from '@/app/_ekklesia/ui/utils';
import { TANZANIA_PHONE_EXAMPLE_LOCAL } from '@/platform/phone';

type IdentifierKind = 'phone' | 'email';

export function ForgotPinClient(): React.ReactElement {
  const t = useTranslations('ForgotPin');
  const tSignIn = useTranslations('SignIn');
  const tCommon = useTranslations('Common');
  const [identifierKind, setIdentifierKind] = useState<IdentifierKind>('phone');
  const [identifier, setIdentifier] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  const identifierLabel = useMemo(
    () => (identifierKind === 'phone' ? tSignIn('phoneLabel') : tSignIn('emailLabel')),
    [identifierKind, tSignIn],
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setError(null);
    setFieldError(null);
    const trimmed =
      identifierKind === 'phone'
        ? normalizePhoneE164(identifier)
        : identifier.trim();
    if (trimmed === '') {
      setFieldError(
        identifierKind === 'phone' ? tSignIn('phoneRequired') : tSignIn('emailRequired'),
      );
      return;
    }
    if (identifierKind === 'phone' && !/^\+255[67]\d{8}$/.test(trimmed)) {
      setFieldError(tSignIn('phoneInvalid'));
      return;
    }
    if (
      identifierKind === 'email' &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
    ) {
      setFieldError(tSignIn('emailInvalid'));
      return;
    }

    setSubmitting(true);
    try {
      const body =
        identifierKind === 'phone'
          ? { phoneE164: trimmed }
          : { email: trimmed };
      await apiFetch('/api/v1/public/pin-recovery/request', {
        method: 'POST',
        json: body,
        skipDevAuth: true,
      });
      setSent(true);
    } catch (e) {
      if (e instanceof ApiError && e.status === 429) {
        setError(t('errorRateLimit'));
      } else if (e instanceof ApiError) {
        setError(e.message || t('errorGeneric'));
      } else {
        setError(t('errorNetwork'));
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (sent) {
    return (
      <div className="flex flex-col gap-4 text-center lg:text-left">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {t('sentTitle')}
        </h1>
        <p className="text-sm text-muted-foreground">{t('sentBody')}</p>
        <Link
          href="/sign-in"
          className="link-ink text-sm font-medium underline-offset-2 hover:underline focus-ring rounded-sm"
        >
          {t('backToSignIn')}
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="mb-8 text-center lg:text-left">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-[1.75rem]">
          {t('title')}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('subtitle')}</p>
      </div>

      <form className="flex flex-col gap-5" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <div
          role="tablist"
          aria-label={tSignIn('methodLabel')}
          className="flex rounded-xl border border-border bg-[color:var(--peach-soft)]/50 p-1"
        >
          {(
            [
              { id: 'phone', label: tSignIn('phone') },
              { id: 'email', label: tSignIn('email') },
            ] as const
          ).map((tab) => {
            const active = identifierKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setIdentifierKind(tab.id);
                  setIdentifier('');
                  setFieldError(null);
                }}
                className={cn(
                  'flex-1 rounded-lg py-2.5 text-sm font-medium transition-colors focus-ring',
                  active
                    ? 'bg-surface text-foreground shadow-card ring-1 ring-[color:var(--brand-gold-soft)]'
                    : 'text-muted-foreground hover:text-[color:var(--brand-gold-ink)]',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <Field label={identifierLabel} required error={fieldError ?? undefined}>
          <Input
            type={identifierKind === 'phone' ? 'tel' : 'email'}
            inputMode={identifierKind === 'phone' ? 'tel' : 'email'}
            autoComplete={identifierKind === 'phone' ? 'tel' : 'email'}
            placeholder={
              identifierKind === 'phone'
                ? TANZANIA_PHONE_EXAMPLE_LOCAL
                : tCommon('emailPlaceholder')
            }
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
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

      <p className="mt-8 text-center text-sm text-muted-foreground">
        <Link
          href="/sign-in"
          className="link-ink font-medium underline-offset-2 hover:underline focus-ring rounded-sm"
        >
          {t('backToSignIn')}
        </Link>
      </p>
    </div>
  );
}
