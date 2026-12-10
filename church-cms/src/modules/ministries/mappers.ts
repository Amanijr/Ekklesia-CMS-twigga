import type { ParticipationRequestResponse, ParticipationResponse } from './schemas';

type ParticipationRow = {
  id: string;
  organisationalUnitId: string;
  personId: string;
  roleInUnit: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
};

type RequestRow = {
  id: string;
  organisationalUnitId: string;
  personId: string;
  status: string;
  decidedAt: Date | null;
  createdAt: Date;
};

export function toParticipationResponse(row: ParticipationRow): ParticipationResponse {
  return {
    id: row.id,
    organisationalUnitId: row.organisationalUnitId,
    personId: row.personId,
    roleInUnit: row.roleInUnit,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
    status: row.status,
  };
}

export function toParticipationRequestResponse(
  row: RequestRow,
): ParticipationRequestResponse {
  return {
    id: row.id,
    organisationalUnitId: row.organisationalUnitId,
    personId: row.personId,
    status: row.status,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
