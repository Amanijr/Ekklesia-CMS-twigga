/**
 * Media pipeline tables (Phase B1) — resumable upload sessions.
 * Blobs still live in the local store; `media_assets` remains in platform schema.
 */
import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { churches } from '@/modules/churches/db-schema';
import { mediaAssets } from '@/modules/platform/db-schema';

export const mediaUploadSessions = pgTable(
  'media_upload_sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    createdBy: uuid('created_by').notNull(),
    fileName: text('file_name').notNull(),
    declaredContentType: text('declared_content_type').notNull(),
    totalBytes: integer('total_bytes').notNull(),
    chunkBytes: integer('chunk_bytes').notNull(),
    chunksTotal: integer('chunks_total').notNull(),
    /** 0-based indexes received so far (idempotent PUT). */
    chunksReceived: integer('chunks_received')
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    /** open | completed | expired | failed */
    status: text('status').notNull().default('open'),
    mediaAssetId: uuid('media_asset_id').references(() => mediaAssets.id),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedBy: uuid('updated_by'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (table) => [
    index('media_upload_sessions_church_status_idx').on(
      table.churchId,
      table.status,
    ),
    index('media_upload_sessions_church_expires_idx').on(
      table.churchId,
      table.expiresAt,
    ),
  ],
);
