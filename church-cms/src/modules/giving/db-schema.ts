/**
 * Member Giving domain tables that are NOT official ledger records.
 * Official income stays on finance.offerings / partnerships contributions.
 */
import {
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { churches } from '@/modules/churches/db-schema';
import { people } from '@/modules/people/db-schema';
import { auditColumns } from '@/platform/db/columns';
import type { StatementSnapshot } from './statement-types';

/** Private Sunday self-records — visible only to the member; never GL. */
export const memberPrivateOfferingNotes = pgTable(
  'member_private_offering_notes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    serviceDate: date('service_date').notNull(),
    serviceLabel: text('service_label'),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull().default('TZS'),
    note: text('note'),
    ...auditColumns,
  },
  (table) => [
    index('member_private_offering_notes_person_idx').on(
      table.churchId,
      table.personId,
      table.serviceDate,
    ),
  ],
);

/** Correction / discrepancy cases raised by members (workflow Phase 8). */
export const memberFinancialQueries = pgTable(
  'member_financial_queries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    category: text('category').notNull(),
    subjectType: text('subject_type'),
    subjectId: uuid('subject_id'),
    message: text('message').notNull(),
    // open | in_review | resolved | rejected | closed
    status: text('status').notNull().default('open'),
    resolutionNote: text('resolution_note'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by'),
    ...auditColumns,
  },
  (table) => [
    index('member_financial_queries_church_status_idx').on(
      table.churchId,
      table.status,
    ),
    index('member_financial_queries_person_idx').on(
      table.churchId,
      table.personId,
    ),
  ],
);

/** Generated personal giving statements (official gifts only; snapshot for PDF). */
export const memberGivingStatements = pgTable(
  'member_giving_statements',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    personId: uuid('person_id')
      .notNull()
      .references(() => people.id),
    periodFrom: date('period_from').notNull(),
    periodTo: date('period_to').notNull(),
    lineCount: integer('line_count').notNull(),
    snapshot: jsonb('snapshot')
      .$type<StatementSnapshot>()
      .notNull()
      .default({} as StatementSnapshot),
    generatedAt: timestamp('generated_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    ...auditColumns,
  },
  (table) => [
    index('member_giving_statements_person_idx').on(
      table.churchId,
      table.personId,
      table.generatedAt,
    ),
  ],
);
