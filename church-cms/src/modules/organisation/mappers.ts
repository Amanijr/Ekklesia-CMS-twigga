import type {
  AppointmentResponse,
  PositionResponse,
  ProgrammeResponse,
  UnitResponse,
} from './schemas';

type UnitRow = {
  id: string;
  code: string;
  kind: string;
  name: string;
  description: string | null;
  parentId: string | null;
  status: string;
  metadata: unknown;
};

type ProgrammeRow = {
  id: string;
  ministryUnitId: string | null;
  name: string;
  status: string;
};

type PositionRow = {
  id: string;
  code: string;
  title: string;
  description: string | null;
  organisationalUnitId: string | null;
  reportsToPositionId: string | null;
  status: string;
  occupancyPolicy: string;
};

type AppointmentRow = {
  id: string;
  positionId: string;
  personId: string;
  organisationalUnitId: string | null;
  appointmentKind: string;
  notes: string | null;
  appointedByUserId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: string;
};

export function toUnitResponse(row: UnitRow): UnitResponse {
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    name: row.name,
    description: row.description ?? null,
    parentId: row.parentId,
    status: row.status,
    metadata: (row.metadata ?? {}) as Record<string, unknown>,
  };
}

export function toProgrammeResponse(row: ProgrammeRow): ProgrammeResponse {
  return {
    id: row.id,
    ministryUnitId: row.ministryUnitId ?? '',
    name: row.name,
    status: row.status,
  };
}

export function toPositionResponse(row: PositionRow): PositionResponse {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description ?? null,
    organisationalUnitId: row.organisationalUnitId,
    reportsToPositionId: row.reportsToPositionId,
    status: row.status,
    occupancyPolicy: row.occupancyPolicy,
  };
}

export function toAppointmentResponse(row: AppointmentRow): AppointmentResponse {
  return {
    id: row.id,
    positionId: row.positionId,
    personId: row.personId,
    organisationalUnitId: row.organisationalUnitId,
    appointmentKind: row.appointmentKind,
    notes: row.notes ?? null,
    appointedByUserId: row.appointedByUserId,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo,
    status: row.status,
  };
}
