import { validationFailed } from '@/platform/errors';

/** v1 blocks formally required contributions until product design lands. */
export function assertProjectPolicyAllowed(
  policy: string | undefined,
  field = 'contributionPolicy',
): void {
  if (policy === 'required') {
    throw validationFailed([
      {
        field,
        code: 'not_enabled',
        message:
          'Formally required contributions are not enabled in v1; use voluntary or voluntary_commitment',
      },
    ]);
  }
}
