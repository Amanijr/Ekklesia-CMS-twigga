import { z } from 'zod';
import {
  AID_KINDS,
  LETTER_PURPOSES,
  MAX_OFFERED_SLOTS,
  SERVICE_STATUSES,
  SERVICE_TYPES,
  VISIT_KINDS,
} from './constants';

const isoDateTime = z.string().datetime({ offset: true });

export const createServiceRequestBodySchema = z
  .object({
    serviceType: z.enum(SERVICE_TYPES),
    assigneePersonId: z.guid().optional(),
    organisationalUnitId: z.guid().optional(),
    title: z.string().trim().min(1).max(200).optional(),
    body: z.string().trim().min(1).max(5000).optional(),
    memberNote: z.string().trim().min(1).max(2000).optional(),
    preferredTiming: z.string().trim().min(1).max(500).optional(),
    visitKind: z.enum(VISIT_KINDS).optional(),
    letterPurpose: z.enum(LETTER_PURPOSES).optional(),
    aidKind: z.enum(AID_KINDS).optional(),
    amountMinor: z.number().int().positive().optional(),
    currency: z.enum(['TZS', 'USD']).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    const t = val.serviceType;
    if (
      t === 'pastoral_appointment' ||
      t === 'marriage_counselling' ||
      t === 'counselling'
    ) {
      if (!val.assigneePersonId) {
        ctx.addIssue({
          code: 'custom',
          path: ['assigneePersonId'],
          message: 'Choose a pastor or counsellor',
        });
      }
    }
    if (t === 'testimony' && !val.body) {
      ctx.addIssue({
        code: 'custom',
        path: ['body'],
        message: 'Testimony text is required',
      });
    }
    if (t === 'financial_aid') {
      if (!val.aidKind) {
        ctx.addIssue({
          code: 'custom',
          path: ['aidKind'],
          message: 'Aid kind is required',
        });
      }
      if (!val.amountMinor) {
        ctx.addIssue({
          code: 'custom',
          path: ['amountMinor'],
          message: 'Amount is required',
        });
      }
      if (!val.memberNote && !val.body) {
        ctx.addIssue({
          code: 'custom',
          path: ['memberNote'],
          message: 'Reason is required',
        });
      }
    }
    if (t === 'volunteer_interest' && !val.organisationalUnitId) {
      ctx.addIssue({
        code: 'custom',
        path: ['organisationalUnitId'],
        message: 'Choose a ministry',
      });
    }
    if (t === 'visitation' && !val.visitKind) {
      ctx.addIssue({
        code: 'custom',
        path: ['visitKind'],
        message: 'Hospital or home is required',
      });
    }
    if (
      (t === 'introduction_letter' || t === 'membership_transfer_letter') &&
      !val.memberNote &&
      !val.body
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['memberNote'],
        message: 'Details are required',
      });
    }
  });
export type CreateServiceRequestBody = z.infer<
  typeof createServiceRequestBodySchema
>;

export const listServiceRequestsQuerySchema = z
  .object({
    status: z.enum(SERVICE_STATUSES).optional(),
    type: z.enum(SERVICE_TYPES).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();
export type ListServiceRequestsQuery = z.infer<
  typeof listServiceRequestsQuerySchema
>;

export const offerSlotsBodySchema = z
  .object({
    slots: z
      .array(
        z
          .object({
            startsAt: isoDateTime,
            endsAt: isoDateTime.optional(),
          })
          .strict(),
      )
      .min(1)
      .max(MAX_OFFERED_SLOTS),
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();
export type OfferSlotsBody = z.infer<typeof offerSlotsBodySchema>;

export const pickSlotBodySchema = z
  .object({
    slotId: z.string().trim().min(1).max(80),
  })
  .strict();
export type PickSlotBody = z.infer<typeof pickSlotBodySchema>;

export const decideNoteBodySchema = z
  .object({
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();
export type DecideNoteBody = z.infer<typeof decideNoteBodySchema>;

export const departmentDecideBodySchema = z
  .object({
    action: z.enum(['approve', 'decline']),
    note: z.string().trim().min(1).max(1000).optional(),
  })
  .strict();
export type DepartmentDecideBody = z.infer<typeof departmentDecideBodySchema>;
