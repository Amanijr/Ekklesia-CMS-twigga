import { z } from 'zod';

export const pinSchema = z
  .string()
  .regex(/^\d{4,8}$/, 'PIN must be 4–8 digits');

export const changePinBodySchema = z
  .object({
    currentPin: pinSchema,
    newPin: pinSchema,
  })
  .strict()
  .refine((v) => v.currentPin !== v.newPin, {
    message: 'New PIN must be different from the current PIN.',
    path: ['newPin'],
  });

export type ChangePinBody = z.infer<typeof changePinBodySchema>;
