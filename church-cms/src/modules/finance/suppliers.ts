import type { Ctx } from '@/platform/auth';
import { can } from '@/modules/access-control/can';
import { forbidden } from '@/platform/errors';

function assertCanManageSuppliers(ctx: Ctx) {
  if (!can(ctx, 'disbursements:request') && !can(ctx, 'projects:write')) {
    throw forbidden();
  }
}

export async function listSuppliers(ctx: Ctx, limit = 100) {
  
    const ops = await import('./ops-twigga');
    return ops.listSuppliersTwigga(ctx, limit);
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
  
    const ops = await import('./ops-twigga');
    return ops.createSupplierTwigga(ctx, body);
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
  
    const ops = await import('./ops-twigga');
    return ops.createSupplierInvoiceTwigga(ctx, body);
}

export async function listSupplierInvoices(ctx: Ctx, supplierId?: string, limit = 50) {
  
    const ops = await import('./ops-twigga');
    return ops.listSupplierInvoicesTwigga(ctx, supplierId, limit);
}
