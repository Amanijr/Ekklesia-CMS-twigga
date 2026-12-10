import type { Ctx } from '@/platform/auth';
import type { Db } from '@/platform/db/client';
import * as unitsTwigga from './units-twigga';
import * as positionsTwigga from './positions-twigga';
import type {
  CreateAppointmentBody,
  CreatePositionBody,
  CreateProgrammeBody,
  CreateUnitBody,
  ListAppointmentsQuery,
  ListPositionsQuery,
  ListUnitsQuery,
  UpdatePositionBody,
  UpdateUnitBody,
} from './schemas';

export async function listUnits(db: Db, ctx: Ctx, query: ListUnitsQuery) {
  
    return unitsTwigga.listUnitsTwigga(ctx, query);
}

export async function listAllUnitParentEdges(db: Db, ctx: Ctx) {
  
    return unitsTwigga.listAllUnitParentEdgesTwigga(ctx);
}

export async function getUnitById(db: Db, ctx: Ctx, unitId: string) {
  
    const doc = await unitsTwigga.getUnitTwigga(ctx, unitId);
    return doc ? unitsTwigga.unitRowFromDoc(doc) : null;
}

export async function insertUnit(db: Db, ctx: Ctx, body: CreateUnitBody) {
  
    return unitsTwigga.insertUnitTwigga(ctx, body);
}

export async function updateUnit(
  db: Db,
  ctx: Ctx,
  unitId: string,
  body: UpdateUnitBody,
) {
  
    await unitsTwigga.updateUnitTwigga(ctx, unitId, body);
    return;
}

export async function insertProgramme(db: Db, ctx: Ctx, body: CreateProgrammeBody) {
  
    return positionsTwigga.insertProgrammeTwigga(ctx, body);
}

export async function getProgrammeById(db: Db, ctx: Ctx, programmeId: string) {
  
    return positionsTwigga.getProgrammeTwigga(ctx, programmeId);
}

export async function listProgrammesForUnit(db: Db, ctx: Ctx, ministryUnitId: string) {
  
    return positionsTwigga.listProgrammesForUnitTwigga(ctx, ministryUnitId);
}

export async function listPositions(db: Db, ctx: Ctx, query: ListPositionsQuery) {
  
    return positionsTwigga.listPositionsTwigga(ctx, query);
}

export async function listAllPositionReportEdges(db: Db, ctx: Ctx) {
  
    return positionsTwigga.listAllPositionReportEdgesTwigga(ctx);
}

export async function getPositionById(db: Db, ctx: Ctx, positionId: string) {
  
    return positionsTwigga.getPositionTwigga(ctx, positionId);
}

export async function insertPosition(db: Db, ctx: Ctx, body: CreatePositionBody) {
  
    return positionsTwigga.insertPositionTwigga(ctx, body);
}

export async function updatePosition(
  db: Db,
  ctx: Ctx,
  positionId: string,
  body: UpdatePositionBody,
) {
  
    await positionsTwigga.updatePositionTwigga(ctx, positionId, body);
    return;
}

export async function countActiveAppointmentsForPosition(
  db: Db,
  ctx: Ctx,
  positionId: string,
) {
  
    return positionsTwigga.countActiveAppointmentsForPositionTwigga(
      ctx,
      positionId,
    );
}

export async function listAppointments(db: Db, ctx: Ctx, query: ListAppointmentsQuery) {
  
    return positionsTwigga.listAppointmentsTwigga(ctx, query);
}

export async function getAppointmentById(db: Db, ctx: Ctx, appointmentId: string) {
  
    return positionsTwigga.getAppointmentByIdTwigga(ctx, appointmentId);
}

export async function insertAppointment(
  db: Db,
  ctx: Ctx,
  body: CreateAppointmentBody,
) {
  
    return positionsTwigga.insertAppointmentTwigga(ctx, body);
}

export async function listAppointmentHistory(
  db: Db,
  appointmentId: string,
  ctx?: Ctx,
) {
  
    if (!ctx) return [];
    return positionsTwigga.listAppointmentHistoryTwigga(ctx, appointmentId);
}

export async function updateProgramme(
  db: Db,
  ctx: Ctx,
  programmeId: string,
  body: { name?: string; status?: string },
) {
  
    await positionsTwigga.updateProgrammeTwigga(ctx, programmeId, body);
    return;
}

export async function endAppointment(
  db: Db,
  ctx: Ctx,
  appointmentId: string,
  effectiveTo: string,
  reason?: string,
) {
  
    await positionsTwigga.endAppointmentTwigga(
      ctx,
      appointmentId,
      effectiveTo,
      reason,
    );
    return;
}
