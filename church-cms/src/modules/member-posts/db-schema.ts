import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { churches } from '@/modules/churches/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import { people } from '@/modules/people/db-schema';
import { mediaAssets } from '@/modules/platform/db-schema';
import { auditColumns } from '@/platform/db/columns';

export const memberPosts = pgTable(
  'member_posts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    body: text('body').notNull(),
    audienceType: text('audience_type').notNull(),
    organisationalUnitId: uuid('organisational_unit_id').references(
      () => organisationalUnits.id,
    ),
    status: text('status').notNull(),
    declineReason: text('decline_reason'),
    holdReason: text('hold_reason'),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    index('member_posts_church_status_idx').on(
      table.churchId,
      table.status,
      table.createdAt,
    ),
    index('member_posts_church_person_idx').on(
      table.churchId,
      table.personId,
      table.createdAt,
    ),
    index('member_posts_church_published_idx').on(
      table.churchId,
      table.publishedAt,
    ),
  ],
);

export const memberPostMedia = pgTable(
  'member_post_media',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    postId: uuid('post_id')
      .notNull()
      .references(() => memberPosts.id),
    mediaAssetId: uuid('media_asset_id')
      .notNull()
      .references(() => mediaAssets.id),
    sortOrder: integer('sort_order').notNull().default(0),
    altText: text('alt_text'),
    ...auditColumns,
  },
  (table) => [
    index('member_post_media_post_idx').on(
      table.churchId,
      table.postId,
      table.sortOrder,
    ),
  ],
);

export const memberPostReactions = pgTable(
  'member_post_reactions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    postId: uuid('post_id')
      .notNull()
      .references(() => memberPosts.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    reactionCode: text('reaction_code').notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('member_post_reactions_person_post_uidx').on(
      table.churchId,
      table.postId,
      table.personId,
    ),
    index('member_post_reactions_post_idx').on(table.churchId, table.postId),
  ],
);

export const memberPostComments = pgTable(
  'member_post_comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    postId: uuid('post_id')
      .notNull()
      .references(() => memberPosts.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    parentId: uuid('parent_id'),
    body: text('body').notNull(),
    status: text('status').notNull().default('visible'),
    ...auditColumns,
  },
  (table) => [
    index('member_post_comments_post_idx').on(
      table.churchId,
      table.postId,
      table.status,
    ),
    index('member_post_comments_parent_idx').on(table.parentId),
  ],
);

export const memberPostReports = pgTable(
  'member_post_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    postId: uuid('post_id')
      .notNull()
      .references(() => memberPosts.id),
    reporterPersonId: uuid('reporter_person_id')
      .notNull()
      .references(() => people.id),
    reason: text('reason').notNull(),
    status: text('status').notNull().default('open'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by'),
    ...auditColumns,
  },
  (table) => [
    index('member_post_reports_church_status_idx').on(
      table.churchId,
      table.status,
      table.createdAt,
    ),
  ],
);

/** In-app notices for authors (decline / remove). */
export const memberPostNotices = pgTable(
  'member_post_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    postId: uuid('post_id')
      .notNull()
      .references(() => memberPosts.id),
    kind: text('kind').notNull(),
    body: text('body').notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    ...auditColumns,
  },
  (table) => [
    index('member_post_notices_person_unread_idx').on(
      table.churchId,
      table.personId,
      table.readAt,
    ),
  ],
);
