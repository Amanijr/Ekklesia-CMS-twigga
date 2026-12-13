'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import {
  ApiError,
  apiFetch,
  normalizePhoneE164,
  useSession,
} from '@/app/_ekklesia/session';
import {
  Avatar,
  Button,
  Dialog,
  DialogFooter,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  StatusPill,
  prepareImageForUpload,
  useToast,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { syncLocaleCookie } from '@/i18n/sync-locale-cookie';
import type { MemberMembership, MemberPerson } from '../_shared/api-types';

interface Affiliation {
  organisationalUnitId: string;
  name: string;
  roleInUnit: string | null;
  status: string;
}

interface MemberSession {
  id: string;
  current: boolean;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  activeChurchId: string | null;
}

interface FormState {
  phone: string;
  email: string;
  preferredLocale: 'en' | 'sw';
  directoryOptIn: boolean;
}

const EMPTY_FORM: FormState = {
  phone: '',
  email: '',
  preferredLocale: 'en',
  directoryOptIn: true,
};

function photoUrl(mediaId: string | null | undefined): string | null {
  return mediaId ? `/api/v1/media/${mediaId}/content` : null;
}

/**
 * Member Profile & Account — overview + settings rows (mockup), backed by
 * people/me, memberships/me, affiliations, prefs, and change-PIN.
 */
export function ProfileClient(): React.ReactElement {
  const t = useTranslations('Profile');
  const tLocale = useTranslations('Locale');
  const tShell = useTranslations('MemberShell');
  const { user, church } = useSession();
  const { push } = useToast();
  const router = useRouter();
  const editFormId = useId();
  const pinFormId = useId();

  const [person, setPerson] = useState<MemberPerson | null>(null);
  const [membership, setMembership] = useState<MemberMembership | null>(null);
  const [affiliations, setAffiliations] = useState<Affiliation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof FormState, string>>
  >({});
  const [saving, setSaving] = useState(false);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);

  const [securityOpen, setSecurityOpen] = useState(false);
  const [sessions, setSessions] = useState<MemberSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsError, setSessionsError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokingOthers, setRevokingOthers] = useState(false);

  const [pinOpen, setPinOpen] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPins, setShowPins] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSaving, setPinSaving] = useState(false);

  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [languageOpen, setLanguageOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [personResult, membershipResult, affResult] =
        await Promise.allSettled([
          apiFetch<MemberPerson>('/api/v1/people/me'),
          apiFetch<MemberMembership>('/api/v1/memberships/me'),
          apiFetch<{ data: Affiliation[] }>('/api/v1/people/me/affiliations'),
        ]);

      if (personResult.status === 'fulfilled') {
        const p = personResult.value;
        setPerson(p);
        const phone =
          p.contacts.find((c) => c.channel === 'phone' && c.isPrimary)?.value ??
          p.contacts.find((c) => c.channel === 'phone')?.value ??
          '';
        const email =
          p.contacts.find((c) => c.channel === 'email' && c.isPrimary)?.value ??
          p.contacts.find((c) => c.channel === 'email')?.value ??
          '';
        setForm({
          phone,
          email,
          preferredLocale: p.preferredLocale === 'sw' ? 'sw' : 'en',
          directoryOptIn: p.directoryOptIn,
        });
      } else {
        const reason = personResult.reason;
        if (reason instanceof ApiError && reason.status === 404) {
          setLoadError(t('notFound'));
        } else if (reason instanceof ApiError) {
          setLoadError(reason.message);
        } else {
          setLoadError(t('connection'));
        }
        setPerson(null);
      }

      if (membershipResult.status === 'fulfilled') {
        setMembership(membershipResult.value);
      } else {
        setMembership(null);
      }

      if (affResult.status === 'fulfilled') {
        setAffiliations(affResult.value.data ?? []);
      } else {
        setAffiliations([]);
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!photoFile) {
      setPhotoPreview(null);
      return;
    }
    const url = URL.createObjectURL(photoFile);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photoFile]);

  const primaryEmail = useMemo(() => {
    if (!person) return user?.email ?? null;
    return (
      person.contacts.find((c) => c.channel === 'email' && c.isPrimary)?.value ??
      person.contacts.find((c) => c.channel === 'email')?.value ??
      user?.email ??
      null
    );
  }, [person, user?.email]);

  const primaryPhone = useMemo(() => {
    if (!person) return user?.phoneE164 ?? null;
    return (
      person.contacts.find((c) => c.channel === 'phone' && c.isPrimary)?.value ??
      person.contacts.find((c) => c.channel === 'phone')?.value ??
      user?.phoneE164 ??
      null
    );
  }, [person, user?.phoneE164]);

  const membershipLabel = (status: string | undefined): string => {
    if (status === 'active') return t('statusActive');
    if (status === 'inactive') return t('statusInactive');
    if (status === 'visitor') return t('statusVisitor');
    return t('memberInProgress');
  };

  function openView(): void {
    if (!person) return;
    setViewOpen(true);
  }

  function openEdit(): void {
    if (!person) return;
    setViewOpen(false);
    setFieldErrors({});
    setPhotoFile(null);
    setRemovePhoto(false);
    setEditOpen(true);
  }

  async function saveProfile(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!person) return;
    const nextErrors: typeof fieldErrors = {};
    if (form.phone.trim()) {
      const normalized = normalizePhoneE164(form.phone);
      if (!/^\+255[67]\d{8}$/.test(normalized)) {
        nextErrors.phone = t('phoneInvalid');
      }
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      nextErrors.email = t('emailInvalid');
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      let photoMediaId: string | null | undefined;
      if (removePhoto) {
        photoMediaId = null;
      } else if (photoFile) {
        const prepared = await prepareImageForUpload(photoFile);
        const body = new FormData();
        body.append('file', prepared);
        body.append('kind', 'person_photo');
        const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
          method: 'POST',
          body,
        });
        photoMediaId = uploaded.id;
      }

      const patch: Record<string, unknown> = {
        phoneE164: form.phone.trim()
          ? normalizePhoneE164(form.phone)
          : null,
        email: form.email.trim() || null,
        preferredLocale: form.preferredLocale,
        directoryOptIn: form.directoryOptIn,
      };
      if (photoMediaId !== undefined) patch.photoMediaId = photoMediaId;

      const updated = await apiFetch<MemberPerson>('/api/v1/people/me', {
        method: 'PATCH',
        json: patch,
      });
      setPerson(updated);
      await syncLocaleCookie(form.preferredLocale);
      setEditOpen(false);
      push({ tone: 'success', title: t('savedTitle'), message: t('savedBody') });
      await load();
    } catch (e) {
      push({
        tone: 'danger',
        title: t('saveFailTitle'),
        message: e instanceof ApiError ? e.message : t('saveFailBody'),
      });
    } finally {
      setSaving(false);
    }
  }

  async function saveLanguageOnly(): Promise<void> {
    setSaving(true);
    try {
      await apiFetch('/api/v1/people/me', {
        method: 'PATCH',
        json: { preferredLocale: form.preferredLocale },
      });
      const changed = await syncLocaleCookie(form.preferredLocale);
      setLanguageOpen(false);
      push({ tone: 'success', title: t('savedTitle'), message: t('savedBody') });
      if (changed) window.location.reload();
      else await load();
    } catch (e) {
      push({
        tone: 'danger',
        title: t('saveFailTitle'),
        message: e instanceof ApiError ? e.message : t('saveFailBody'),
      });
    } finally {
      setSaving(false);
    }
  }

  async function savePrivacyOnly(): Promise<void> {
    setSaving(true);
    try {
      const updated = await apiFetch<MemberPerson>('/api/v1/people/me', {
        method: 'PATCH',
        json: { directoryOptIn: form.directoryOptIn },
      });
      setPerson(updated);
      setPrivacyOpen(false);
      push({ tone: 'success', title: t('savedTitle'), message: t('savedBody') });
    } catch (e) {
      push({
        tone: 'danger',
        title: t('saveFailTitle'),
        message: e instanceof ApiError ? e.message : t('saveFailBody'),
      });
    } finally {
      setSaving(false);
    }
  }

  const loadSessions = useCallback(async (): Promise<void> => {
    setSessionsLoading(true);
    setSessionsError(null);
    try {
      const res = await apiFetch<{ data: MemberSession[] }>(
        '/api/v1/auth/sessions',
      );
      setSessions(res.data ?? []);
    } catch (e) {
      setSessionsError(
        e instanceof ApiError ? e.message : t('sessionsLoadFail'),
      );
    } finally {
      setSessionsLoading(false);
    }
  }, [t]);

  function openSecurity(): void {
    setSecurityOpen(true);
    void loadSessions();
  }

  async function revokeSession(sessionId: string, isCurrent: boolean): Promise<void> {
    setRevokingId(sessionId);
    try {
      const res = await apiFetch<{ revoked: true; signedOut: boolean }>(
        `/api/v1/auth/sessions/${sessionId}`,
        { method: 'DELETE' },
      );
      if (res.signedOut || isCurrent) {
        push({
          tone: 'success',
          title: t('sessionRevokedTitle'),
          message: t('sessionSignedOutBody'),
        });
        router.push('/sign-in');
        return;
      }
      push({
        tone: 'success',
        title: t('sessionRevokedTitle'),
        message: t('sessionRevokedBody'),
      });
      await loadSessions();
    } catch (e) {
      push({
        tone: 'danger',
        title: t('sessionRevokeFailTitle'),
        message: e instanceof ApiError ? e.message : t('sessionRevokeFailBody'),
      });
    } finally {
      setRevokingId(null);
    }
  }

  async function revokeOtherSessions(): Promise<void> {
    setRevokingOthers(true);
    try {
      const res = await apiFetch<{ revokedCount: number }>(
        '/api/v1/auth/sessions',
        { method: 'DELETE' },
      );
      push({
        tone: 'success',
        title: t('othersRevokedTitle'),
        message: t('othersRevokedBody', { count: res.revokedCount }),
      });
      await loadSessions();
    } catch (e) {
      push({
        tone: 'danger',
        title: t('sessionRevokeFailTitle'),
        message: e instanceof ApiError ? e.message : t('sessionRevokeFailBody'),
      });
    } finally {
      setRevokingOthers(false);
    }
  }

  async function submitChangePin(event: FormEvent): Promise<void> {
    event.preventDefault();
    setPinError(null);
    if (!/^\d{4,8}$/.test(currentPin) || !/^\d{4,8}$/.test(newPin)) {
      setPinError(t('pinInvalid'));
      return;
    }
    if (newPin !== confirmPin) {
      setPinError(t('pinMismatch'));
      return;
    }
    if (currentPin === newPin) {
      setPinError(t('pinSame'));
      return;
    }
    setPinSaving(true);
    try {
      await apiFetch('/api/v1/auth/change-pin', {
        method: 'POST',
        json: { currentPin, newPin },
      });
      setPinOpen(false);
      setSecurityOpen(false);
      push({
        tone: 'success',
        title: t('pinChangedTitle'),
        message: t('pinChangedBody'),
      });
      router.push('/sign-in');
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        setPinError(t('pinCurrentWrong'));
      } else {
        setPinError(e instanceof ApiError ? e.message : t('pinChangeFail'));
      }
    } finally {
      setPinSaving(false);
    }
  }

  async function signOut(): Promise<void> {
    try {
      await apiFetch('/api/v1/auth/logout', {
        method: 'POST',
        skipDevAuth: true,
      });
    } catch {
      // still redirect
    }
    router.push('/sign-in');
  }

  if (loading && !person) {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton size="heading" className="w-48" />
        <Skeleton size="block" />
        <Skeleton size="block" />
      </div>
    );
  }

  if (!person) {
    return (
      <EmptyState
        icon="user"
        title={loadError ? t('unavailable') : t('notSetup')}
        description={loadError ?? t('notSetupBody')}
        action={
          <Button variant="secondary" onClick={() => void load()}>
            {tShell('tryAgain')}
          </Button>
        }
      />
    );
  }

  const avatarSrc = removePhoto
    ? null
    : photoPreview ?? photoUrl(person.photoMediaId);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-6 pb-4">
      {/* Mockup chrome: back · gear */}
      <header className="flex items-center justify-between px-1 pt-1">
        <Link
          href="/home"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-surface-muted focus-ring"
          aria-label={t('backHome')}
        >
          <Icon name="chevron-left" size={22} />
        </Link>
        <button
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full text-foreground hover:bg-surface-muted focus-ring"
          aria-label={t('openSettings')}
          onClick={() => openSecurity()}
        >
          <Icon name="settings" size={22} />
        </button>
      </header>

      {/* Hero: tap photo to view · Edit Profile to change */}
      <section className="flex flex-col items-center px-2 text-center">
        <button
          type="button"
          onClick={openView}
          className="rounded-full focus-ring active:opacity-90"
          aria-label={t('viewProfile')}
        >
          <Avatar
            name={person.displayName}
            src={photoUrl(person.photoMediaId)}
            size="xl"
            ring
            className="!h-[7.5rem] !w-[7.5rem] text-3xl shadow-sm"
          />
        </button>
        <h1 className="mt-5 text-[1.65rem] font-semibold leading-tight tracking-tight text-foreground">
          {person.displayName}
        </h1>
        {primaryEmail ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{primaryEmail}</p>
        ) : primaryPhone ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{primaryPhone}</p>
        ) : null}
        <Button
          variant="gold"
          size="md"
          className="mt-5 min-w-[10.5rem] rounded-xl px-6"
          onClick={openEdit}
        >
          {t('editProfile')}
        </Button>
      </section>

      {/* Settings list — icon · title+desc · chevron */}
      <section className="px-0.5">
        <ul className="overflow-hidden rounded-2xl border border-border/50 bg-surface">
          <SettingsRow
            icon="lock"
            title={t('securityRow')}
            description={t('securityRowDesc')}
            onClick={() => openSecurity()}
          />
          <SettingsRow
            icon="bell"
            title={t('notificationsRow')}
            description={t('notificationsRowDesc')}
            href="/notifications"
          />
          <SettingsRow
            icon="globe"
            title={t('languageRow')}
            description={
              form.preferredLocale === 'sw' ? tLocale('sw') : tLocale('en')
            }
            onClick={() => setLanguageOpen(true)}
          />
          <SettingsRow
            icon="eye"
            title={t('privacyRow')}
            description={t('privacyRowDesc')}
            onClick={() => setPrivacyOpen(true)}
          />
          <SettingsRow
            icon="church"
            title={t('membershipRow')}
            description={church?.name ?? t('membershipRowDesc')}
            href="/church"
          />
        </ul>
      </section>

      <div className="px-1 pt-2">
        <Button
          variant="ghost"
          block
          iconLeft="logout"
          className="text-muted-foreground"
          onClick={() => void signOut()}
        >
          {t('signOut')}
        </Button>
      </div>

      <Dialog
        open={viewOpen}
        onClose={() => setViewOpen(false)}
        title={t('viewProfile')}
        size="sm"
      >
        <div className="flex flex-col items-center gap-4 text-center">
          {photoUrl(person.photoMediaId) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photoUrl(person.photoMediaId)!}
              alt={person.displayName}
              className="h-56 w-56 rounded-full object-cover shadow-md ring-2 ring-[color:var(--brand-gold-soft)]"
            />
          ) : (
            <Avatar
              name={person.displayName}
              size="xl"
              ring
              className="!h-56 !w-56 text-5xl"
            />
          )}
          <div className="space-y-1">
            <p className="text-lg font-semibold text-foreground">
              {person.displayName}
            </p>
            {primaryEmail ? (
              <p className="text-sm text-muted-foreground">{primaryEmail}</p>
            ) : null}
            {primaryPhone ? (
              <p className="text-sm text-muted-foreground">{primaryPhone}</p>
            ) : null}
            {membership ? (
              <p className="pt-1 text-xs text-muted-foreground">
                {membershipLabel(membership.status)}
                {church?.name ? ` · ${church.name}` : ''}
              </p>
            ) : null}
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            onClick={() => setViewOpen(false)}
          >
            {t('close')}
          </Button>
          <Button type="button" variant="gold" onClick={openEdit}>
            {t('editProfile')}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={editOpen}
        onClose={() => !saving && setEditOpen(false)}
        title={t('editProfile')}
        description={t('editProfileDesc')}
      >
        <form
          id={editFormId}
          className="flex flex-col gap-4"
          onSubmit={(e) => void saveProfile(e)}
        >
          <div className="flex flex-col items-center gap-3">
            <Avatar
              name={person.displayName}
              src={avatarSrc}
              size="xl"
            />
            <div className="flex flex-wrap justify-center gap-2">
              <label className="inline-flex cursor-pointer">
                <span className="sr-only">{t('changePhoto')}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setPhotoFile(file);
                    setRemovePhoto(false);
                  }}
                />
                <span className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-3 text-sm font-medium hover:bg-surface-muted">
                  {t('changePhoto')}
                </span>
              </label>
              {(person.photoMediaId || photoFile) && !removePhoto ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPhotoFile(null);
                    setRemovePhoto(true);
                  }}
                >
                  {t('removePhoto')}
                </Button>
              ) : null}
            </div>
          </div>

          <Field label={t('phone')} hint={t('phoneHint')} error={fieldErrors.phone}>
            <Input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              autoComplete="tel"
            />
          </Field>
          <Field label={t('email')} hint={t('emailHint')} error={fieldErrors.email}>
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              autoComplete="email"
            />
          </Field>
          <Field label={t('language')} hint={t('languageHint')}>
            <Select
              value={form.preferredLocale}
              onChange={(e) =>
                setForm({
                  ...form,
                  preferredLocale: e.target.value === 'sw' ? 'sw' : 'en',
                })
              }
            >
              <option value="en">{tLocale('en')}</option>
              <option value="sw">{tLocale('sw')}</option>
            </Select>
          </Field>
          <label className="flex items-start gap-3 rounded-md border border-border bg-surface px-3 py-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 rounded border-border"
              checked={form.directoryOptIn}
              onChange={(e) =>
                setForm({ ...form, directoryOptIn: e.target.checked })
              }
            />
            <span>
              <span className="font-medium text-foreground">
                {t('directoryOptIn')}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {t('directoryHint')}
              </span>
            </span>
          </label>
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => setEditOpen(false)}
          >
            {t('discard')}
          </Button>
          <Button type="submit" form={editFormId} loading={saving}>
            {t('saveChanges')}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={securityOpen}
        onClose={() =>
          !revokingId && !revokingOthers && setSecurityOpen(false)
        }
        title={t('securityTitle')}
        description={t('securityDesc')}
      >
        <div className="flex flex-col gap-4">
          <Button
            type="button"
            variant="secondary"
            iconLeft="lock"
            onClick={() => {
              setCurrentPin('');
              setNewPin('');
              setConfirmPin('');
              setPinError(null);
              setPinOpen(true);
            }}
          >
            {t('changePinTitle')}
          </Button>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-foreground">
                {t('sessionsTitle')}
              </h4>
              {sessions.some((s) => !s.current) ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  loading={revokingOthers}
                  onClick={() => void revokeOtherSessions()}
                >
                  {t('signOutOthers')}
                </Button>
              ) : null}
            </div>
            {sessionsLoading ? (
              <Skeleton size="block" className="h-24 w-full" />
            ) : sessionsError ? (
              <p className="text-sm text-[color:var(--danger-ink)]">
                {sessionsError}
              </p>
            ) : sessions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {t('sessionsEmpty')}
              </p>
            ) : (
              <ul className="overflow-hidden rounded-lg border border-border">
                {sessions.map((s) => (
                  <li
                    key={s.id}
                    className="flex items-start justify-between gap-3 border-b border-border px-3 py-3 text-sm last:border-b-0"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        {summarizeUserAgent(s.userAgent, t('unknownDevice'))}
                        {s.current ? (
                          <span className="ml-2 text-xs font-normal text-[color:var(--brand-gold-ink)]">
                            {t('thisDevice')}
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {s.ipAddress ? `${s.ipAddress} · ` : ''}
                        {formatSessionWhen(s.createdAt)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      loading={revokingId === s.id}
                      disabled={revokingId != null || revokingOthers}
                      onClick={() => void revokeSession(s.id, s.current)}
                    >
                      {s.current ? t('signOut') : t('revokeSession')}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => setSecurityOpen(false)}>
            {t('close')}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={pinOpen}
        onClose={() => !pinSaving && setPinOpen(false)}
        title={t('changePinTitle')}
        description={t('changePinDesc')}
      >
        <form
          id={pinFormId}
          className="flex flex-col gap-4"
          onSubmit={(e) => void submitChangePin(e)}
        >
          <Field
            label={t('currentPin')}
            required
            labelAccessory={
              <button
                type="button"
                className="text-xs font-medium text-muted-foreground"
                onClick={() => setShowPins((v) => !v)}
              >
                {showPins ? t('hidePin') : t('showPin')}
              </button>
            }
          >
            <Input
              type={showPins ? 'text' : 'password'}
              inputMode="numeric"
              value={currentPin}
              onChange={(e) =>
                setCurrentPin(e.target.value.replace(/[^\d]/g, ''))
              }
              maxLength={8}
              autoComplete="current-password"
            />
          </Field>
          <Field label={t('newPin')} required>
            <Input
              type={showPins ? 'text' : 'password'}
              inputMode="numeric"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/[^\d]/g, ''))}
              maxLength={8}
              autoComplete="new-password"
            />
          </Field>
          <Field label={t('confirmPin')} required>
            <Input
              type={showPins ? 'text' : 'password'}
              inputMode="numeric"
              value={confirmPin}
              onChange={(e) =>
                setConfirmPin(e.target.value.replace(/[^\d]/g, ''))
              }
              maxLength={8}
              autoComplete="new-password"
            />
          </Field>
          {pinError ? (
            <p role="alert" className="text-sm text-[color:var(--danger-ink)]">
              {pinError}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={pinSaving}
            onClick={() => setPinOpen(false)}
          >
            {t('discard')}
          </Button>
          <Button type="submit" form={pinFormId} loading={pinSaving}>
            {t('savePin')}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={languageOpen}
        onClose={() => !saving && setLanguageOpen(false)}
        title={t('languageRow')}
        description={t('languageHint')}
      >
        <Field label={t('language')}>
          <Select
            value={form.preferredLocale}
            onChange={(e) =>
              setForm({
                ...form,
                preferredLocale: e.target.value === 'sw' ? 'sw' : 'en',
              })
            }
          >
            <option value="en">{tLocale('en')}</option>
            <option value="sw">{tLocale('sw')}</option>
          </Select>
        </Field>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => setLanguageOpen(false)}
          >
            {t('discard')}
          </Button>
          <Button loading={saving} onClick={() => void saveLanguageOnly()}>
            {t('saveChanges')}
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={privacyOpen}
        onClose={() => !saving && setPrivacyOpen(false)}
        title={t('privacyRow')}
        description={t('directoryPrivacy')}
      >
        <label className="flex items-start gap-3 rounded-md border border-border bg-surface px-3 py-3 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 rounded border-border"
            checked={form.directoryOptIn}
            onChange={(e) =>
              setForm({ ...form, directoryOptIn: e.target.checked })
            }
          />
          <span>
            <span className="font-medium text-foreground">
              {t('directoryOptIn')}
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {t('directoryHint')}
            </span>
          </span>
        </label>
        <DialogFooter>
          <Button
            type="button"
            variant="secondary"
            disabled={saving}
            onClick={() => setPrivacyOpen(false)}
          >
            {t('discard')}
          </Button>
          <Button loading={saving} onClick={() => void savePrivacyOnly()}>
            {t('saveChanges')}
          </Button>
        </DialogFooter>
      </Dialog>

    </div>
  );
}

function SettingsRow(props: {
  icon: Parameters<typeof Icon>[0]['name'];
  title: string;
  description?: string;
  href?: string;
  onClick?: () => void;
}): React.ReactElement {
  const className =
    'flex w-full items-center gap-3.5 border-b border-border/60 px-4 py-4 text-left last:border-b-0 active:bg-surface-muted/70 hover:bg-surface-muted/50 focus-ring';
  const inner = (
    <>
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--brand-gold-tint)] text-[color:var(--brand-gold-ink)]">
        <Icon name={props.icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[0.95rem] font-semibold text-foreground">
          {props.title}
        </span>
        {props.description ? (
          <span className="mt-0.5 block truncate text-xs leading-snug text-muted-foreground">
            {props.description}
          </span>
        ) : null}
      </span>
      <Icon
        name="chevron-right"
        size={18}
        className="shrink-0 text-muted-foreground/80"
      />
    </>
  );
  if (props.href) {
    return (
      <li>
        <Link href={props.href} className={className}>
          {inner}
        </Link>
      </li>
    );
  }
  return (
    <li>
      <button type="button" className={className} onClick={props.onClick}>
        {inner}
      </button>
    </li>
  );
}

function summarizeUserAgent(
  ua: string | null,
  fallback: string,
): string {
  if (!ua) return fallback;
  if (/iPhone|iPad/i.test(ua)) return 'iOS';
  if (/Android/i.test(ua)) return 'Android';
  if (/Macintosh|Mac OS/i.test(ua)) return 'macOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Linux/i.test(ua)) return 'Linux';
  return ua.length > 48 ? `${ua.slice(0, 45)}…` : ua;
}

function formatSessionWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}
