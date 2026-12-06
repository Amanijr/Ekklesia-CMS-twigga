/**
 * Pastoral content studio foundation (Phase 1).
 * Content records are separate from future publication fan-out and private member progress.
 */
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { churches } from '@/modules/churches/db-schema';
import { events } from '@/modules/events/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import { people } from '@/modules/people/db-schema';
import { mediaAssets } from '@/modules/platform/db-schema';
import { auditColumns } from '@/platform/db/columns';

export const pastoralContentCategories = pgTable(
  'pastoral_content_categories',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    code: text('code').notNull(),
    name: text('name').notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('pastoral_content_categories_church_code_uidx').on(
      table.churchId,
      table.code,
    ),
  ],
);

export const pastoralContentSeries = pgTable(
  'pastoral_content_series',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    title: text('title').notNull(),
    description: text('description'),
    contentType: text('content_type'),
    coverMediaId: uuid('cover_media_id').references(() => mediaAssets.id),
    status: text('status').notNull().default('draft'),
    /** Planned length for programmes (e.g. 7 / 14 / 21 / 30). */
    durationDays: integer('duration_days'),
    /** When true, publishing linked content fans out in-app publication notices. */
    notifyOnPublish: boolean('notify_on_publish').notNull().default(true),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_series_church_idx').on(table.churchId, table.status),
  ],
);

export const churchVenues = pgTable(
  'church_venues',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    name: text('name').notNull(),
    addressLine: text('address_line'),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
  },
  (table) => [
    index('church_venues_church_active_idx').on(table.churchId, table.isActive),
  ],
);

export const pastoralContents = pgTable(
  'pastoral_contents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentType: text('content_type').notNull(),
    title: text('title').notNull(),
    summary: text('summary'),
    body: text('body'),
    bodyFormat: text('body_format').notNull().default('markdown'),
    scriptureReferences: jsonb('scripture_references').notNull().default([]),
    reflectionQuestions: jsonb('reflection_questions').notNull().default([]),
    prayerPoints: jsonb('prayer_points').notNull().default([]),
    verseText: text('verse_text'),
    bibleTranslation: text('bible_translation'),
    speakerName: text('speaker_name'),
    sermonDate: text('sermon_date'),
    authorLabel: text('author_label'),
    estimatedReadMinutes: integer('estimated_read_minutes'),
    durationSeconds: integer('duration_seconds'),
    coverMediaId: uuid('cover_media_id').references(() => mediaAssets.id),
    /** WhatsApp-style solid bg for short text-only posts (no media). */
    textBackgroundId: text('text_background_id'),
    categoryId: uuid('category_id').references(() => pastoralContentCategories.id),
    seriesId: uuid('series_id').references(() => pastoralContentSeries.id),
    organisationalUnitId: uuid('organisational_unit_id').references(
      () => organisationalUnits.id,
    ),
    /** Post-as unit (composer). Prefer over legacy organisationalUnitId. */
    authoringUnitId: uuid('authoring_unit_id').references(
      () => organisationalUnits.id,
    ),
    eventId: uuid('event_id').references(() => events.id),
    venueId: uuid('venue_id').references(() => churchVenues.id),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    shareEnabled: boolean('share_enabled').notNull().default(true),
    primaryLanguage: text('primary_language').notNull().default('en'),
    sourceKind: text('source_kind').notNull().default('native'),
    status: text('status').notNull().default('draft'),
    showInHome: boolean('show_in_home').notNull().default(true),
    showInSpiritualGrowth: boolean('show_in_spiritual_growth')
      .notNull()
      .default(true),
    reactionsEnabled: boolean('reactions_enabled').notNull().default(true),
    commentsEnabled: boolean('comments_enabled').notNull().default(true),
    repliesEnabled: boolean('replies_enabled').notNull().default(true),
    scheduledPublishAt: timestamp('scheduled_publish_at', { withTimezone: true }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    unpublishedAt: timestamp('unpublished_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_contents_church_status_idx').on(table.churchId, table.status),
    index('pastoral_contents_church_type_idx').on(
      table.churchId,
      table.contentType,
    ),
    index('pastoral_contents_church_series_idx').on(table.churchId, table.seriesId),
    check(
      'pastoral_contents_primary_language_check',
      sql`${table.primaryLanguage} IN ('en', 'sw')`,
    ),
  ],
);

export const pastoralContentTranslations = pgTable(
  'pastoral_content_translations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    language: text('language').notNull(),
    title: text('title').notNull(),
    summary: text('summary'),
    body: text('body'),
    verseText: text('verse_text'),
    prayerPoints: jsonb('prayer_points').notNull().default([]),
    reflectionQuestions: jsonb('reflection_questions').notNull().default([]),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_translations_content_idx').on(table.contentId),
    check(
      'pastoral_content_translations_language_check',
      sql`${table.language} IN ('sw')`,
    ),
  ],
);

export const pastoralContentMinistryTags = pgTable(
  'pastoral_content_ministry_tags',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    organisationalUnitId: uuid('organisational_unit_id')
      .notNull()
      .references(() => organisationalUnits.id),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_ministry_tags_content_idx').on(table.contentId),
  ],
);

export const pastoralContentMedia = pgTable(
  'pastoral_content_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    /** Null when the item is an external video (YouTube). */
    mediaAssetId: uuid('media_asset_id').references(() => mediaAssets.id),
    role: text('role').notNull().default('attachment'),
    sortOrder: integer('sort_order').notNull().default(0),
    altText: text('alt_text'),
    /** Feed/crop aspect: 16:9 | 4:5 | 1:1 */
    aspect: text('aspect'),
    focalX: numeric('focal_x', { precision: 4, scale: 3 }),
    focalY: numeric('focal_y', { precision: 4, scale: 3 }),
    posterMediaAssetId: uuid('poster_media_asset_id').references(
      () => mediaAssets.id,
    ),
    externalProvider: text('external_provider'),
    externalUrl: text('external_url'),
    externalId: text('external_id'),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_media_content_idx').on(table.contentId, table.sortOrder),
    uniqueIndex('pastoral_content_media_content_asset_uidx')
      .on(table.contentId, table.mediaAssetId)
      .where(sql`${table.deletedAt} is null`),
    check(
      'pastoral_content_media_aspect_check',
      sql`${table.aspect} IS NULL OR ${table.aspect} IN ('16:9', '4:5', '1:1')`,
    ),
    check(
      'pastoral_content_media_focal_x_check',
      sql`${table.focalX} IS NULL OR (${table.focalX} >= 0 AND ${table.focalX} <= 1)`,
    ),
    check(
      'pastoral_content_media_focal_y_check',
      sql`${table.focalY} IS NULL OR (${table.focalY} >= 0 AND ${table.focalY} <= 1)`,
    ),
    check(
      'pastoral_content_media_external_provider_check',
      sql`${table.externalProvider} IS NULL OR ${table.externalProvider} IN ('youtube')`,
    ),
    check(
      'pastoral_content_media_asset_or_external_check',
      sql`${table.mediaAssetId} IS NOT NULL OR (${table.externalProvider} IS NOT NULL AND ${table.externalId} IS NOT NULL)`,
    ),
  ],
);

export const pastoralSeriesItems = pgTable(
  'pastoral_series_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    seriesId: uuid('series_id')
      .notNull()
      .references(() => pastoralContentSeries.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    sortOrder: integer('sort_order').notNull().default(0),
    dayNumber: integer('day_number'),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('pastoral_series_items_series_content_uidx').on(
      table.seriesId,
      table.contentId,
    ),
    index('pastoral_series_items_series_idx').on(table.seriesId, table.sortOrder),
  ],
);

export const pastoralContentAudiences = pgTable(
  'pastoral_content_audiences',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    audienceType: text('audience_type').notNull(),
    organisationalUnitId: uuid('organisational_unit_id').references(
      () => organisationalUnits.id,
    ),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_audiences_content_idx').on(table.contentId),
  ],
);

export const pastoralContentVersions = pgTable(
  'pastoral_content_versions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    versionNo: integer('version_no').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('pastoral_content_versions_content_version_uidx').on(
      table.contentId,
      table.versionNo,
    ),
  ],
);

/**
 * Private member spiritual activity — person-scoped; never exposed on admin
 * analytics/list APIs (mirror giving private notes).
 */
export const memberSpiritualBookmarks = pgTable(
  'member_spiritual_bookmarks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('member_spiritual_bookmarks_person_content_uidx').on(
      table.churchId,
      table.personId,
      table.contentId,
    ),
    index('member_spiritual_bookmarks_person_idx').on(
      table.churchId,
      table.personId,
    ),
  ],
);

export const memberSpiritualProgress = pgTable(
  'member_spiritual_progress',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    /** started | in_progress | completed */
    status: text('status').notNull().default('started'),
    positionSeconds: integer('position_seconds').notNull().default(0),
    lastMediaAssetId: uuid('last_media_asset_id').references(() => mediaAssets.id),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('member_spiritual_progress_person_content_uidx').on(
      table.churchId,
      table.personId,
      table.contentId,
    ),
    index('member_spiritual_progress_person_idx').on(
      table.churchId,
      table.personId,
      table.status,
    ),
  ],
);

export const memberSpiritualReflections = pgTable(
  'member_spiritual_reflections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    body: text('body').notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('member_spiritual_reflections_person_content_uidx').on(
      table.churchId,
      table.personId,
      table.contentId,
    ),
    index('member_spiritual_reflections_person_idx').on(
      table.churchId,
      table.personId,
    ),
  ],
);

/** Restrained reaction set: amen | encouraging | inspired | thankful */
export const pastoralContentReactions = pgTable(
  'pastoral_content_reactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    reactionCode: text('reaction_code').notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('pastoral_content_reactions_person_content_uidx').on(
      table.churchId,
      table.contentId,
      table.personId,
    ),
    index('pastoral_content_reactions_content_idx').on(
      table.churchId,
      table.contentId,
    ),
  ],
);

export const pastoralContentComments = pgTable(
  'pastoral_content_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    parentId: uuid('parent_id'),
    body: text('body').notNull(),
    /** visible | hidden | removed */
    status: text('status').notNull().default('visible'),
    moderatedBy: uuid('moderated_by'),
    moderatedAt: timestamp('moderated_at', { withTimezone: true }),
    moderationNote: text('moderation_note'),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_comments_content_idx').on(
      table.churchId,
      table.contentId,
      table.status,
    ),
    index('pastoral_content_comments_parent_idx').on(table.parentId),
  ],
);

export const pastoralContentCommentReports = pgTable(
  'pastoral_content_comment_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => pastoralContentComments.id),
    reporterPersonId: uuid('reporter_person_id')
      .notNull()
      .references(() => people.id),
    reason: text('reason').notNull(),
    /** open | resolved | dismissed */
    status: text('status').notNull().default('open'),
    resolvedBy: uuid('resolved_by'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolutionNote: text('resolution_note'),
    ...auditColumns,
  },
  (table) => [
    index('pastoral_content_comment_reports_status_idx').on(
      table.churchId,
      table.status,
    ),
    uniqueIndex('pastoral_content_comment_reports_unique_uidx').on(
      table.churchId,
      table.commentId,
      table.reporterPersonId,
    ),
  ],
);

/**
 * Private member enrolment in a pastoral programme (series).
 * Never exposed on admin analytics person lists.
 */
export const memberProgrammeEnrolments = pgTable(
  'member_programme_enrolments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    seriesId: uuid('series_id')
      .notNull()
      .references(() => pastoralContentSeries.id),
    /** enrolled | in_progress | completed | withdrawn */
    status: text('status').notNull().default('enrolled'),
    currentDayNumber: integer('current_day_number').notNull().default(1),
    completedDayNumbers: jsonb('completed_day_numbers').notNull().default([]),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('member_programme_enrolments_person_series_uidx').on(
      table.churchId,
      table.personId,
      table.seriesId,
    ),
    index('member_programme_enrolments_person_idx').on(
      table.churchId,
      table.personId,
    ),
  ],
);

/** In-app publication notice fan-out (Phase 10). */
export const pastoralPublicationNotices = pgTable(
  'pastoral_publication_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    title: text('title').notNull(),
    summary: text('summary'),
    publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('pastoral_publication_notices_content_uidx').on(
      table.churchId,
      table.contentId,
    ),
    index('pastoral_publication_notices_church_idx').on(
      table.churchId,
      table.publishedAt,
    ),
  ],
);

export const pastoralPublicationReads = pgTable(
  'pastoral_publication_reads',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    noticeId: uuid('notice_id')
      .notNull()
      .references(() => pastoralPublicationNotices.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    readAt: timestamp('read_at', { withTimezone: true }).notNull().defaultNow(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('pastoral_publication_reads_notice_person_uidx').on(
      table.noticeId,
      table.personId,
    ),
  ],
);

/**
 * Anonymous share telemetry (Phase C).
 * No person_id — aggregates only.
 */
export const pastoralShareEvents = pgTable(
  'pastoral_share_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    channel: text('channel').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('pastoral_share_events_church_created_idx').on(
      table.churchId,
      table.createdAt,
    ),
    index('pastoral_share_events_content_channel_idx').on(
      table.contentId,
      table.channel,
    ),
    check(
      'pastoral_share_events_channel_check',
      sql`${table.channel} in ('copy_link', 'whatsapp', 'native')`,
    ),
  ],
);

/**
 * Operational share rate buckets (Phase C hardening).
 * Person-scoped throttle only — never exposed in analytics.
 */
export const pastoralShareRateLimits = pgTable(
  'pastoral_share_rate_limits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('pastoral_share_rate_limits_person_content_created_idx').on(
      table.personId,
      table.contentId,
      table.createdAt,
    ),
  ],
);

/** Church-saved composer templates (B5). Payload never stores audience/event/venue/schedule. */
export const pastoralTemplates = pgTable(
  'pastoral_templates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    name: text('name').notNull(),
    contentType: text('content_type').notNull(),
    payload: jsonb('payload').notNull(),
    ...auditColumns,
    archivedAt: timestamp('archived_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('pastoral_templates_church_name_active_uidx')
      .on(table.churchId, sql`lower(${table.name})`)
      .where(sql`${table.archivedAt} is null and ${table.deletedAt} is null`),
    index('pastoral_templates_church_idx').on(table.churchId, table.updatedAt),
  ],
);

/** Staff-only phone preview links (B3). Token plaintext never stored — SHA-256 only. */
export const pastoralPreviewTokens = pgTable(
  'pastoral_preview_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    contentId: uuid('content_id')
      .notNull()
      .references(() => pastoralContents.id),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdBy: uuid('created_by'),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex('pastoral_preview_tokens_hash_uidx').on(table.tokenHash),
    index('pastoral_preview_tokens_content_idx').on(
      table.churchId,
      table.contentId,
    ),
  ],
);
