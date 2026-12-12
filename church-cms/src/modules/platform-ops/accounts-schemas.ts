import { z } from 'zod';

import { PLATFORM_PERMISSIONS } from './platform-permissions';

export const patchOperatorBodySchema = z
  .object({
    status: z.enum(['active', 'suspended']).optional(),
    permissions: z.array(z.enum(PLATFORM_PERMISSIONS)).min(1).optional(),
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
  })
  .strict()
  .refine(
    (b) => b.status !== undefined || b.permissions !== undefined,
    'Provide status and/or permissions to update.',
  );

export type PatchOperatorBody = z.infer<typeof patchOperatorBodySchema>;

export const listTenantAccountsQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    status: z.enum(['active', 'suspended', 'locked']).optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export type ListTenantAccountsQuery = z.infer<
  typeof listTenantAccountsQuerySchema
>;

export const patchTenantAccountBodySchema = z
  .object({
    /** Technical account status only — never membership/roles/leadership. */
    status: z.enum(['active', 'suspended', 'locked']),
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
  })
  .strict();

export type PatchTenantAccountBody = z.infer<
  typeof patchTenantAccountBodySchema
>;

export const listSessionsQuerySchema = z
  .object({
    userAccountId: z.guid().optional(),
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;

export const createServiceAccountBodySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        'Use a lowercase slug name like “notify-worker”.',
      ),
    purpose: z.string().trim().min(8).max(500),
    scopes: z.array(z.string().trim().min(1).max(80)).max(40).default([]),
    environment: z.enum(['all', 'development', 'staging', 'production']).default('all'),
    ownerUserId: z.guid().optional(),
    expiresAt: z.string().datetime().optional(),
  })
  .strict();

export type CreateServiceAccountBody = z.infer<
  typeof createServiceAccountBodySchema
>;

export const rotateServiceAccountBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
  })
  .strict();

export type RotateServiceAccountBody = z.infer<
  typeof rotateServiceAccountBodySchema
>;

export const revokeServiceAccountBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
  })
  .strict();

export type RevokeServiceAccountBody = z.infer<
  typeof revokeServiceAccountBodySchema
>;

export const listDirectoryAccountsQuerySchema = z
  .object({
    q: z.string().trim().max(120).optional(),
    status: z
      .enum([
        'active',
        'pending',
        'locked',
        'frozen',
        'suspended',
        'disabled',
        'pending_deletion',
      ])
      .optional(),
    churchId: z.guid().optional(),
    includeDeleted: z
      .enum(['0', '1'])
      .optional()
      .transform((value) => value === '1'),
    limit: z.coerce.number().int().min(1).max(200).default(100),
  })
  .strict();

export type ListDirectoryAccountsQuery = z.infer<
  typeof listDirectoryAccountsQuerySchema
>;

export const patchDirectoryAccountBodySchema = z
  .object({
    status: z.enum([
      'active',
      'locked',
      'frozen',
      'suspended',
      'disabled',
      'pending_deletion',
    ]),
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
  })
  .strict();

export type PatchDirectoryAccountBody = z.infer<
  typeof patchDirectoryAccountBodySchema
>;

export const accountReasonBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
  })
  .strict();

export type AccountReasonBody = z.infer<typeof accountReasonBodySchema>;

export const verifyDirectoryAccountBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
    evidence: z
      .string()
      .trim()
      .min(8, 'Record the verification evidence (at least 8 characters).')
      .max(1000),
  })
  .strict();

export type VerifyDirectoryAccountBody = z.infer<
  typeof verifyDirectoryAccountBodySchema
>;

export const deleteDirectoryAccountBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
    confirm: z.literal('DELETE'),
  })
  .strict();

export type DeleteDirectoryAccountBody = z.infer<
  typeof deleteDirectoryAccountBodySchema
>;

export const accountMfaAssistBodySchema = z
  .object({
    sessionId: z
      .string()
      .trim()
      .min(16, 'A session identifier is required.')
      .max(128),
    reason: z
      .string()
      .trim()
      .min(8, 'Write a short reason (at least 8 characters).')
      .max(500),
    pin: z
      .string()
      .regex(/^\d{4,8}$/, 'PIN must be 4 to 8 digits.'),
  })
  .strict();

export type AccountMfaAssistBody = z.infer<typeof accountMfaAssistBodySchema>;

export const listAccountActivityQuerySchema = z
  .object({
    category: z
      .enum([
        'account_lifecycle',
        'authentication',
        'mfa',
        'session',
        'recovery',
        'platform_admin',
        'tenant',
      ])
      .optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    churchId: z.guid().optional(),
    limit: z.coerce.number().int().min(1).max(50).default(25),
    cursor: z.string().trim().max(256).optional(),
  })
  .strict();

export type ListAccountActivityQuery = z.infer<
  typeof listAccountActivityQuerySchema
>;
