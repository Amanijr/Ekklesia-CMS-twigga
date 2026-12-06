/** Silent Ministry Partnerships — confidential finance domain. */
import {
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

import { churches } from '@/modules/churches/db-schema';
import { funds, journals } from '@/modules/finance/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import { people } from '@/modules/people/db-schema';
import { auditColumns } from '@/platform/db/columns';

export const ministryPartnerships = pgTable('ministry_partnerships', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  personId: uuid('person_id')
    .notNull()
    .references(() => people.id),
  organisationalUnitId: uuid('organisational_unit_id')
    .notNull()
    .references(() => organisationalUnits.id),
  fundId: uuid('fund_id').references(() => funds.id),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  // daily | weekly | monthly | quarterly | annually | custom
  frequency: text('frequency').notNull(),
  customIntervalDays: integer('custom_interval_days'),
  startsOn: date('starts_on').notNull(),
  endsOn: date('ends_on'),
  paymentPreference: text('payment_preference'),
  memberNote: text('member_note'),
  financeNote: text('finance_note'),
  // pending | active | paused | ended | rejected
  status: text('status').notNull().default('pending'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  approvedBy: uuid('approved_by'),
  rejectedAt: timestamp('rejected_at', { withTimezone: true }),
  rejectedBy: uuid('rejected_by'),
  rejectionReason: text('rejection_reason'),
  ...auditColumns,
});

/** Expected installment for an approved partnership (not income until verified). */
export const partnershipDueItems = pgTable(
  'partnership_due_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    partnershipId: uuid('partnership_id')
      .notNull()
      .references(() => ministryPartnerships.id),
    dueOn: date('due_on').notNull(),
    amountMinor: integer('amount_minor').notNull(),
    currency: text('currency').notNull().default('TZS'),
    // open | partial | paid | waived | cancelled
    status: text('status').notNull().default('open'),
    /** Idempotency key e.g. `2026-01` / `2026-W12` / custom period. */
    periodKey: text('period_key').notNull(),
    ...auditColumns,
  },
  (table) => [
    uniqueIndex('partnership_due_items_period_uidx')
      .on(table.partnershipId, table.periodKey)
      .where(sql`${table.deletedAt} is null`),
    index('partnership_due_items_church_due_idx').on(
      table.churchId,
      table.dueOn,
      table.status,
    ),
    index('partnership_due_items_partnership_idx').on(
      table.partnershipId,
      table.status,
    ),
  ],
);

export const partnershipContributions = pgTable('partnership_contributions', {
  id: uuid('id').primaryKey().defaultRandom(),
  churchId: uuid('church_id')
    .notNull()
    .references(() => churches.id),
  partnershipId: uuid('partnership_id')
    .notNull()
    .references(() => ministryPartnerships.id),
  dueItemId: uuid('due_item_id').references(() => partnershipDueItems.id),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull().default('TZS'),
  paidOn: date('paid_on').notNull(),
  paymentMethod: text('payment_method'),
  reference: text('reference'),
  note: text('note'),
  // member | finance
  source: text('source').notNull().default('member'),
  // pending | verified | rejected
  status: text('status').notNull().default('pending'),
  recordedBy: uuid('recorded_by'),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  verifiedBy: uuid('verified_by'),
  rejectedAt: timestamp('rejected_at', { withTimezone: true }),
  rejectedBy: uuid('rejected_by'),
  rejectionReason: text('rejection_reason'),
  journalId: uuid('journal_id').references(() => journals.id),
  ...auditColumns,
});
