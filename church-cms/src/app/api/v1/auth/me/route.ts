import {
  jsonOk,
  resolveRequestId,
  toProblemResponse,
} from '@/platform/http';
import {
  getAuthMe,
  requireCtx,
  resolveSessionClaims,
} from '@/platform/auth';
import { unauthorized } from '@/platform/errors';
import { findIdentityAccountById } from '@/platform/auth/identity-twigga';

export const GET = async (request: Request): Promise<Response> => {
  const requestId = resolveRequestId(request);
  try {
    const session = await resolveSessionClaims(request);
    if (!session) throw unauthorized();

    // Platform operators may have no church until they enter one for support.
    if (!session.activeChurchId && session.isPlatformOperator) {
      const account = await findIdentityAccountById(session.userAccountId);
      return jsonOk(
        {
          actor: {
            userAccountId: session.userAccountId,
            personId: null,
            email: account?.email ?? session.email ?? null,
            phoneE164: account?.phoneE164 ?? null,
            status: account?.status ?? null,
          },
          church: null,
          organisationUser: null,
          roles: [],
          permissions: [],
          locale: session.locale ?? 'en',
          authMode: 'session',
          mfaRequired: false,
          isPlatformOperator: true,
          user: { isPlatformOperator: true },
        },
        requestId,
      );
    }

    const ctx = requireCtx({
      requestId,
      session,
      acceptLanguage: request.headers.get('accept-language'),
    });
    return jsonOk(await getAuthMe(ctx), requestId);
  } catch (error) {
    return toProblemResponse(error, requestId);
  }
};
