import { z } from 'zod';

import { optionalTanzaniaPhoneE164Schema } from '@/platform/phone';

export const pinRecoveryRequestBodySchema = z
  .object({
    email: z.string().email().optional(),
    phoneE164: optionalTanzaniaPhoneE164Schema,
  })
  .strict()
  .superRefine((val, ctx) => {
    const hasEmail = Boolean(val.email);
    const hasPhone = Boolean(val.phoneE164);
    if (hasEmail === hasPhone) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter either your phone number or your email — not both.',
        path: hasEmail ? ['email'] : ['phoneE164'],
      });
    }
  });

export const pinRecoveryConfirmBodySchema = z
  .object({
    token: z.string().min(20).max(200),
    pin: z.string().regex(/^\d{4,8}$/, 'PIN must be 4–8 digits'),
  })
  .strict();

export type PinRecoveryRequestBody = z.infer<typeof pinRecoveryRequestBodySchema>;
export type PinRecoveryConfirmBody = z.infer<typeof pinRecoveryConfirmBodySchema>;
