/* eslint-disable @typescript-eslint/no-explicit-any */
import * as twigga from './accounts-repository-twigga';
import type { Db } from '@/platform/db/client';
/* eslint-disable @typescript-eslint/no-explicit-any */

export async function getOperatorById(db: Db, id: string) {
   return (twigga.getOperatorByIdTwigga(id)) as any;
}

export async function countActivePlatformAdmins(
  db: Db,
  exceptOperatorId?: string,
): Promise<number> {
   return (twigga.countActivePlatformAdminsTwigga(exceptOperatorId)) as any;
}

export async function updateOperator(
  db: Db,
  id: string,
  patch: {
    status?: string;
    permissions?: string[];
    updatedBy: string;
  },
) {
   return (twigga.updateOperatorTwigga(id, patch)) as any;
}

export async function getAuthUserSecurity(db: Db, userAccountId: string) {
   return (twigga.getAuthUserSecurityTwigga(userAccountId)) as any;
}

export async function countSessionsForUser(db: Db, userAccountId: string) {
   return (twigga.countSessionsForUserTwigga(userAccountId)) as any;
}

export async function listSessions(
  db: Db,
  query: { userAccountId?: string; limit: number },
) {
   return (twigga.listSessionsTwigga(query)) as any;
}

export async function revokeSessionsForUser(db: Db, userAccountId: string) {
   return (twigga.revokeSessionsForUserTwigga(userAccountId)) as any;
}

export async function listTenantAccounts(
  db: Db,
  churchId: string,
  query: { q?: string; status?: string; limit: number },
) {
   return (twigga.listTenantAccountsTwigga(churchId, query)) as any;
}

export async function findTenantAccount(
  db: Db,
  churchId: string,
  userAccountId: string,
) {
   return (twigga.findTenantAccountTwigga(churchId, userAccountId)) as any;
}

export async function updateUserAccountStatus(
  db: Db,
  userAccountId: string,
  status: string,
  actorUserId: string,
) {
   return (twigga.updateUserAccountStatusTwigga(userAccountId, status, actorUserId)) as any;
}

export async function listServiceAccounts(db: Db) {
   return (twigga.listServiceAccountsTwigga()) as any;
}

export async function getServiceAccountById(db: Db, id: string) {
   return (twigga.getServiceAccountByIdTwigga(id)) as any;
}

export async function findServiceAccountByName(db: Db, name: string) {
   return (twigga.findServiceAccountByNameTwigga(name)) as any;
}

export async function insertServiceAccount(
  db: Db,
  input: {
    id: string;
    name: string;
    purpose: string;
    ownerUserId?: string | null;
    scopes: string[];
    environment: string;
    credentialHash: string;
    credentialPrefix: string;
    expiresAt?: Date | null;
    actorUserId: string;
  },
) {
   return (twigga.insertServiceAccountTwigga(input)) as any;
}

export async function updateServiceAccountCredentials(
  db: Db,
  id: string,
  input: {
    credentialHash: string;
    credentialPrefix: string;
    actorUserId: string;
  },
) {
   return (twigga.updateServiceAccountCredentialsTwigga(id, input)) as any;
}

export async function revokeServiceAccount(
  db: Db,
  id: string,
  actorUserId: string,
) {
   return (twigga.revokeServiceAccountTwigga(id, actorUserId)) as any;
}

export async function listChurchesBrief(db: Db) {
   return (twigga.listChurchesBriefTwigga()) as any;
}
