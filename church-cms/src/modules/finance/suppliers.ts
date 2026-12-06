import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { Ctx } from '@/platform/auth';
import { getDb } from '@/platform/db/client';
import { newId } from '@/platform/db/ids';
import { writeAudit } from '@/platform/audit';
import { conflict, notFound, validationFailed } from '@/platform/errors';
import { can } from '@/modules/access-control/can';
import { forbidden } from '@/platform/errors';
import { suppliers, supplierInvoices } from './db-schema';

function assertCanManageSuppliers(ctx: Ctx) {
  if (!can(ctx, 'disbursements:request') && !can(ctx, 'projects:write')) {
    throw forbidden();
  }
}

export async function listSuppliers(ctx: Ctx, limit = 100) {
  assertCanManageSuppliers(ctx);
  const rows = await getDb()
    .select()
    .from(suppliers)
    .where(and(eq(suppliers.churchId, ctx.churchId), isNull(suppliers.deletedAt)))
    .orderBy(asc(suppliers.code))
    .limit(limit);
  return {
    data: rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      contactName: r.contactName,
      phone: r.phone,
      email: r.email,
      status: r.status,
    })),
  };
}

export async function createSupplier(
  ctx: Ctx,
  body: {
    code: string;
    name: string;
    contactName?: string;
    phone?: string;
    email?: string;
  },
) {
  assertCanManageSuppliers(ctx);
  const db = getDb();
  const id = newId();
  try {
    await db.insert(suppliers).values({
      id,
      churchId: ctx.churchId,
      code: body.code,
      name: body.name,
      contactName: body.contactName,
      phone: body.phone,
      email: body.email,
      status: 'active',
      createdBy: ctx.actor.userAccountId,
      updatedBy: ctx.actor.userAccountId,
    });
  } catch (e) {
    if (
      typeof e === 'object' &&
      e &&
      'code' in e &&
      (e as { code?: string }).code === '23505'
    ) {
      throw conflict('Supplier code already exists.');
    }
    throw e;
  }
  await writeAudit(db, ctx, {
    action: 'finance.supplier.created',
    entityType: 'supplier',
    entityId: id,
  });
  return { id, ...body, status: 'active' as const };
}

export async function createSupplierInvoice(
  ctx: Ctx,
  body: {
    supplierId: string;
    invoiceNumber: string;
    invoiceDate: string;
    amountMinor: number;
    currency?: string;
    expenseId?: string;
    attachmentMediaId?: string;
  },
) {
  assertCanManageSuppliers(ctx);
  const db = getDb();
  const [supplier] = await db
    .select()
    .from(suppliers)
    .where(
      and(
        eq(suppliers.id, body.supplierId),
        eq(suppliers.churchId, ctx.churchId),
        isNull(suppliers.deletedAt),
      ),
    )
    .limit(1);
  if (!supplier) throw notFound();
  if (body.amountMinor <= 0) {
    throw validationFailed([
      { field: 'amountMinor', code: 'invalid', message: 'amountMinor must be positive' },
    ]);
  }
  const id = newId();
  await db.insert(supplierInvoices).values({
    id,
    churchId: ctx.churchId,
    supplierId: body.supplierId,
    expenseId: body.expenseId,
    invoiceNumber: body.invoiceNumber,
    invoiceDate: body.invoiceDate,
    amountMinor: body.amountMinor,
    currency: body.currency ?? 'TZS',
    status: body.expenseId ? 'linked' : 'open',
    attachmentMediaId: body.attachmentMediaId,
    createdBy: ctx.actor.userAccountId,
    updatedBy: ctx.actor.userAccountId,
  });
  await writeAudit(db, ctx, {
    action: 'finance.supplier_invoice.created',
    entityType: 'supplier_invoice',
    entityId: id,
  });
  return { id, ...body, status: body.expenseId ? 'linked' : 'open' };
}

export async function listSupplierInvoices(ctx: Ctx, supplierId?: string, limit = 50) {
  assertCanManageSuppliers(ctx);
  const db = getDb();
  const conditions = [
    eq(supplierInvoices.churchId, ctx.churchId),
    isNull(supplierInvoices.deletedAt),
  ];
  if (supplierId) conditions.push(eq(supplierInvoices.supplierId, supplierId));
  const rows = await db
    .select()
    .from(supplierInvoices)
    .where(and(...conditions))
    .orderBy(desc(supplierInvoices.invoiceDate))
    .limit(limit);
  return {
    data: rows.map((r) => ({
      id: r.id,
      supplierId: r.supplierId,
      expenseId: r.expenseId,
      invoiceNumber: r.invoiceNumber,
      invoiceDate: r.invoiceDate,
      amountMinor: r.amountMinor,
      currency: r.currency,
      status: r.status,
      attachmentMediaId: r.attachmentMediaId,
    })),
  };
}
