/**
 * Response shapes consumed by the member UI.
 *
 * Mirror `src/modules/**` response types without importing them (the UI layer
 * must not reach into the framework-free module layer directly — see
 * `docs/AGENTS.md` §6). Fields we never read in the member UI are intentionally
 * omitted; add them when a screen needs them.
 */

export interface MemberPerson {
  id: string;
  displayName: string;
  fullName: string | null;
  dateOfBirth: string | null;
  preferredLocale: string;
  directoryOptIn: boolean;
  photoMediaId: string | null;
  contacts: ReadonlyArray<{
    id: string;
    channel: 'phone' | 'email';
    value: string;
    isPrimary: boolean;
  }>;
  createdAt: string;
}

export interface MemberMembership {
  id: string;
  personId: string;
  householdId: string | null;
  membershipType: string;
  status: string;
  effectiveFrom: string;
  effectiveTo: string | null;
}

export interface MemberEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  serviceDate: string;
  eventTypeId: string | null;
  eventTypeCode: string | null;
  eventTypeName: string | null;
  organisationalUnitId: string | null;
  startsAt: string | null;
  endsAt: string | null;
  status: string;
  posterMediaId: string | null;
  posterUrl: string | null;
}

export interface MemberAnnouncement {
  id: string;
  title: string;
  body: string;
  status: string;
  publishedAt: string | null;
  audiences: ReadonlyArray<{
    id: string;
    audienceType: string;
    organisationalUnitId: string | null;
  }>;
}

export interface MemberPreferences {
  personId: string;
  smsOptIn: boolean;
  whatsappOptIn: boolean;
  emailOptIn: boolean;
  pastoralOptIn?: boolean;
}

export interface MemberParticipationRequest {
  id: string;
  organisationalUnitId: string;
  personId: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedAt: string | null;
}

export interface MemberPledge {
  id: string;
  personId: string | null;
  householdId: string | null;
  fundId: string;
  amountMinor: number;
  currency: string;
  dueOn: string | null;
  status: string;
  appliedMinor?: number;
}

/** Attributed gift from `GET /api/v1/member/giving/gifts`. */
export interface MemberGift {
  id: string;
  serviceDate: string;
  amountMinor: number;
  currency: string;
  categoryId: string | null;
  categoryCode?: string | null;
  categoryName?: string | null;
  isTithe?: boolean;
  fundId: string | null;
  paymentMethod: string | null;
  reference: string | null;
  note: string | null;
  status: 'confirmed' | 'posted' | 'pending' | 'rejected' | string;
}

export interface MyAttendance {
  personId: string;
  from: string;
  to: string;
  sessionsHeld: number;
  presentCount: number;
  noticeCount: number;
  rate: number | null;
  band: string;
  /** Gentle follow-up the church suggests for this attendance pattern. */
  suggestedNudge?: 'congratulate' | 'encourage' | 'remind' | null;
  householdId: string | null;
  calendar: ReadonlyArray<{
    serviceDate: string;
    /** Finalized session for the day — needed to request a correction. */
    sessionId: string;
    eventTitle: string;
    recordedPresence: string | null;
    status: 'present' | 'absent' | 'notice';
  }>;
}

export interface MemberDirectoryEntry {
  personId: string;
  displayName: string;
  photoMediaId: string | null;
  ministries: ReadonlyArray<{
    organisationalUnitId: string;
    name: string;
    roleInUnit: string | null;
  }>;
}

/** Unified Home Post from `GET /api/v1/member/home` / `…/member/feed` (Phase A). */
export interface MemberFeedItem {
  key: string;
  source: 'pastoral' | 'announcement' | 'member_post';
  sourceId: string;
  contentType: string;
  status?: 'published';
  title: string;
  summary: string | null;
  bodyPreview: string | null;
  publishedAt: string;
  href: string;
  coverUrl: string | null;
  authorLabel: string | null;
  sourceLabel: string;
  /** Solid text-post background (text-only Quick Posts). */
  textBackgroundId?: string | null;
  textBackground?: { id: string; color: string; ink: string } | null;
  author?: {
    label: string | null;
    kind: 'church' | 'ministry' | 'person' | 'system';
    avatarUrl?: string | null;
    initials?: string | null;
  };
  media?: ReadonlyArray<{
    id: string;
    mediaAssetId: string | null;
    role: string;
    url: string;
    kind: 'image' | 'audio' | 'video' | 'document' | 'other';
    contentType: string | null;
    variants?: {
      thumb: string;
      card: string;
      full: string;
    } | null;
    blurDataUrl?: string | null;
    altText?: string | null;
    aspect?: '16:9' | '4:5' | '1:1' | null;
    focal?: { x: number; y: number } | null;
    posterUrl?: string | null;
    durationSeconds?: number | null;
    external?: {
      provider: string;
      id: string;
      url: string | null;
    } | null;
  }>;
  audience?: ReadonlyArray<{
    type: 'all_members' | 'organisational_unit' | 'unknown';
    organisationalUnitId: string | null;
  }>;
  surfaces?: ReadonlyArray<'home' | 'spiritual_growth' | 'notifications'>;
  engagementPolicy?: {
    reactionsEnabled: boolean;
    commentsEnabled: boolean;
    repliesEnabled: boolean;
    shareEnabled: boolean;
  };
  engagement?: {
    reactionTotal: number;
    commentTotal: number;
    myReaction: string | null;
    saved?: boolean;
    showCounts?: boolean;
  };
  links?: {
    event?: { id: string; title: string; href: string } | null;
    venue?: { id: string; name: string; addressLine: string | null } | null;
    ministryTags?: Array<{ id: string; name: string }>;
  };
}

/** Aggregated payload from `GET /api/v1/member/home`. */
export interface MemberHomeDashboard {
  member: {
    personId: string;
    displayName: string;
    firstName: string;
    photoMediaId: string | null;
    photoUrl: string | null;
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
    description: string | null;
    motto: string | null;
    vision: string | null;
    mission: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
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
  } | null;
  membership: {
    status: string;
    membershipType: string;
    effectiveFrom: string;
  } | null;
  affiliations: ReadonlyArray<{
    organisationalUnitId: string;
    name: string;
    roleInUnit: string | null;
  }>;
  nextService: {
    id: string;
    title: string;
    serviceDate: string;
    startsAt: string | null;
    endsAt: string | null;
    status: string;
    eventTypeCode: string | null;
    eventTypeName: string | null;
    posterMediaId: string | null;
    posterUrl: string | null;
    description: string | null;
    location: string | null;
    organisationalUnitId: string | null;
    venueLabel: string | null;
  } | null;
  feed: {
    items: ReadonlyArray<MemberFeedItem>;
    nextCursor: string | null;
  };
  /** @deprecated Prefer `feed`. */
  announcements: ReadonlyArray<{
    id: string;
    title: string;
    body: string;
    publishedAt: string | null;
  }>;
  unreadNotificationCount: number;
  shortcuts: {
    myChurch: boolean;
    ministries: boolean;
    events: boolean;
    myActivity: boolean;
  };
}
