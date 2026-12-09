import { z } from 'zod';

import { CHURCH_LOGO_MEDIA_SETTING } from './constants';

/** Module toggles that may hide admin surfaces for a church. */
export const CHURCH_MODULE_IDS = [
  'people',
  'membership',
  'organisation',
  'events',
  'attendance',
  'finance',
  'messaging',
  'governance',
  'pastoral',
] as const;

export type ChurchModuleId = (typeof CHURCH_MODULE_IDS)[number];

const logoIdSchema = z.union([z.guid(), z.null()]);
const hexColorSchema = z
  .union([
    z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a #RRGGBB colour'),
    z.literal(''),
    z.null(),
  ])
  .optional();
const urlSchema = z
  .union([z.string().trim().url().max(500), z.literal(''), z.null()])
  .optional();
const optionalText = (max: number) =>
  z.union([z.string().trim().max(max), z.literal(''), z.null()]).optional();

export const brandingSettingsSchema = z
  .object({
    /** Member-facing product name (OTP SMS, etc.). */
    productName: z.string().trim().min(1).max(80).optional(),
    logoMediaId: logoIdSchema.optional(),
    /** Wide cover / hero image for Member My Church. */
    coverMediaId: logoIdSchema.optional(),
    secondaryLogoMediaId: logoIdSchema.optional(),
    faviconMediaId: logoIdSchema.optional(),
    primaryColor: hexColorSchema,
    secondaryColor: hexColorSchema,
    accentColor: hexColorSchema,
  })
  .strict();

export const SERVICE_SCHEDULE_DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;
export type ServiceScheduleDay = (typeof SERVICE_SCHEDULE_DAYS)[number];

/** Recurring service times shown on Member My Church → Services. */
export const serviceScheduleItemSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    name: z.string().trim().min(1).max(200),
    dayOfWeek: z.enum(SERVICE_SCHEDULE_DAYS),
    startTime: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:MM (24h)'),
    endTime: z
      .union([
        z
          .string()
          .trim()
          .regex(/^\d{2}:\d{2}$/, 'Use HH:MM (24h)'),
        z.literal(''),
        z.null(),
      ])
      .optional(),
    location: optionalText(300),
    description: optionalText(1000),
  })
  .strict();

export const serviceSchedulesSettingsSchema = z
  .array(serviceScheduleItemSchema)
  .max(40);

export const identitySettingsSchema = z
  .object({
    description: optionalText(4000),
    category: optionalText(120),
    vision: optionalText(4000),
    mission: optionalText(4000),
    mandate: optionalText(4000),
    motto: optionalText(500),
    secondaryMotto: optionalText(500),
    coreValues: optionalText(4000),
    history: optionalText(8000),
  })
  .strict();

export const contactSettingsSchema = z
  .object({
    primaryContactName: optionalText(200),
    email: optionalText(200),
    phone: optionalText(40),
    alternatePhone: optionalText(40),
    alternateEmail: optionalText(200),
  })
  .strict();

export const locationSettingsSchema = z
  .object({
    country: optionalText(120),
    region: optionalText(120),
    city: optionalText(120),
    addressLine1: optionalText(300),
    addressLine2: optionalText(300),
    postalCode: optionalText(40),
  })
  .strict();

export const presenceSettingsSchema = z
  .object({
    website: urlSchema,
    facebook: urlSchema,
    instagram: urlSchema,
    youtube: urlSchema,
    twitter: urlSchema,
    telegram: urlSchema,
    tiktok: urlSchema,
    otherLinks: z
      .array(
        z
          .object({
            label: z.string().trim().min(1).max(80),
            url: z.string().trim().url().max(500),
          })
          .strict(),
      )
      .max(20)
      .optional(),
  })
  .strict();

export const terminologySettingsSchema = z
  .object({
    organisationalUnitSingular: z.string().trim().min(1).max(40).optional(),
    organisationalUnitPlural: z.string().trim().min(1).max(40).optional(),
    membershipLabel: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

export const modulesSettingsSchema = z
  .object({
    people: z.boolean().optional(),
    membership: z.boolean().optional(),
    organisation: z.boolean().optional(),
    events: z.boolean().optional(),
    attendance: z.boolean().optional(),
    finance: z.boolean().optional(),
    messaging: z.boolean().optional(),
    governance: z.boolean().optional(),
    pastoral: z.boolean().optional(),
  })
  .strict();

export const workflowsSettingsSchema = z
  .object({
    /** When true, church-wide announcements prefer dual-control submit. */
    announcementDualControl: z.boolean().optional(),
  })
  .strict();

const optionalMoneyCap = z
  .union([z.number().int().min(0).max(1_000_000_000_000), z.null()])
  .optional();

export const thresholdsSettingsSchema = z
  .object({
    adulthoodAgeYears: z.number().int().min(13).max(25).optional(),
    /** Min distinct partners before ministry leaders see exact partnership aggregates. */
    partnershipAggregateMinPartners: z.number().int().min(1).max(50).optional(),
    /**
     * Expenses at or below this minor amount auto-approve on submit (still need pay).
     * `null` = always dual-control (default).
     */
    expenseAutoApproveMaxMinor: optionalMoneyCap,
    /**
     * Budgets whose planned total is at or below this auto-approve on submit.
     * `null` = always dual-control (default).
     */
    budgetAutoApproveMaxMinor: optionalMoneyCap,
    /**
     * Expenses at or above this minor amount require an attached receipt/invoice
     * before submission. `null` = guided warning only (default).
     */
    expenseReceiptRequiredMinMinor: optionalMoneyCap,
  })
  .strict();

/** Opt-in moderated member posts (Phase E). Off by default; never for minors. */
export const memberPostsSettingsSchema = z
  .object({
    enabled: z.boolean().optional(),
    audience: z.enum(['my_ministries', 'church']).optional(),
    dailyLimit: z.number().int().min(1).max(20).optional(),
    holdLinks: z.boolean().optional(),
    keywords: z.array(z.string().trim().min(1).max(80)).max(100).optional(),
  })
  .strict();


/**
 * Known church_settings document shape.
 * Unknown top-level keys are preserved (forward compatibility) but namespaces
 * are strictly validated when present.
 */
export const churchSettingsDocumentSchema = z
  .object({
    [CHURCH_LOGO_MEDIA_SETTING]: logoIdSchema.optional(),
    branding: brandingSettingsSchema.optional(),
    identity: identitySettingsSchema.optional(),
    contact: contactSettingsSchema.optional(),
    location: locationSettingsSchema.optional(),
    presence: presenceSettingsSchema.optional(),
    terminology: terminologySettingsSchema.optional(),
    modules: modulesSettingsSchema.optional(),
    workflows: workflowsSettingsSchema.optional(),
    thresholds: thresholdsSettingsSchema.optional(),
    memberPosts: memberPostsSettingsSchema.optional(),
    /** Recurring gathering times for Member My Church Services tab. */
    serviceSchedules: serviceSchedulesSettingsSchema.optional(),
  })
  .passthrough();

export type ChurchSettingsDocument = z.infer<typeof churchSettingsDocumentSchema>;

export type ResolvedServiceSchedule = {
  id: string;
  name: string;
  dayOfWeek: ServiceScheduleDay;
  startTime: string;
  endTime: string | null;
  location: string | null;
  description: string | null;
};

export type ResolvedChurchSettings = {
  branding: {
    productName: string;
    logoMediaId: string | null;
    coverMediaId: string | null;
    secondaryLogoMediaId: string | null;
    faviconMediaId: string | null;
    primaryColor: string | null;
    secondaryColor: string | null;
    accentColor: string | null;
  };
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
    otherLinks: Array<{ label: string; url: string }>;
  };
  terminology: {
    organisationalUnitSingular: string;
    organisationalUnitPlural: string;
    membershipLabel: string;
  };
  modules: Record<ChurchModuleId, boolean>;
  workflows: {
    announcementDualControl: boolean;
  };
  thresholds: {
    adulthoodAgeYears: number;
    partnershipAggregateMinPartners: number;
    expenseAutoApproveMaxMinor: number | null;
    budgetAutoApproveMaxMinor: number | null;
    expenseReceiptRequiredMinMinor: number | null;
  };
  memberPosts: {
    enabled: boolean;
    audience: 'my_ministries' | 'church';
    dailyLimit: number;
    holdLinks: boolean;
    keywords: string[];
  };
  serviceSchedules: ResolvedServiceSchedule[];
};

export const DEFAULT_CHURCH_SETTINGS: ResolvedChurchSettings = {
  branding: {
    productName: 'Ekklesia',
    logoMediaId: null,
    coverMediaId: null,
    secondaryLogoMediaId: null,
    faviconMediaId: null,
    primaryColor: null,
    secondaryColor: null,
    accentColor: null,
  },
  identity: {
    description: null,
    category: null,
    vision: null,
    mission: null,
    mandate: null,
    motto: null,
    secondaryMotto: null,
    coreValues: null,
    history: null,
  },
  contact: {
    primaryContactName: null,
    email: null,
    phone: null,
    alternatePhone: null,
    alternateEmail: null,
  },
  location: {
    country: null,
    region: null,
    city: null,
    addressLine1: null,
    addressLine2: null,
    postalCode: null,
  },
  presence: {
    website: null,
    facebook: null,
    instagram: null,
    youtube: null,
    twitter: null,
    telegram: null,
    tiktok: null,
    otherLinks: [],
  },
  terminology: {
    organisationalUnitSingular: 'Ministry',
    organisationalUnitPlural: 'Ministries',
    membershipLabel: 'Membership',
  },
  modules: {
    people: true,
    membership: true,
    organisation: true,
    events: true,
    attendance: true,
    finance: true,
    messaging: true,
    governance: true,
    pastoral: true,
  },
  workflows: {
    announcementDualControl: true,
  },
  thresholds: {
    adulthoodAgeYears: 18,
    partnershipAggregateMinPartners: 3,
    expenseAutoApproveMaxMinor: null,
    budgetAutoApproveMaxMinor: null,
    expenseReceiptRequiredMinMinor: null,
  },
  memberPosts: {
    enabled: false,
    audience: 'my_ministries',
    dailyLimit: 3,
    holdLinks: true,
    keywords: [],
  },
  serviceSchedules: [],
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function emptyToNull(value: string | undefined | null): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed.length === 0 ? null : trimmed;
}

/** Deep-merge plain objects; `null` deletes a key at the patch level. */
export function deepMergeSettings(
  base: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) {
      delete out[key];
      continue;
    }
    if (isPlainObject(value) && isPlainObject(out[key])) {
      out[key] = deepMergeSettings(
        out[key] as Record<string, unknown>,
        value,
      );
      continue;
    }
    out[key] = value;
  }
  return out;
}

/**
 * Validate known namespaces on a settings document.
 * Returns field errors suitable for `validationFailed`.
 */
export function validateChurchSettingsDocument(
  raw: Record<string, unknown>,
): Array<{ field: string; code: string; message: string }> {
  const parsed = churchSettingsDocumentSchema.safeParse(raw);
  if (parsed.success) return [];

  return parsed.error.issues.map((issue) => ({
    field: `settings.${issue.path.join('.') || '(root)'}`,
    code: 'invalid',
    message: issue.message,
  }));
}

/** Apply safe defaults for shell/UI/OTP consumers. */
export function resolveChurchSettings(
  raw: Record<string, unknown> | null | undefined,
): ResolvedChurchSettings {
  const doc = (raw ?? {}) as ChurchSettingsDocument;
  const branding = doc.branding ?? {};
  const flatLogo =
    typeof doc[CHURCH_LOGO_MEDIA_SETTING] === 'string'
      ? doc[CHURCH_LOGO_MEDIA_SETTING]
      : null;
  const logoMediaId =
    branding.logoMediaId !== undefined
      ? branding.logoMediaId
      : (flatLogo as string | null);

  return {
    branding: {
      productName:
        branding.productName?.trim() ||
        DEFAULT_CHURCH_SETTINGS.branding.productName,
      logoMediaId: logoMediaId ?? null,
      coverMediaId: branding.coverMediaId ?? null,
      secondaryLogoMediaId: branding.secondaryLogoMediaId ?? null,
      faviconMediaId: branding.faviconMediaId ?? null,
      primaryColor: emptyToNull(branding.primaryColor ?? null),
      secondaryColor: emptyToNull(branding.secondaryColor ?? null),
      accentColor: emptyToNull(branding.accentColor ?? null),
    },
    identity: {
      description: emptyToNull(doc.identity?.description),
      category: emptyToNull(doc.identity?.category),
      vision: emptyToNull(doc.identity?.vision),
      mission: emptyToNull(doc.identity?.mission),
      mandate: emptyToNull(doc.identity?.mandate),
      motto: emptyToNull(doc.identity?.motto),
      secondaryMotto: emptyToNull(doc.identity?.secondaryMotto),
      coreValues: emptyToNull(doc.identity?.coreValues),
      history: emptyToNull(doc.identity?.history),
    },
    contact: {
      primaryContactName: emptyToNull(doc.contact?.primaryContactName),
      email: emptyToNull(doc.contact?.email),
      phone: emptyToNull(doc.contact?.phone),
      alternatePhone: emptyToNull(doc.contact?.alternatePhone),
      alternateEmail: emptyToNull(doc.contact?.alternateEmail),
    },
    location: {
      country: emptyToNull(doc.location?.country),
      region: emptyToNull(doc.location?.region),
      city: emptyToNull(doc.location?.city),
      addressLine1: emptyToNull(doc.location?.addressLine1),
      addressLine2: emptyToNull(doc.location?.addressLine2),
      postalCode: emptyToNull(doc.location?.postalCode),
    },
    presence: {
      website: emptyToNull(doc.presence?.website),
      facebook: emptyToNull(doc.presence?.facebook),
      instagram: emptyToNull(doc.presence?.instagram),
      youtube: emptyToNull(doc.presence?.youtube),
      twitter: emptyToNull(doc.presence?.twitter),
      telegram: emptyToNull(doc.presence?.telegram),
      tiktok: emptyToNull(doc.presence?.tiktok),
      otherLinks: doc.presence?.otherLinks ?? [],
    },
    terminology: {
      organisationalUnitSingular:
        doc.terminology?.organisationalUnitSingular?.trim() ||
        DEFAULT_CHURCH_SETTINGS.terminology.organisationalUnitSingular,
      organisationalUnitPlural:
        doc.terminology?.organisationalUnitPlural?.trim() ||
        DEFAULT_CHURCH_SETTINGS.terminology.organisationalUnitPlural,
      membershipLabel:
        doc.terminology?.membershipLabel?.trim() ||
        DEFAULT_CHURCH_SETTINGS.terminology.membershipLabel,
    },
    modules: {
      ...DEFAULT_CHURCH_SETTINGS.modules,
      ...(doc.modules ?? {}),
    },
    workflows: {
      announcementDualControl:
        doc.workflows?.announcementDualControl ??
        DEFAULT_CHURCH_SETTINGS.workflows.announcementDualControl,
    },
    thresholds: {
      adulthoodAgeYears:
        doc.thresholds?.adulthoodAgeYears ??
        DEFAULT_CHURCH_SETTINGS.thresholds.adulthoodAgeYears,
      partnershipAggregateMinPartners:
        doc.thresholds?.partnershipAggregateMinPartners ??
        DEFAULT_CHURCH_SETTINGS.thresholds.partnershipAggregateMinPartners,
      expenseAutoApproveMaxMinor:
        doc.thresholds?.expenseAutoApproveMaxMinor === undefined
          ? DEFAULT_CHURCH_SETTINGS.thresholds.expenseAutoApproveMaxMinor
          : doc.thresholds.expenseAutoApproveMaxMinor,
      budgetAutoApproveMaxMinor:
        doc.thresholds?.budgetAutoApproveMaxMinor === undefined
          ? DEFAULT_CHURCH_SETTINGS.thresholds.budgetAutoApproveMaxMinor
          : doc.thresholds.budgetAutoApproveMaxMinor,
      expenseReceiptRequiredMinMinor:
        doc.thresholds?.expenseReceiptRequiredMinMinor === undefined
          ? DEFAULT_CHURCH_SETTINGS.thresholds.expenseReceiptRequiredMinMinor
          : doc.thresholds.expenseReceiptRequiredMinMinor,
    },
    memberPosts: {
      enabled:
        doc.memberPosts?.enabled ??
        DEFAULT_CHURCH_SETTINGS.memberPosts.enabled,
      audience:
        doc.memberPosts?.audience ??
        DEFAULT_CHURCH_SETTINGS.memberPosts.audience,
      dailyLimit:
        doc.memberPosts?.dailyLimit ??
        DEFAULT_CHURCH_SETTINGS.memberPosts.dailyLimit,
      holdLinks:
        doc.memberPosts?.holdLinks ??
        DEFAULT_CHURCH_SETTINGS.memberPosts.holdLinks,
      keywords:
        doc.memberPosts?.keywords ??
        DEFAULT_CHURCH_SETTINGS.memberPosts.keywords,
    },
    serviceSchedules: (doc.serviceSchedules ?? []).map((item, index) => ({
      id: item.id?.trim() || `schedule-${index + 1}`,
      name: item.name.trim(),
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: emptyToNull(
        typeof item.endTime === 'string' ? item.endTime : null,
      ),
      location: emptyToNull(
        typeof item.location === 'string' ? item.location : null,
      ),
      description: emptyToNull(
        typeof item.description === 'string' ? item.description : null,
      ),
    })),
  };
}

/**
 * Normalize logo into both legacy flat key and branding for storage.
 * `branding.logoMediaId` wins when present; the flat key is only a fallback
 * for legacy rows. Never let a stale flat value overwrite a newer branding id.
 */
export function normalizeLogoKeys(
  settings: Record<string, unknown>,
): Record<string, unknown> {
  const next = { ...settings };
  const branding = isPlainObject(next.branding)
    ? { ...(next.branding as Record<string, unknown>) }
    : {};

  const brandingHasLogo = Object.prototype.hasOwnProperty.call(
    branding,
    'logoMediaId',
  );
  const flatHasLogo = Object.prototype.hasOwnProperty.call(
    next,
    CHURCH_LOGO_MEDIA_SETTING,
  );

  let resolved: string | null | undefined;
  if (brandingHasLogo) {
    const raw = branding.logoMediaId;
    resolved = typeof raw === 'string' && raw.length > 0 ? raw : null;
  } else if (flatHasLogo) {
    const raw = next[CHURCH_LOGO_MEDIA_SETTING];
    resolved = typeof raw === 'string' && raw.length > 0 ? raw : null;
  }

  if (resolved === undefined) {
    if (Object.keys(branding).length > 0) next.branding = branding;
    return next;
  }

  if (resolved === null) {
    delete branding.logoMediaId;
    delete next[CHURCH_LOGO_MEDIA_SETTING];
  } else {
    branding.logoMediaId = resolved;
    next[CHURCH_LOGO_MEDIA_SETTING] = resolved;
  }

  if (Object.keys(branding).length > 0) {
    next.branding = branding;
  } else {
    delete next.branding;
  }
  return next;
}
