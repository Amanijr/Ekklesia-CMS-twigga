import type { Ctx, PlatformCtx } from '@/platform/auth';
import { getDb, type Db } from '@/platform/db/client';
import { writePlatformAudit } from '@/platform/audit';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import {
  deepMergeSettings,
  normalizeLogoKeys,
  resolveChurchSettings,
  validateChurchSettingsDocument,
} from '@/modules/churches/settings-schema';
import { assertPlatformChurchesWrite } from './policies';
import * as repo from './repository';
import {
  CROSSLIFE_PILOT_DEPARTMENTS,
  CROSSLIFE_PILOT_MINISTRIES,
  CROSSLIFE_PILOT_POSITIONS,
  CROSSLIFE_PILOT_PROFILE,
  CROSSLIFE_PILOT_TEMPLATE_ID,
} from './templates/crosslife-pilot';

const KNOWN_TEMPLATES = [CROSSLIFE_PILOT_TEMPLATE_ID] as const;
export type ChurchTemplateId = (typeof KNOWN_TEMPLATES)[number];

function templatesApplied(
  settings: Record<string, unknown>,
): Record<string, string> {
  const block = settings.templates;
  if (!block || typeof block !== 'object' || Array.isArray(block)) return {};
  const applied = (block as Record<string, unknown>).applied;
  if (!applied || typeof applied !== 'object' || Array.isArray(applied)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(applied as Record<string, unknown>)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
}

/**
 * Apply a named church configuration template to an existing tenant.
 * Idempotent by name/title within the church; `force` allows re-stamp of profile
 * settings and applied-at timestamp.
 */
export async function applyChurchTemplate(
  platformCtx: PlatformCtx,
  churchId: string,
  body: { templateId: string; force?: boolean },
) {
  assertPlatformChurchesWrite(platformCtx);

  if (!KNOWN_TEMPLATES.includes(body.templateId as ChurchTemplateId)) {
    throw validationFailed([
      {
        field: 'templateId',
        code: 'unknown_template',
        message: `Unknown template. Supported: ${KNOWN_TEMPLATES.join(', ')}`,
      },
    ]);
  }

  const db = getDb();
  const church = await repo.getChurchById(db, churchId);
  if (!church) throw notFound();

  let existingSettings: Record<string, unknown> = {};
  let settingsRowId: string | null = null;
  const { getChurchSettings } = await import('@/modules/churches/repository');
    const settingsRow = await getChurchSettings(db, {
      actor: platformCtx.actor,
      churchId,
      requestId: platformCtx.requestId,
      locale: platformCtx.locale,
      permissions: new Set(['church:update']),
      isPlatformOperator: true,
    });
    existingSettings =
      (settingsRow?.settings as Record<string, unknown> | undefined) ?? {};
    settingsRowId = settingsRow?.id ?? null;

  const applied = templatesApplied(existingSettings);
  if (applied[body.templateId] && !body.force) {
    throw conflict(
      `Template "${body.templateId}" was already applied at ${applied[body.templateId]}. Pass force=true to re-apply.`,
    );
  }

  void settingsRowId;
  const summary = await applyCrosslifePilotTwigga(db, platformCtx, churchId, {
    existingSettings,
  });

  await writePlatformAudit(db, platformCtx, {
    action: 'platform.church.template_applied',
    entityType: 'church',
    entityId: churchId,
    churchId,
    metadata: { templateId: body.templateId, ...summary },
  });

  return {
    churchId,
    templateId: body.templateId,
    ...summary,
  };
}

async function applyCrosslifePilotTwigga(
  db: Db,
  platformCtx: PlatformCtx,
  churchId: string,
  opts: { existingSettings: Record<string, unknown> },
) {
  const ctx = templateTenantCtx(platformCtx, churchId);
  const { updateChurch, upsertChurchSettings } = await import(
    '@/modules/churches/repository'
  );
  const {
    listUnits,
    insertUnit,
    listProgrammesForUnit,
    insertProgramme,
    listPositions,
    insertPosition,
    updatePosition,
  } = await import('@/modules/organisation/repository');

  await updateChurch(db, ctx, {
    name: CROSSLIFE_PILOT_PROFILE.name,
    shortName: CROSSLIFE_PILOT_PROFILE.shortName,
    displayName: CROSSLIFE_PILOT_PROFILE.displayName,
  });

  const settingsPatch = {
    branding: { ...CROSSLIFE_PILOT_PROFILE.branding },
    identity: { ...CROSSLIFE_PILOT_PROFILE.identity },
    contact: { ...CROSSLIFE_PILOT_PROFILE.contact },
    location: { ...CROSSLIFE_PILOT_PROFILE.location },
    presence: { ...CROSSLIFE_PILOT_PROFILE.presence },
    templates: {
      applied: {
        ...templatesApplied(opts.existingSettings),
        [CROSSLIFE_PILOT_TEMPLATE_ID]: new Date().toISOString(),
      },
    },
  };

  let merged = deepMergeSettings(opts.existingSettings, settingsPatch);
  merged = normalizeLogoKeys(merged);
  const errors = validateChurchSettingsDocument(merged);
  if (errors.length > 0) throw validationFailed(errors);
  await upsertChurchSettings(db, ctx, merged);

  const units = await listUnits(db, ctx, { limit: 200 });
  const findUnit = (kind: string, name: string) =>
    units.find((u) => u.kind === kind && u.name === name)?.id ?? null;

  let departmentsCreated = 0;
  for (const dept of CROSSLIFE_PILOT_DEPARTMENTS) {
    const before = findUnit('department', dept.name);
    if (!before) {
      const id = await insertUnit(db, ctx, {
        kind: 'department',
        name: dept.name,
        description: dept.description,
        metadata: { proposed: true, source: CROSSLIFE_PILOT_TEMPLATE_ID },
      });
      units.push({
        id,
        kind: 'department',
        name: dept.name,
      } as (typeof units)[number]);
      departmentsCreated += 1;
    }
  }

  let programmesCreated = 0;
  for (const ministry of CROSSLIFE_PILOT_MINISTRIES) {
    let ministryId = findUnit('ministry', ministry.name);
    if (!ministryId) {
      ministryId = await insertUnit(db, ctx, {
        kind: 'ministry',
        name: ministry.name,
        description: ministry.description,
        metadata: { source: CROSSLIFE_PILOT_TEMPLATE_ID },
      });
      units.push({
        id: ministryId,
        kind: 'ministry',
        name: ministry.name,
      } as (typeof units)[number]);
    }
    if (ministry.programmes) {
      const existing = await listProgrammesForUnit(db, ctx, ministryId);
      for (const programmeName of ministry.programmes) {
        if (existing.some((p) => p.name === programmeName)) continue;
        await insertProgramme(db, ctx, {
          ministryUnitId: ministryId,
          name: programmeName,
        });
        programmesCreated += 1;
      }
    }
  }

  const positions = await listPositions(db, ctx, { limit: 200 });
  const findPosition = (title: string) =>
    positions.find((p) => p.title === title)?.id ?? null;

  let rootPositionId: string | null = null;
  let positionsCreated = 0;
  for (const position of CROSSLIFE_PILOT_POSITIONS) {
    let positionId = findPosition(position.title);
    if (!positionId) {
      positionId = await insertPosition(db, ctx, {
        title: position.title,
        description: position.description,
      });
      positions.push({
        id: positionId,
        title: position.title,
      } as (typeof positions)[number]);
      positionsCreated += 1;
    }
    if (!position.reportsToRoot) {
      rootPositionId = positionId;
    }
  }

  if (rootPositionId) {
    for (const position of CROSSLIFE_PILOT_POSITIONS) {
      if (!position.reportsToRoot) continue;
      const positionId = findPosition(position.title);
      if (!positionId) continue;
      await updatePosition(db, ctx, positionId, {
        reportsToPositionId: rootPositionId,
        description: position.description,
      });
    }
  }

  return {
    departmentsCreated,
    departmentsPresent: CROSSLIFE_PILOT_DEPARTMENTS.length,
    ministriesPresent: CROSSLIFE_PILOT_MINISTRIES.length,
    programmesCreated,
    positionsCreated,
    resolvedPreview: {
      name: CROSSLIFE_PILOT_PROFILE.name,
      productName: resolveChurchSettings(merged).branding.productName,
    },
  };
}

/** Exported for tests — build a tenant ctx shape (unused by applicator DB path). */
export function templateTenantCtx(
  platform: PlatformCtx,
  churchId: string,
): Ctx {
  return {
    actor: platform.actor,
    churchId,
    requestId: platform.requestId,
    locale: platform.locale,
    permissions: new Set(['units:write', 'positions:write', 'church:update']),
    isPlatformOperator: true,
  };
}
