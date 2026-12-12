'use client';

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiError, useLoadEffect } from '@/app/_ekklesia/session';
import Link from 'next/link';
import {
  Avatar,
  AvatarCropDialog,
  Button,
  Dialog,
  DialogFooter,
  EmptyState,
  Field,
  FilePickerButton,
  Input,
  PageHeader,
  Panel,
  Select,
  Skeleton,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Textarea,
  imageUrlToFile,
  useToast,
  useObjectUrl,
  buttonClassName,
} from '@/app/_ekklesia/ui';
import { Icon } from '@/app/_ekklesia/icons';
import { cn } from '@/app/_ekklesia/ui/utils';
import { ChurchThemePreview } from '@/app/_ekklesia/brand/church-theme-preview';

interface ChurchProfile {
  id: string;
  name: string;
  shortName: string | null;
  displayName: string | null;
  slug: string;
  timezone: string;
  defaultLocale: string;
  logoMediaId?: string | null;
  logoUrl?: string | null;
  coverMediaId?: string | null;
  coverUrl?: string | null;
}

interface ServiceScheduleDraft {
  id: string;
  name: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  location: string;
  description: string;
}

interface ResolvedSettings {
  branding: {
    productName: string;
    logoMediaId: string | null;
    coverMediaId?: string | null;
    primaryColor: string | null;
    secondaryColor: string | null;
    accentColor: string | null;
  };
  serviceSchedules?: ServiceScheduleDraft[];
  identity: {
    description: string | null;
    category: string | null;
    vision: string | null;
    mission: string | null;
    mandate: string | null;
    motto: string | null;
    secondaryMotto: string | null;
    coreValues: string | null;
    history: string | null;
  };
  contact: {
    primaryContactName: string | null;
    email: string | null;
    phone: string | null;
    alternatePhone: string | null;
    alternateEmail: string | null;
  };
  location: {
    country: string | null;
    region: string | null;
    city: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    postalCode: string | null;
  };
  presence: {
    website: string | null;
    facebook: string | null;
    instagram: string | null;
    youtube: string | null;
    twitter: string | null;
    telegram: string | null;
    tiktok: string | null;
  };
  terminology: {
    organisationalUnitSingular: string;
    organisationalUnitPlural: string;
    membershipLabel: string;
  };
  modules: Record<string, boolean>;
  workflows: { announcementDualControl: boolean };
  thresholds?: {
    adulthoodAgeYears?: number;
    expenseReceiptRequiredMinMinor?: number | null;
  };
}

const TIMEZONES = [
  'Africa/Dar_es_Salaam',
  'Africa/Nairobi',
  'Africa/Kampala',
  'Africa/Johannesburg',
  'UTC',
] as const;

const LOCALE_VALUES = ['en', 'sw'] as const;

const MODULE_IDS = [
  'people',
  'membership',
  'organisation',
  'events',
  'attendance',
  'finance',
  'messaging',
  'governance',
] as const;

const MODULE_LABEL_KEYS = {
  people: 'modulePeople',
  membership: 'moduleMembership',
  organisation: 'moduleOrganisation',
  events: 'moduleEvents',
  attendance: 'moduleAttendance',
  finance: 'moduleFinance',
  messaging: 'moduleMessaging',
  governance: 'moduleGovernance',
} as const;

const SCHEDULE_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

function newScheduleId(): string {
  return `sch-${Math.random().toString(36).slice(2, 10)}`;
}

function empty(v: string | null | undefined): string {
  return v ?? '';
}

/**
 * Sectioned church profile editor (General, Identity, Branding, Contact,
 * Location, Online, Experience). Roles/Access remain on the parent settings page.
 */
export function ChurchProfileForm(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tc = useTranslations('Common');
  const ts = useTranslations('AdminSettings');
  const tl = useTranslations('ApprovalLifecycle');
  const { push } = useToast();
  const formId = useId();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [section, setSection] = useState('general');
  const [previewTab, setPreviewTab] = useState('about');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [logoManageOpen, setLogoManageOpen] = useState(false);
  const [logoCropOpen, setLogoCropOpen] = useState(false);
  const [logoCropSource, setLogoCropSource] = useState<File | null>(null);

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [slug, setSlug] = useState('');
  const [timezone, setTimezone] = useState('Africa/Dar_es_Salaam');
  const [defaultLocale, setDefaultLocale] = useState('en');
  const [logoMediaId, setLogoMediaId] = useState<string | null>(null);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoBusy, setLogoBusy] = useState(false);
  const [coverMediaId, setCoverMediaId] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  /** Forces empty preview even if a stale URL/cache remains. */
  const [coverCleared, setCoverCleared] = useState(false);
  const [schedules, setSchedules] = useState<ServiceScheduleDraft[]>([]);

  const [productName, setProductName] = useState('Ekklesia');
  const [primaryColor, setPrimaryColor] = useState('');
  const [secondaryColor, setSecondaryColor] = useState('');
  const [accentColor, setAccentColor] = useState('');

  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [vision, setVision] = useState('');
  const [mission, setMission] = useState('');
  const [mandate, setMandate] = useState('');
  const [motto, setMotto] = useState('');
  const [secondaryMotto, setSecondaryMotto] = useState('');
  const [coreValues, setCoreValues] = useState('');
  const [history, setHistory] = useState('');

  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [altEmail, setAltEmail] = useState('');

  const [country, setCountry] = useState('');
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [address1, setAddress1] = useState('');
  const [address2, setAddress2] = useState('');
  const [postal, setPostal] = useState('');

  const [website, setWebsite] = useState('');
  const [facebook, setFacebook] = useState('');
  const [instagram, setInstagram] = useState('');
  const [youtube, setYoutube] = useState('');
  const [twitter, setTwitter] = useState('');
  const [telegram, setTelegram] = useState('');
  const [tiktok, setTiktok] = useState('');

  const [unitSingular, setUnitSingular] = useState('Ministry');
  const [unitPlural, setUnitPlural] = useState('Ministries');
  const [membershipLabel, setMembershipLabel] = useState('Membership');
  const [modules, setModules] = useState<Record<string, boolean>>({
    people: true,
    membership: true,
    organisation: true,
    events: true,
    attendance: true,
    finance: true,
    messaging: true,
    governance: true,
  });
  const [dualControl, setDualControl] = useState(true);
  const [receiptThresholdTzs, setReceiptThresholdTzs] = useState('');

  const markDirty = (): void => setDirty(true);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError(null);
    try {
      const [church, settingsPayload] = await Promise.all([
        apiFetch<ChurchProfile>('/api/v1/churches/current'),
        apiFetch<{ resolved?: ResolvedSettings }>(
          '/api/v1/churches/current/settings',
        ),
      ]);
      setName(church.name);
      setShortName(church.shortName ?? '');
      setDisplayName(church.displayName ?? '');
      setSlug(church.slug);
      setTimezone(church.timezone);
      setDefaultLocale(church.defaultLocale);
      setLogoMediaId(church.logoMediaId ?? null);
      setLogoUrl(
        church.logoUrl ??
          (church.logoMediaId
            ? `/api/v1/media/${church.logoMediaId}/content`
            : null),
      );
      setLogoFile(null);
      setCoverFile(null);
      const r = settingsPayload.resolved;
      // Settings branding is the source of truth for cover (not a stale church URL).
      const coverId =
        r?.branding.coverMediaId ?? church.coverMediaId ?? null;
      setCoverMediaId(coverId);
      setCoverUrl(coverId ? `/api/v1/media/${coverId}/content` : null);
      setCoverCleared(!coverId);
      if (r) {
        setProductName(r.branding.productName);
        setSchedules(
          (r.serviceSchedules ?? []).map((s, i) => ({
            id: s.id || `schedule-${i + 1}`,
            name: s.name,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime ?? '',
            location: s.location ?? '',
            description: s.description ?? '',
          })),
        );
        setPrimaryColor(empty(r.branding.primaryColor));
        setSecondaryColor(empty(r.branding.secondaryColor));
        setAccentColor(empty(r.branding.accentColor));
        setDescription(empty(r.identity.description));
        setCategory(empty(r.identity.category));
        setVision(empty(r.identity.vision));
        setMission(empty(r.identity.mission));
        setMandate(empty(r.identity.mandate));
        setMotto(empty(r.identity.motto));
        setSecondaryMotto(empty(r.identity.secondaryMotto));
        setCoreValues(empty(r.identity.coreValues));
        setHistory(empty(r.identity.history));
        setContactName(empty(r.contact.primaryContactName));
        setEmail(empty(r.contact.email));
        setPhone(empty(r.contact.phone));
        setAltPhone(empty(r.contact.alternatePhone));
        setAltEmail(empty(r.contact.alternateEmail));
        setCountry(empty(r.location.country));
        setRegion(empty(r.location.region));
        setCity(empty(r.location.city));
        setAddress1(empty(r.location.addressLine1));
        setAddress2(empty(r.location.addressLine2));
        setPostal(empty(r.location.postalCode));
        setWebsite(empty(r.presence.website));
        setFacebook(empty(r.presence.facebook));
        setInstagram(empty(r.presence.instagram));
        setYoutube(empty(r.presence.youtube));
        setTwitter(empty(r.presence.twitter));
        setTelegram(empty(r.presence.telegram));
        setTiktok(empty(r.presence.tiktok));
        setUnitSingular(r.terminology.organisationalUnitSingular);
        setUnitPlural(r.terminology.organisationalUnitPlural);
        setMembershipLabel(r.terminology.membershipLabel);
        setModules(r.modules);
        setDualControl(r.workflows.announcementDualControl);
        setReceiptThresholdTzs(
          r.thresholds?.expenseReceiptRequiredMinMinor != null
            ? String(r.thresholds.expenseReceiptRequiredMinMinor / 100)
            : '',
        );
      }
      setDirty(false);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : ts('unableLoadProfile'),
      );
    } finally {
      setLoading(false);
    }
  }, [ts]);

  useLoadEffect(load);

  const logoPreviewUrl = useObjectUrl(logoFile);
  const coverPreviewUrl = useObjectUrl(coverFile);

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent): void => {
      if (!dirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);

  const uploadLogoIfNeeded = async (): Promise<string | null> => {
    if (!logoFile) return logoMediaId;
    setLogoBusy(true);
    try {
      const form = new FormData();
      form.append('file', logoFile);
      form.append('kind', 'church_logo');
      const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
        method: 'POST',
        body: form,
      });
      return uploaded.id;
    } finally {
      setLogoBusy(false);
    }
  };

  const uploadCoverIfNeeded = async (): Promise<string | null> => {
    if (!coverFile) return coverMediaId;
    setLogoBusy(true);
    try {
      const form = new FormData();
      form.append('file', coverFile);
      form.append('kind', 'church_cover');
      const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
        method: 'POST',
        body: form,
      });
      return uploaded.id;
    } finally {
      setLogoBusy(false);
    }
  };

  const openLogoPicker = (): void => {
    logoInputRef.current?.click();
  };

  const beginLogoCrop = async (source?: File | null): Promise<void> => {
    try {
      let file = source ?? logoFile;
      if (!file) {
        const url = logoPreviewUrl || logoUrl;
        if (!url) {
          openLogoPicker();
          return;
        }
        file = await imageUrlToFile(url, 'church-logo.jpg');
      }
      setLogoCropSource(file);
      setLogoCropOpen(true);
      setLogoManageOpen(false);
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof Error ? err.message : ts('couldNotLoadLogo'),
      });
    }
  };

  const applyLogoFile = async (file: File, persist: boolean): Promise<void> => {
    setLogoFile(file);
    setLogoMediaId(null);
    markDirty();
    if (!persist) return;
    setSaving(true);
    setLogoBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', 'church_logo');
      const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
        method: 'POST',
        body: form,
      });
      await apiFetch('/api/v1/churches/current/settings', {
        method: 'PATCH',
        json: {
          settings: {
            branding: {
              productName: productName.trim() || 'Ekklesia',
              logoMediaId: uploaded.id,
              coverMediaId,
              primaryColor: primaryColor.trim() || null,
              secondaryColor: secondaryColor.trim() || null,
              accentColor: accentColor.trim() || null,
            },
          },
        },
      });
      window.dispatchEvent(new Event('ek-session-refresh'));
      setDirty(false);
      push({ tone: 'success', message: ts('logoUpdated') });
      await load();
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ts('couldNotSaveLogo'),
      });
    } finally {
      setLogoBusy(false);
      setSaving(false);
    }
  };

  const removeLogoPhoto = async (persist: boolean): Promise<void> => {
    setLogoFile(null);
    setLogoMediaId(null);
    setLogoUrl(null);
    setLogoManageOpen(false);
    markDirty();
    if (!persist) return;
    setSaving(true);
    try {
      await apiFetch('/api/v1/churches/current/settings', {
        method: 'PATCH',
        json: {
          settings: {
            branding: {
              productName: productName.trim() || 'Ekklesia',
              logoMediaId: null,
              coverMediaId,
              primaryColor: primaryColor.trim() || null,
              secondaryColor: secondaryColor.trim() || null,
              accentColor: accentColor.trim() || null,
            },
          },
        },
      });
      window.dispatchEvent(new Event('ek-session-refresh'));
      setDirty(false);
      push({ tone: 'success', message: ts('logoRemoved') });
      await load();
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ts('couldNotSaveLogo'),
      });
    } finally {
      setSaving(false);
    }
  };

  const removeCoverPhoto = async (): Promise<void> => {
    // Clear preview immediately so the UI cannot stay stuck on the old image.
    setCoverFile(null);
    setCoverMediaId(null);
    setCoverUrl(null);
    setCoverCleared(true);
    markDirty();
    setSaving(true);
    try {
      await apiFetch('/api/v1/churches/current/settings', {
        method: 'PATCH',
        json: {
          settings: {
            branding: {
              coverMediaId: null,
            },
          },
        },
      });
      window.dispatchEvent(new Event('ek-session-refresh'));
      setDirty(false);
      push({ tone: 'success', message: ts('coverRemoved') });
      await load();
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ts('couldNotSaveCover'),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      const nextLogoId = await uploadLogoIfNeeded();
      const nextCoverId = await uploadCoverIfNeeded();
      await apiFetch('/api/v1/churches/current', {
        method: 'PATCH',
        json: {
          name: name.trim(),
          shortName: shortName.trim() || null,
          displayName: displayName.trim() || null,
          slug: slug.trim(),
          timezone,
          defaultLocale,
        },
      });
      await apiFetch('/api/v1/churches/current/settings', {
        method: 'PATCH',
        json: {
          settings: {
            branding: {
              productName: productName.trim() || 'Ekklesia',
              logoMediaId: nextLogoId,
              coverMediaId: nextCoverId,
              primaryColor: primaryColor.trim() || null,
              secondaryColor: secondaryColor.trim() || null,
              accentColor: accentColor.trim() || null,
            },
            serviceSchedules: schedules
              .filter((s) => s.name.trim() && s.startTime.trim())
              .map((s) => ({
                id: s.id,
                name: s.name.trim(),
                dayOfWeek: s.dayOfWeek,
                startTime: s.startTime.trim(),
                endTime: s.endTime.trim() || null,
                location: s.location.trim() || null,
                description: s.description.trim() || null,
              })),
            identity: {
              description: description.trim(),
              category: category.trim(),
              vision: vision.trim(),
              mission: mission.trim(),
              mandate: mandate.trim(),
              motto: motto.trim(),
              secondaryMotto: secondaryMotto.trim(),
              coreValues: coreValues.trim(),
              history: history.trim(),
            },
            contact: {
              primaryContactName: contactName.trim(),
              email: email.trim(),
              phone: phone.trim(),
              alternatePhone: altPhone.trim(),
              alternateEmail: altEmail.trim(),
            },
            location: {
              country: country.trim(),
              region: region.trim(),
              city: city.trim(),
              addressLine1: address1.trim(),
              addressLine2: address2.trim(),
              postalCode: postal.trim(),
            },
            presence: {
              website: website.trim(),
              facebook: facebook.trim(),
              instagram: instagram.trim(),
              youtube: youtube.trim(),
              twitter: twitter.trim(),
              telegram: telegram.trim(),
              tiktok: tiktok.trim(),
            },
            terminology: {
              organisationalUnitSingular: unitSingular.trim(),
              organisationalUnitPlural: unitPlural.trim(),
              membershipLabel: membershipLabel.trim(),
            },
            modules,
            workflows: { announcementDualControl: dualControl },
            thresholds: {
              expenseReceiptRequiredMinMinor:
                receiptThresholdTzs.trim() &&
                Number.isFinite(Number(receiptThresholdTzs)) &&
                Number(receiptThresholdTzs) >= 0
                  ? Math.round(Number(receiptThresholdTzs) * 100)
                  : null,
            },
          },
        },
      });
      window.dispatchEvent(new Event('ek-session-refresh'));
      setDirty(false);
      push({ tone: 'success', message: ts('profileSaved') });
      await load();
      setEditing(false);
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : ts('couldNotSaveProfile'),
      });
    } finally {
      setSaving(false);
    }
  };

  const exitEdit = (): void => {
    if (dirty) {
      const ok = window.confirm(ts('discard'));
      if (!ok) return;
      void load();
    }
    setEditing(false);
  };

  if (loading) {
    return (
      <Panel title={ts('churchProfile')}>
        <div className="flex flex-col gap-3 p-4">
          <Skeleton size="heading" />
          <Skeleton size="line" />
          <Skeleton size="line" />
        </div>
      </Panel>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon="settings"
        tone="gold"
        title={ts('couldNotLoadProfile')}
        description={error}
        action={
          <Button variant="secondary" onClick={() => void load()}>
            {tc('retry')}
          </Button>
        }
      />
    );
  }

  const displayTitle = displayName.trim() || name.trim() || ts('churchFallback');
  // Only the uploaded cover — never silently fall back to the static hero
  // (that made Remove Cover look like a no-op on the preview card).
  const shownCover = coverCleared ? null : coverPreviewUrl || coverUrl;
  const hasCustomCover = Boolean(shownCover);
  const shownLogo = logoPreviewUrl || logoUrl;
  const hasLogo = Boolean(shownLogo || logoMediaId || logoFile);
  const addressSummary = [address1, address2, city, region, country]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ');
  const directionsUrl = addressSummary
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressSummary)}`
    : null;
  const visionBody = vision.trim() || description.trim() || mission.trim();

  const logoDialogs = (
    <>
      <input
        ref={logoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0] ?? null;
          e.target.value = '';
          if (!file) return;
          void beginLogoCrop(file);
        }}
      />
      <Dialog
        open={logoManageOpen}
        onClose={() => setLogoManageOpen(false)}
        title={ts('logoPhotoTitle')}
        description={ts('logoPhotoHint')}
        size="sm"
        footer={
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setLogoManageOpen(false)}
            >
              {tc('cancel')}
            </Button>
          </DialogFooter>
        }
      >
        <div className="flex flex-col items-center gap-4">
          <Avatar
            name={displayTitle}
            src={shownLogo}
            size="xl"
            tone="brand"
            ring
            className="!h-28 !w-28 text-3xl"
          />
          <div className="flex w-full flex-col gap-2">
            <Button
              type="button"
              variant="gold"
              onClick={() => {
                setLogoManageOpen(false);
                openLogoPicker();
              }}
            >
              {hasLogo ? ts('changeLogo') : ts('addLogo')}
            </Button>
            {hasLogo ? (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void beginLogoCrop()}
                >
                  {ts('cropLogo')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => void removeLogoPhoto(!editing)}
                >
                  {ts('removeLogo')}
                </Button>
              </>
            ) : null}
          </div>
        </div>
      </Dialog>
      <AvatarCropDialog
        open={logoCropOpen}
        file={logoCropSource}
        title={ts('cropLogoTitle')}
        onClose={() => {
          setLogoCropOpen(false);
          setLogoCropSource(null);
        }}
        onApply={(file) => {
          void applyLogoFile(file, !editing);
        }}
      />
    </>
  );

  if (!editing) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pb-6">
        {logoDialogs}
        <PageHeader
          title={t('churchProfile')}
          lede={ts('viewHint')}
          actions={
            <Button
              variant="gold"
              size="sm"
              onClick={() => setEditing(true)}
            >
              {ts('editChurchProfile')}
            </Button>
          }
        />

        {/* Cover image card + overlapping logo (matches My Church) */}
        <div className="relative mb-14">
          <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-surface-muted shadow-sm ring-1 ring-border/50">
            {hasCustomCover ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shownCover!}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/15" />
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
                <Icon name="image" size={28} className="text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {ts('coverEmpty')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {ts('coverEmptyHint')}
                </p>
              </div>
            )}
          </div>
          <div className="absolute -bottom-12 left-1/2 z-10 -translate-x-1/2 sm:left-6 sm:translate-x-0">
            <button
              type="button"
              onClick={() => {
                if (hasLogo) setLogoManageOpen(true);
                else openLogoPicker();
              }}
              className="rounded-full focus-ring active:opacity-90"
              aria-label={hasLogo ? ts('editLogo') : ts('addLogo')}
            >
              <span className="relative block rounded-full bg-surface p-1.5 shadow-pop ring-1 ring-border">
                <Avatar
                  name={displayTitle}
                  src={shownLogo}
                  size="xl"
                  tone="brand"
                  ring
                  className="!h-[5.5rem] !w-[5.5rem] text-2xl"
                />
                <span className="absolute bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[color:var(--brand-gold)] text-white shadow-sm ring-2 ring-surface">
                  <Icon name="image" size={14} />
                </span>
              </span>
            </button>
          </div>
        </div>

        <header className="px-1 text-center sm:text-left">
          <h2 className="text-[1.65rem] font-semibold leading-tight tracking-tight text-foreground">
            {displayTitle}
          </h2>
          {motto.trim() ? (
            <p className="mt-1.5 text-sm text-muted-foreground">{motto}</p>
          ) : shortName.trim() ? (
            <p className="mt-1.5 text-sm text-muted-foreground">{shortName}</p>
          ) : null}
          <div className="mt-3 flex justify-center sm:justify-start">
            <span className="inline-flex items-center rounded-full bg-[color:var(--success-soft)] px-3 py-1 text-xs font-semibold text-[color:var(--success-ink)]">
              {ts('churchBadge')}
            </span>
          </div>
        </header>

        <Tabs value={previewTab} onValueChange={setPreviewTab} className="gap-3">
          <TabList>
            <Tab value="about">{ts('previewTabAbout')}</Tab>
            <Tab value="services">{ts('previewTabServices')}</Tab>
            <Tab value="contact">{ts('previewTabContact')}</Tab>
            <Tab value="more">{ts('previewTabMore')}</Tab>
          </TabList>

          <TabPanel value="about" className="px-1">
            <div className="flex flex-col gap-5">
              <section>
                <h3 className="text-sm font-medium text-foreground">
                  {ts('ourVision')}
                </h3>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                  {visionBody || ts('noVisionYet')}
                </p>
              </section>
              {schedules.length > 0 ? (
                <section>
                  <h3 className="text-sm font-medium text-foreground">
                    {ts('serviceTimes')}
                  </h3>
                  <ul className="mt-2 flex flex-col gap-2">
                    {schedules.slice(0, 4).map((s) => (
                      <li
                        key={s.id}
                        className="flex items-start justify-between gap-3 text-sm"
                      >
                        <span className="font-medium text-foreground">
                          {s.name}
                        </span>
                        <span className="shrink-0 text-muted-foreground">
                          {s.dayOfWeek} {s.startTime}
                          {s.endTime ? ` – ${s.endTime}` : ''}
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
                    buttonClassName({
                      variant: 'gold',
                      size: 'lg',
                      block: true,
                    }),
                    'rounded-2xl font-semibold',
                  )}
                >
                  <Icon name="pin" size={18} />
                  <span>{ts('getDirections')}</span>
                </a>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                onClick={() => setEditing(true)}
              >
                {ts('editChurchProfile')}
              </Button>
            </div>
          </TabPanel>

          <TabPanel value="services" className="px-1">
            {schedules.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {ts('noServicesYet')}
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {schedules.map((s) => (
                  <li
                    key={s.id}
                    className="rounded-xl border border-border/60 bg-surface px-4 py-3"
                  >
                    <p className="font-medium text-foreground">{s.name}</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {s.dayOfWeek} · {s.startTime}
                      {s.endTime ? ` – ${s.endTime}` : ''}
                      {s.location ? ` · ${s.location}` : ''}
                    </p>
                    {s.description ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {s.description}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </TabPanel>

          <TabPanel value="contact" className="px-1">
            {!email && !phone && !website && !addressSummary ? (
              <p className="text-sm text-muted-foreground">
                {ts('noContactYet')}
              </p>
            ) : (
              <dl className="flex flex-col gap-3 text-sm">
                {contactName ? (
                  <div>
                    <dt className="text-muted-foreground">{ts('primaryContact')}</dt>
                    <dd className="font-medium text-foreground">{contactName}</dd>
                  </div>
                ) : null}
                {phone ? (
                  <div>
                    <dt className="text-muted-foreground">{ts('phone')}</dt>
                    <dd className="font-medium text-foreground">{phone}</dd>
                  </div>
                ) : null}
                {email ? (
                  <div>
                    <dt className="text-muted-foreground">{ts('email')}</dt>
                    <dd className="font-medium text-foreground">{email}</dd>
                  </div>
                ) : null}
                {website ? (
                  <div>
                    <dt className="text-muted-foreground">{ts('website')}</dt>
                    <dd className="font-medium text-foreground">{website}</dd>
                  </div>
                ) : null}
                {addressSummary ? (
                  <div>
                    <dt className="text-muted-foreground">{ts('location')}</dt>
                    <dd className="font-medium text-foreground">
                      {addressSummary}
                    </dd>
                  </div>
                ) : null}
              </dl>
            )}
          </TabPanel>

          <TabPanel value="more" className="px-1">
            <div className="flex flex-col gap-3">
              <Link
                href="/admin/organisation"
                className="flex items-center justify-between rounded-xl border border-border/60 bg-surface px-4 py-3 text-sm font-medium text-foreground hover:bg-surface-muted focus-ring"
              >
                {ts('manageMinistries')}
                <Icon name="chevron-right" size={16} />
              </Link>
              <Button
                type="button"
                variant="gold"
                onClick={() => {
                  setEditing(true);
                  setSection('general');
                }}
              >
                {ts('editChurchProfile')}
              </Button>
            </div>
          </TabPanel>
        </Tabs>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {logoDialogs}
      <PageHeader
        title={t('churchProfile')}
        lede={t('churchProfileLede')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={saving}
              onClick={exitEdit}
            >
              {ts('doneEditing')}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={saving || !dirty}
              onClick={() => void load()}
            >
              {tc('cancel')}
            </Button>
            <Button
              type="submit"
              form={formId}
              size="sm"
              variant="gold"
              loading={saving || logoBusy}
            >
              {saving ? ts('saving') : ts('saveProfile')}
            </Button>
          </div>
        }
      />

      <form
        id={formId}
        onSubmit={(e) => {
          void handleSave(e);
        }}
        onChange={markDirty}
      >
        <Tabs
          value={section}
          onValueChange={(v) => setSection(v)}
        >
          <TabList>
            <Tab value="general">{ts('tabGeneral')}</Tab>
            <Tab value="identity">{ts('tabIdentity')}</Tab>
            <Tab value="branding">{ts('tabBranding')}</Tab>
            <Tab value="schedules">{ts('tabSchedules')}</Tab>
            <Tab value="contact">{ts('tabContact')}</Tab>
            <Tab value="location">{ts('tabLocation')}</Tab>
            <Tab value="online">{ts('tabOnline')}</Tab>
            <Tab value="experience">{ts('tabExperience')}</Tab>
          </TabList>

          <TabPanel value="general">
            <Panel title={ts('generalInfo')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <Field label={ts('officialName')} required>
                  <Input
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      markDirty();
                    }}
                    maxLength={200}
                    required
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={ts('shortName')} hint={ts('shortNameHint')}>
                    <Input
                      value={shortName}
                      onChange={(e) => {
                        setShortName(e.target.value);
                        markDirty();
                      }}
                      maxLength={40}
                    />
                  </Field>
                  <Field label={ts('displayName')} hint={ts('displayNameHint')}>
                    <Input
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        markDirty();
                      }}
                      maxLength={120}
                    />
                  </Field>
                </div>
                <Field
                  label={ts('urlSlug')}
                  hint={ts('urlSlugHint')}
                >
                  <Input
                    value={slug}
                    onChange={(e) => {
                      setSlug(e.target.value);
                      markDirty();
                    }}
                    maxLength={80}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={ts('timezone')}>
                    <Select
                      value={timezone}
                      onChange={(e) => {
                        setTimezone(e.target.value);
                        markDirty();
                      }}
                    >
                      {TIMEZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label={ts('defaultLocale')}>
                    <Select
                      value={defaultLocale}
                      onChange={(e) => {
                        setDefaultLocale(e.target.value);
                        markDirty();
                      }}
                    >
                      {LOCALE_VALUES.map((value) => (
                        <option key={value} value={value}>
                          {value === 'en'
                            ? ts('localeEnglish')
                            : ts('localeSwahili')}
                        </option>
                      ))}
                    </Select>
                  </Field>
                </div>
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="identity">
            <Panel title={ts('identityPanel')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <Field label={ts('category')}>
                  <Input
                    value={category}
                    onChange={(e) => {
                      setCategory(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('description')}>
                  <Textarea
                    value={description}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      markDirty();
                    }}
                    rows={3}
                  />
                </Field>
                <Field label={ts('motto')}>
                  <Input
                    value={motto}
                    onChange={(e) => {
                      setMotto(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('secondaryMotto')}>
                  <Input
                    value={secondaryMotto}
                    onChange={(e) => {
                      setSecondaryMotto(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('vision')}>
                  <Textarea
                    value={vision}
                    onChange={(e) => {
                      setVision(e.target.value);
                      markDirty();
                    }}
                    rows={3}
                  />
                </Field>
                <Field label={ts('mission')}>
                  <Textarea
                    value={mission}
                    onChange={(e) => {
                      setMission(e.target.value);
                      markDirty();
                    }}
                    rows={4}
                  />
                </Field>
                <Field label={ts('mandate')}>
                  <Textarea
                    value={mandate}
                    onChange={(e) => {
                      setMandate(e.target.value);
                      markDirty();
                    }}
                    rows={2}
                  />
                </Field>
                <Field label={ts('coreValues')}>
                  <Textarea
                    value={coreValues}
                    onChange={(e) => {
                      setCoreValues(e.target.value);
                      markDirty();
                    }}
                    rows={3}
                  />
                </Field>
                <Field label={ts('history')}>
                  <Textarea
                    value={history}
                    onChange={(e) => {
                      setHistory(e.target.value);
                      markDirty();
                    }}
                    rows={3}
                  />
                </Field>
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="branding">
            <Panel title={ts('branding')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <Field label={ts('logoPhotoTitle')} hint={ts('logoPhotoHint')}>
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (hasLogo) setLogoManageOpen(true);
                        else openLogoPicker();
                      }}
                      className="relative rounded-full focus-ring"
                      aria-label={hasLogo ? ts('editLogo') : ts('addLogo')}
                    >
                      <Avatar
                        src={shownLogo ?? undefined}
                        name={displayTitle}
                        size="lg"
                        tone="brand"
                        ring
                      />
                      <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-[color:var(--brand-gold)] text-white shadow-sm ring-2 ring-surface">
                        <Icon name="image" size={12} />
                      </span>
                    </button>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={openLogoPicker}
                      >
                        {hasLogo ? ts('changeLogo') : ts('addLogo')}
                      </Button>
                      {hasLogo ? (
                        <>
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            onClick={() => void beginLogoCrop()}
                          >
                            {ts('cropLogo')}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => void removeLogoPhoto(false)}
                          >
                            {ts('removeLogo')}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </Field>
                <Field label={ts('coverImage')} hint={ts('coverImageHint')}>
                  <div className="flex flex-col gap-3">
                    <div className="relative aspect-[16/7] w-full overflow-hidden rounded-md border border-border bg-surface-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        key={shownCover || 'default-hero'}
                        src={shownCover || '/brand/imagery/hero-church.jpg'}
                        alt=""
                        className={
                          hasCustomCover
                            ? 'h-full w-full object-cover'
                            : 'h-full w-full object-cover opacity-50'
                        }
                      />
                      {!hasCustomCover ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-surface/55 px-4 text-center text-xs text-muted-foreground">
                          <span>{ts('coverEmpty')}</span>
                          <span>{ts('coverEmptyHint')}</span>
                        </div>
                      ) : null}
                    </div>
                    <div className="relative overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
                      <div className="absolute inset-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={shownCover || '/brand/imagery/hero-church.jpg'}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                        <div className="absolute inset-0 bg-gradient-to-r from-surface via-surface/92 to-surface/35" />
                      </div>
                      <div className="relative flex min-h-[5.5rem] flex-col justify-center gap-0.5 px-4 py-3">
                        <p className="text-[10px] font-medium text-muted-foreground">
                          {displayTitle}
                        </p>
                        <p className="text-sm font-semibold text-foreground">
                          {ts('dashboardHeroPreview')}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <FilePickerButton
                        disabled={saving}
                        label={
                          hasCustomCover
                            ? ts('changeCover')
                            : ts('chooseCover')
                        }
                        onFiles={(files) => {
                          const file = files[0] ?? null;
                          setCoverFile(file);
                          if (file) setCoverCleared(false);
                          markDirty();
                        }}
                      />
                      {hasCustomCover ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={saving}
                          onClick={() => void removeCoverPhoto()}
                        >
                          {ts('removeCover')}
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </Field>
                <Field
                  label={ts('productName')}
                  hint={ts('productNameHint')}
                >
                  <Input
                    value={productName}
                    onChange={(e) => {
                      setProductName(e.target.value);
                      markDirty();
                    }}
                    maxLength={80}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-3">
                  <Field label={ts('primaryColour')} hint={ts('primaryColourHint')}>
                    <Input
                      value={primaryColor}
                      onChange={(e) => {
                        setPrimaryColor(e.target.value);
                        markDirty();
                      }}
                      placeholder="#C4A35A"
                    />
                  </Field>
                  <Field label={ts('secondaryColour')} hint={ts('secondaryColourHint')}>
                    <Input
                      value={secondaryColor}
                      onChange={(e) => {
                        setSecondaryColor(e.target.value);
                        markDirty();
                      }}
                      placeholder="#171717"
                    />
                  </Field>
                  <Field label={ts('accentColour')} hint={ts('accentColourHint')}>
                    <Input
                      value={accentColor}
                      onChange={(e) => {
                        setAccentColor(e.target.value);
                        markDirty();
                      }}
                      placeholder="#8CA9C7"
                    />
                  </Field>
                </div>
                <ChurchThemePreview
                  branding={{
                    primaryColor: primaryColor.trim() || null,
                    secondaryColor: secondaryColor.trim() || null,
                    accentColor: accentColor.trim() || null,
                  }}
                />
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="schedules">
            <Panel
              title={ts('schedulesTitle')}
              subtitle={ts('schedulesHint')}
              actions={
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setSchedules((prev) => [
                      ...prev,
                      {
                        id: newScheduleId(),
                        name: '',
                        dayOfWeek: 'sunday',
                        startTime: '09:00',
                        endTime: '',
                        location: '',
                        description: '',
                      },
                    ]);
                    markDirty();
                  }}
                >
                  {ts('addSchedule')}
                </Button>
              }
            >
              <div className="flex flex-col gap-4 p-4 sm:p-5">
                {schedules.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {ts('schedulesEmpty')}
                  </p>
                ) : (
                  schedules.map((row, index) => (
                    <div
                      key={row.id}
                      className="grid gap-3 rounded-md border border-border p-3 sm:grid-cols-2"
                    >
                      <Field label={ts('scheduleName')}>
                        <Input
                          value={row.name}
                          onChange={(e) => {
                            const value = e.target.value;
                            setSchedules((prev) =>
                              prev.map((s, i) =>
                                i === index ? { ...s, name: value } : s,
                              ),
                            );
                            markDirty();
                          }}
                          maxLength={200}
                        />
                      </Field>
                      <Field label={ts('scheduleDay')}>
                        <Select
                          value={row.dayOfWeek}
                          onChange={(e) => {
                            const value = e.target.value;
                            setSchedules((prev) =>
                              prev.map((s, i) =>
                                i === index ? { ...s, dayOfWeek: value } : s,
                              ),
                            );
                            markDirty();
                          }}
                        >
                          {SCHEDULE_DAYS.map((d) => (
                            <option key={d} value={d}>
                              {ts(`day_${d}`)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                      <Field label={ts('scheduleStart')}>
                        <Input
                          type="time"
                          value={row.startTime}
                          onChange={(e) => {
                            const value = e.target.value;
                            setSchedules((prev) =>
                              prev.map((s, i) =>
                                i === index ? { ...s, startTime: value } : s,
                              ),
                            );
                            markDirty();
                          }}
                        />
                      </Field>
                      <Field label={ts('scheduleEnd')}>
                        <Input
                          type="time"
                          value={row.endTime}
                          onChange={(e) => {
                            const value = e.target.value;
                            setSchedules((prev) =>
                              prev.map((s, i) =>
                                i === index ? { ...s, endTime: value } : s,
                              ),
                            );
                            markDirty();
                          }}
                        />
                      </Field>
                      <Field label={ts('scheduleVenue')}>
                        <Input
                          value={row.location}
                          onChange={(e) => {
                            const value = e.target.value;
                            setSchedules((prev) =>
                              prev.map((s, i) =>
                                i === index ? { ...s, location: value } : s,
                              ),
                            );
                            markDirty();
                          }}
                          maxLength={300}
                        />
                      </Field>
                      <div className="flex items-end">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setSchedules((prev) =>
                              prev.filter((_, i) => i !== index),
                            );
                            markDirty();
                          }}
                        >
                          {ts('removeSchedule')}
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="contact">
            <Panel title={ts('contactInformation')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <Field label={ts('primaryContact')}>
                  <Input
                    value={contactName}
                    onChange={(e) => {
                      setContactName(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('officialEmail')}>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('telephone')}>
                  <Input
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('alternatePhone')}>
                  <Input
                    value={altPhone}
                    onChange={(e) => {
                      setAltPhone(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('alternateEmail')}>
                  <Input
                    type="email"
                    value={altEmail}
                    onChange={(e) => {
                      setAltEmail(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="location">
            <Panel title={ts('location')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={ts('country')}>
                    <Input
                      value={country}
                      onChange={(e) => {
                        setCountry(e.target.value);
                        markDirty();
                      }}
                    />
                  </Field>
                  <Field label={ts('region')}>
                    <Input
                      value={region}
                      onChange={(e) => {
                        setRegion(e.target.value);
                        markDirty();
                      }}
                    />
                  </Field>
                </div>
                <Field label={ts('cityDistrict')}>
                  <Input
                    value={city}
                    onChange={(e) => {
                      setCity(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('address1')}>
                  <Input
                    value={address1}
                    onChange={(e) => {
                      setAddress1(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('address2')}>
                  <Input
                    value={address2}
                    onChange={(e) => {
                      setAddress2(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('postalCode')}>
                  <Input
                    value={postal}
                    onChange={(e) => {
                      setPostal(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="online">
            <Panel title={ts('online')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <Field label={ts('website')}>
                  <Input
                    type="url"
                    value={website}
                    onChange={(e) => {
                      setWebsite(e.target.value);
                      markDirty();
                    }}
                    placeholder="https://"
                  />
                </Field>
                <Field label={ts('facebook')}>
                  <Input
                    value={facebook}
                    onChange={(e) => {
                      setFacebook(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('instagram')}>
                  <Input
                    value={instagram}
                    onChange={(e) => {
                      setInstagram(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('youtube')}>
                  <Input
                    value={youtube}
                    onChange={(e) => {
                      setYoutube(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('twitter')}>
                  <Input
                    value={twitter}
                    onChange={(e) => {
                      setTwitter(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('telegram')}>
                  <Input
                    value={telegram}
                    onChange={(e) => {
                      setTelegram(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <Field label={ts('tiktok')}>
                  <Input
                    value={tiktok}
                    onChange={(e) => {
                      setTiktok(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
              </div>
            </Panel>
          </TabPanel>

          <TabPanel value="experience">
            <Panel title={ts('experience')}>
              <div className="grid max-w-2xl gap-4 p-4 sm:p-5">
                <p className="text-sm text-muted-foreground">
                  {ts('experienceHint')}
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={ts('unitSingular')}>
                    <Input
                      value={unitSingular}
                      onChange={(e) => {
                        setUnitSingular(e.target.value);
                        markDirty();
                      }}
                    />
                  </Field>
                  <Field label={ts('unitPlural')}>
                    <Input
                      value={unitPlural}
                      onChange={(e) => {
                        setUnitPlural(e.target.value);
                        markDirty();
                      }}
                    />
                  </Field>
                </div>
                <Field label={ts('membershipLabel')}>
                  <Input
                    value={membershipLabel}
                    onChange={(e) => {
                      setMembershipLabel(e.target.value);
                      markDirty();
                    }}
                  />
                </Field>
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium text-foreground">
                    {ts('modules')}
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {MODULE_IDS.map((id) => (
                      <label
                        key={id}
                        className="flex items-center gap-2 text-sm text-foreground"
                      >
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-border"
                          checked={modules[id] !== false}
                          onChange={(e) => {
                            setModules((prev) => ({
                              ...prev,
                              [id]: e.target.checked,
                            }));
                            markDirty();
                          }}
                        />
                        {ts(MODULE_LABEL_KEYS[id])}
                      </label>
                    ))}
                  </div>
                </fieldset>
                <label className="flex items-start gap-2 text-sm text-foreground">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-border"
                    checked={dualControl}
                    onChange={(e) => {
                      setDualControl(e.target.checked);
                      markDirty();
                    }}
                  />
                  <span>
                    {ts('dualControl')}
                  </span>
                </label>
                <div className="max-w-sm">
                  <Field
                    label={tl('receiptThresholdLabel')}
                    hint={tl('receiptThresholdHint')}
                  >
                    <Input
                      type="number"
                      inputMode="decimal"
                      min="0"
                      step="1"
                      value={receiptThresholdTzs}
                      onChange={(e) => {
                        setReceiptThresholdTzs(e.target.value);
                        markDirty();
                      }}
                      placeholder="50000"
                    />
                  </Field>
                </div>
              </div>
            </Panel>
          </TabPanel>
        </Tabs>
      </form>
    </div>
  );
}
