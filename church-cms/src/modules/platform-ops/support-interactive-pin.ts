import type { PlatformCtx } from '@/platform/auth';
import { validationFailed } from '@/platform/errors';
import { confirmOperatorPin } from './reauth-service';

const PIN_PATTERN = /^\d{4,8}$/;

/**
 * Interactive support requires a fresh operator PIN before a session is created.
 * Read access does not re-authenticate.
 */
export async function authorizeInteractiveSupportPin(
  ctx: PlatformCtx,
  accessLevel: 'read' | 'interactive',
  pin: string | undefined,
  confirm: typeof confirmOperatorPin = confirmOperatorPin,
): Promise<{ confirmed: boolean }> {
  if (accessLevel !== 'interactive') {
    return { confirmed: false };
  }
  if (!pin || !PIN_PATTERN.test(pin)) {
    throw validationFailed([
      {
        field: 'pin',
        code: 'required',
        message: 'Confirm with your PIN for interactive support access.',
      },
    ]);
  }
  await confirm(ctx, { pin });
  return { confirmed: true };
}
