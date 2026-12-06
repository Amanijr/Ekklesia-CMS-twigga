import {
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

import { churches } from '@/modules/churches/db-schema';
import { expenses } from '@/modules/finance/db-schema';
import { organisationalUnits } from '@/modules/organisation/db-schema';
import { people, userAccounts } from '@/modules/people/db-schema';
import { auditColumns } from '@/platform/db/columns';

/**
 * Member operational service requests (pastoral booking, letters, testimony,
 * financial aid, etc.). Not leadership position nominations.
 */
export const memberServiceRequests = pgTable(
  'member_service_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    churchId: uuid('church_id')
      .notNull()
      .references(() => churches.id),
    serviceType: text('service_type').notNull(),
    status: text('status').notNull().default('pending'),
    requesterPersonId: uuid('requester_person_id')
      .notNull()
      .references(() => people.id),
    requesterUserId: uuid('requester_user_id')
      .notNull()
      .references(() => userAccounts.id),
    assigneePersonId: uuid('assignee_person_id').references(() => people.id),
    assigneeUserId: uuid('assignee_user_id').references(() => userAccounts.id),
    organisationalUnitId: uuid('organisational_unit_id').references(
      () => organisationalUnits.id,
    ),
    title: text('title'),
    body: text('body'),
    memberNote: text('member_note'),
    preferredTiming: text('preferred_timing'),
    visitKind: text('visit_kind'),
    letterPurpose: text('letter_purpose'),
    aidKind: text('aid_kind'),
    amountMinor: integer('amount_minor'),
    currency: text('currency').default('TZS'),
    offeredSlots: jsonb('offered_slots').notNull().default([]),
    selectedSlotId: text('selected_slot_id'),
    scheduledStartsAt: timestamp('scheduled_starts_at', { withTimezone: true }),
    scheduledEndsAt: timestamp('scheduled_ends_at', { withTimezone: true }),
    linkedExpenseId: uuid('linked_expense_id').references(() => expenses.id),
    reviewerNote: text('reviewer_note'),
    reviewedByUserId: uuid('reviewed_by_user_id'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    departmentDecidedByUserId: uuid('department_decided_by_user_id'),
    departmentDecidedAt: timestamp('department_decided_at', {
      withTimezone: true,
    }),
    ...auditColumns,
  },
  (table) => [
    index('member_service_requests_church_status_idx').on(
      table.churchId,
      table.status,
    ),
    index('member_service_requests_church_type_idx').on(
      table.churchId,
      table.serviceType,
    ),
    index('member_service_requests_requester_idx').on(
      table.churchId,
      table.requesterPersonId,
    ),
    index('member_service_requests_assignee_idx').on(
      table.churchId,
      table.assigneeUserId,
    ),
  ],
);
