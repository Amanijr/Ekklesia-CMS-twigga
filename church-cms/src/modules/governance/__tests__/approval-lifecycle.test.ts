import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveChurchSettings } from '../../churches/settings-schema.ts';
import {
  updateOfferingBodySchema,
  verifyOfferingBodySchema,
} from '../../finance/schemas.ts';
import {
  decideApprovalBodySchema,
  listApprovalsQuerySchema,
  payExpenseBodySchema,
  submitApprovalBodySchema,
  updateExpenseBodySchema,
} from '../schemas.ts';

describe('approval & verification lifecycle schemas', () => {
  it('supports approve, request_changes, and reject decisions', () => {
    assert.equal(
      decideApprovalBodySchema.parse({ action: 'approve' }).action,
      'approve',
    );
    assert.deepEqual(
      decideApprovalBodySchema.parse({
        action: 'request_changes',
        note: 'Please attach signed supplier invoice',
      }),
      {
        action: 'request_changes',
        note: 'Please attach signed supplier invoice',
      },
    );
    assert.equal(
      decideApprovalBodySchema.parse({
        action: 'reject',
        note: 'Duplicate claim',
      }).action,
      'reject',
    );
  });

  it('parses submission checklist payload with note and attachment', () => {
    const mediaId = '11111111-1111-4111-8111-111111111111';
    const parsed = submitApprovalBodySchema.parse({
      submissionNote: 'Urgent PA repair before Sunday service',
      attachmentMediaId: mediaId,
    });
    assert.equal(parsed.attachmentMediaId, mediaId);
    assert.equal(
      parsed.submissionNote,
      'Urgent PA repair before Sunday service',
    );
  });

  it('supports status=all, status=changes_requested, and mine=true on approval queries', () => {
    const mineQuery = listApprovalsQuerySchema.parse({
      status: 'changes_requested',
      mine: 'true',
    });
    assert.equal(mineQuery.status, 'changes_requested');
    assert.equal(mineQuery.mine, true);

    const allQuery = listApprovalsQuerySchema.parse({ status: 'all' });
    assert.equal(allQuery.status, 'all');
  });

  it('accepts expense draft/rejected revision fields and payment voucher media', () => {
    const mediaId = '22222222-2222-4222-8222-222222222222';
    const updated = updateExpenseBodySchema.parse({
      amountMinor: 25000000,
      purpose: 'Updated generator fuel receipt',
      attachmentMediaId: mediaId,
    });
    assert.equal(updated.amountMinor, 25000000);
    assert.equal(updated.attachmentMediaId, mediaId);

    const paid = payExpenseBodySchema.parse({
      paymentMethod: 'bank_transfer',
      paymentReference: 'CRDB-8841',
      paymentAttachmentMediaId: mediaId,
    });
    assert.equal(paid.paymentAttachmentMediaId, mediaId);
  });

  it('accepts offering verification note and offering resubmit updates', () => {
    const mediaId = '33333333-3333-4333-8333-333333333333';
    assert.deepEqual(verifyOfferingBodySchema.parse({}), {});
    assert.equal(
      verifyOfferingBodySchema.parse({ note: 'Count sheet #14 verified' }).note,
      'Count sheet #14 verified',
    );

    const updated = updateOfferingBodySchema.parse({
      amountMinor: 42000000,
      attachmentMediaId: mediaId,
    });
    assert.equal(updated.amountMinor, 42000000);
    assert.equal(updated.attachmentMediaId, mediaId);
  });

  it('resolves expenseReceiptRequiredMinMinor church threshold cleanly', () => {
    const defaults = resolveChurchSettings(undefined);
    assert.equal(defaults.thresholds.expenseReceiptRequiredMinMinor, null);

    const configured = resolveChurchSettings({
      thresholds: { expenseReceiptRequiredMinMinor: 5000000 },
    });
    assert.equal(
      configured.thresholds.expenseReceiptRequiredMinMinor,
      5000000,
    );
  });
});
