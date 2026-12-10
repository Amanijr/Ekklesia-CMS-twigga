import {
  twiggaGetDocument,
  twiggaQueryDocuments,
} from '@/platform/twigga/document';

export async function findIdentityAccountById(userAccountId: string) {
  const fields = await twiggaGetDocument(
    'identity/user_accounts',
    userAccountId,
  );
  if (!fields || fields.deletedAt) return null;
  return {
    id: userAccountId,
    email: typeof fields.email === 'string' ? fields.email : null,
    phoneE164: typeof fields.phoneE164 === 'string' ? fields.phoneE164 : null,
    status: String(fields.status ?? 'active'),
  };
}

export async function findIdentityAccountByEmailOrPhone(input: {
  email?: string;
  phoneE164?: string;
}) {
  const rows = await twiggaQueryDocuments('identity/user_accounts', {
    limit: 50,
  });
  const match = rows.find((r) => {
    if (r.fields.deletedAt) return false;
    if (input.email) return String(r.fields.email ?? '') === input.email;
    if (input.phoneE164) {
      return String(r.fields.phoneE164 ?? '') === input.phoneE164;
    }
    return false;
  });
  if (!match) return null;
  return {
    id: String(match.fields.id ?? match.id),
    status: String(match.fields.status ?? 'active'),
  };
}
