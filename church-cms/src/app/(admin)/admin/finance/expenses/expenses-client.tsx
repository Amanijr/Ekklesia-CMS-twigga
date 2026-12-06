'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useRole, useSession } from '@/app/_ekklesia/session';
import { Icon } from '@/app/_ekklesia/icons';
import {
  Badge,
  Button,
  buttonClassName,
  Dialog,
  DialogFooter,
  Field,
  Input,
  PageHeader,
  Panel,
  Select,
  StatusPill,
  Tab,
  TabList,
  Table,
  TableWrap,
  Tabs,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import type { Fund, OrganisationalUnit } from '../../../_lib/api-types';
import {
  EvidenceDropzone,
  EvidencePreview,
  LifecycleStepper,
  notifyWorkflowChanged,
  SubmissionChecklistDialog,
} from '../../../_components/approval-lifecycle';
import { FormDialog, ListState } from '../../../_components/kit';
import { errorMessage, todayLocalIso, toMinorUnits } from '../../../_lib/errors';
import { formatDate, formatMoney } from '../../../_lib/format';
import { useApiList } from '../../../_lib/use-api-list';
import { accountLabel, type Account } from '../_lib/finance-types';
import type { Expense } from './expense-types';

const FILTERS = ['all', 'draft', 'pending_approval', 'approved', 'posted', 'rejected'] as const;
type Filter = (typeof FILTERS)[number];

const PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'mobile_money',
  'cheque',
  'other',
] as const;

const TONE = {
  draft: 'neutral',
  pending_approval: 'pending',
  approved: 'info',
  rejected: 'danger',
  posted: 'success',
} as const;

export function ExpensesClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tf = useTranslations('AdminFinance');
  const tl = useTranslations('ApprovalLifecycle');
  const tCommon = useTranslations('Common');
  const { can } = useRole();
  const { church } = useSession();
  const { push } = useToast();

  const canRequest = can('disbursements:request');
  const canPay = can('disbursements:pay');
  const receiptThresholdMinor =
    church?.config?.thresholds?.expenseReceiptRequiredMinMinor ?? null;

  const [filter, setFilter] = useState<Filter>('all');
  const expenses = useApiList<Expense>(
    `/api/v1/expenses?limit=100${filter === 'all' ? '' : `&status=${filter}`}`,
  );
  const accounts = useApiList<Account>('/api/v1/accounts');
  const funds = useApiList<Fund>('/api/v1/funds');
  const units = useApiList<OrganisationalUnit>('/api/v1/organisational-units?limit=100');
  const suppliers = useApiList<{
    id: string;
    code: string;
    name: string;
    status: string;
  }>('/api/v1/suppliers?limit=100');

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [submittingExpense, setSubmittingExpense] = useState<Expense | null>(null);
  const [payingExpense, setPayingExpense] = useState<Expense | null>(null);
  const [previewExpense, setPreviewExpense] = useState<Expense | null>(null);
  const [addingSupplier, setAddingSupplier] = useState(false);

  const accountById = useMemo(
    () => new Map(accounts.items.map((a) => [a.id, a])),
    [accounts.items],
  );
  const unitById = useMemo(() => new Map(units.items.map((u) => [u.id, u])), [units.items]);

  const statusLabel = (status: string): string => {
    switch (status) {
      case 'all':
        return tf('statusAll');
      case 'draft':
        return tf('statusDraft');
      case 'pending_approval':
        return tf('statusPendingApproval');
      case 'approved':
        return tf('statusApproved');
      case 'posted':
        return tf('statusPosted');
      case 'rejected':
        return tf('statusRejected');
      default:
        return status;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('expenses')}
        lede={t('expensesLede')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/approvals"
              className={buttonClassName({ variant: 'secondary' })}
            >
              {t('approvals')}
            </Link>
            {canRequest ? (
              <>
                <Button
                  variant="secondary"
                  onClick={() => setAddingSupplier(true)}
                >
                  {tf('addSupplier')}
                </Button>
                <Button iconLeft="plus" onClick={() => setCreating(true)}>
                  {tf('newExpense')}
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      <p className="text-sm text-muted-foreground">{tf('expensePayHint')}</p>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)}>
        <TabList aria-label={tf('expenseStatusAria')}>
          {FILTERS.map((f) => (
            <Tab key={f} value={f}>
              {statusLabel(f)}
            </Tab>
          ))}
        </TabList>
      </Tabs>

      <Panel
        title={tf('expensesPanel')}
        subtitle={
          expenses.loading
            ? tf('loading')
            : tf('shownCount', { count: expenses.items.length })
        }
        flush
      >
        <ListState
          loading={expenses.loading}
          error={expenses.error}
          forbidden={expenses.forbidden}
          isEmpty={expenses.items.length === 0}
          onRetry={() => void expenses.reload()}
          empty={{
            icon: 'wallet',
            title: tf('noExpensesHere'),
            description: tf('noExpensesBody'),
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('purpose')}</TH>
                  <TH>{tf('date')}</TH>
                  <TH className="text-right">{tf('amount')}</TH>
                  <TH className="hidden lg:table-cell">{tf('accountsCol')}</TH>
                  <TH>{tf('status')}</TH>
                  <TH className="text-right">{tf('actions')}</TH>
                </TR>
              </THead>
              <TBody>
                {expenses.items.map((e) => {
                  const hasAnyProof = Boolean(
                    e.attachmentMediaId || e.paymentAttachmentMediaId,
                  );
                  const feedback = e.latestApproval;
                  const showFeedbackNote =
                    feedback?.note &&
                    (e.status === 'rejected' ||
                      (e.status === 'draft' &&
                        feedback.approvalStatus === 'changes_requested'));

                  return (
                    <TR key={e.id}>
                      <TD>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">
                            {e.purpose}
                          </span>
                          {hasAnyProof ? (
                            <button
                              type="button"
                              onClick={() => setPreviewExpense(e)}
                              className="inline-flex items-center gap-1 rounded-full bg-[color:var(--success-soft)] px-2 py-0.5 text-[11px] font-medium text-[color:var(--success-ink)] hover:opacity-85"
                            >
                              <Icon name="paperclip" size={11} />
                              <span>{tl('viewProof')}</span>
                            </button>
                          ) : e.status === 'draft' ||
                            e.status === 'pending_approval' ? (
                            <Badge tone="gold">{tl('evidenceMissingBadge')}</Badge>
                          ) : null}
                        </div>

                        {e.organisationalUnitId ? (
                          <div className="text-xs text-muted-foreground">
                            {unitById.get(e.organisationalUnitId)?.name ?? ''}
                          </div>
                        ) : null}

                        {showFeedbackNote ? (
                          <div className="mt-1.5 rounded-md border border-amber-300/70 bg-amber-50/80 px-2.5 py-1.5 text-xs text-amber-950">
                            <span className="font-semibold">
                              {feedback.approvalStatus === 'changes_requested'
                                ? tl('statusChangesRequested')
                                : tl('reviewerFeedbackTitle')}
                              {feedback.actorName ? ` (${feedback.actorName})` : ''}:{' '}
                            </span>
                            <span>{feedback.note}</span>
                          </div>
                        ) : null}
                      </TD>
                      <TD className="text-sm">{formatDate(e.expenseDate)}</TD>
                      <TD className="text-right tabular-nums">
                        {formatMoney(e.amountMinor, e.currency)}
                      </TD>
                      <TD className="hidden text-xs text-muted-foreground lg:table-cell">
                        {e.accountId
                          ? accountLabel(accountById.get(e.accountId))
                          : tf('noExpenseAccount')}
                        <br />
                        {e.paymentAccountId
                          ? tf('fromAccount', {
                              account: accountLabel(
                                accountById.get(e.paymentAccountId),
                              ),
                            })
                          : tf('noPaymentAccount')}
                      </TD>
                      <TD>
                        <StatusPill tone={TONE[e.status]}>
                          {e.status === 'draft' &&
                          feedback?.approvalStatus === 'changes_requested'
                            ? tl('statusChangesRequested')
                            : statusLabel(e.status)}
                        </StatusPill>
                      </TD>
                      <TD className="text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {canRequest &&
                          (e.status === 'draft' || e.status === 'rejected') ? (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setEditing(e)}
                              >
                                {e.status === 'rejected' ||
                                feedback?.approvalStatus === 'changes_requested'
                                  ? tl('reviseResubmit')
                                  : tl('editExpense')}
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => setSubmittingExpense(e)}
                              >
                                {tf('submit')}
                              </Button>
                            </>
                          ) : null}
                          {canPay && e.status === 'approved' && !e.journalId ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={!e.accountId || !e.paymentAccountId}
                              title={
                                !e.accountId || !e.paymentAccountId
                                  ? tf('setBothAccountsToPost')
                                  : tf('payExpenseTitle')
                              }
                              onClick={() => setPayingExpense(e)}
                            >
                              {tf('pay')}
                            </Button>
                          ) : null}
                        </div>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </Table>
          </TableWrap>
        </ListState>
      </Panel>

      <Panel
        title={tf('suppliers')}
        subtitle={
          suppliers.loading
            ? tf('loading')
            : tf('shownCount', { count: suppliers.items.length })
        }
        flush
      >
        <ListState
          loading={suppliers.loading}
          error={suppliers.error}
          forbidden={suppliers.forbidden}
          isEmpty={suppliers.items.length === 0}
          onRetry={() => void suppliers.reload()}
          empty={{
            icon: 'card',
            title: tf('noSuppliersYet'),
            description: tf('noSuppliersBody'),
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('supplierCode')}</TH>
                  <TH>{tf('supplierName')}</TH>
                  <TH>{tf('status')}</TH>
                </TR>
              </THead>
              <TBody>
                {suppliers.items.map((s) => (
                  <TR key={s.id}>
                    <TD className="text-sm font-medium">{s.code}</TD>
                    <TD className="text-sm">{s.name}</TD>
                    <TD>
                      <StatusPill tone={s.status === 'active' ? 'success' : 'neutral'}>
                        {s.status}
                      </StatusPill>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </ListState>
      </Panel>

      {creating ? (
        <ExpenseFormDialog
          accounts={accounts.items}
          funds={funds.items}
          units={units.items}
          suppliers={suppliers.items}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            void expenses.reload();
          }}
        />
      ) : null}

      {editing ? (
        <ExpenseFormDialog
          initialExpense={editing}
          accounts={accounts.items}
          funds={funds.items}
          units={units.items}
          suppliers={suppliers.items}
          onClose={() => setEditing(null)}
          onSaved={() => {
            push({ tone: 'success', message: tl('expenseUpdated') });
            setEditing(null);
            void expenses.reload();
          }}
        />
      ) : null}

      {submittingExpense ? (
        <SubmissionChecklistDialog
          open
          onClose={() => setSubmittingExpense(null)}
          title={submittingExpense.purpose}
          subtitle={formatDate(submittingExpense.expenseDate)}
          amountFormatted={formatMoney(
            submittingExpense.amountMinor,
            submittingExpense.currency,
          )}
          accountsMapped={Boolean(
            submittingExpense.accountId && submittingExpense.paymentAccountId,
          )}
          initialAttachmentMediaId={submittingExpense.attachmentMediaId}
          receiptRequired={
            receiptThresholdMinor !== null &&
            submittingExpense.amountMinor >= receiptThresholdMinor
          }
          onConfirm={async ({ submissionNote, attachmentMediaId }) => {
            try {
              const result = await apiFetch<{ autoApproved?: boolean }>(
                `/api/v1/expenses/${submittingExpense.id}/submit`,
                {
                  method: 'POST',
                  json: {
                    ...(submissionNote ? { submissionNote } : {}),
                    ...(attachmentMediaId ? { attachmentMediaId } : {}),
                  },
                },
              );
              notifyWorkflowChanged();
              push({
                tone: 'success',
                title: result.autoApproved
                  ? tf('expenseAutoApproved')
                  : tf('submittedForApproval'),
                message: result.autoApproved
                  ? tf('expenseAutoApprovedDetail')
                  : tf('submittedForApprovalDetail'),
              });
              void expenses.reload();
            } catch (err) {
              push({
                tone: 'danger',
                title: tf('couldNotSubmit'),
                message: errorMessage(err, tCommon('pleaseTryAgain')),
              });
              throw err;
            }
          }}
        />
      ) : null}

      {payingExpense ? (
        <PayExpenseDialog
          expense={payingExpense}
          onClose={() => setPayingExpense(null)}
          onPaid={() => {
            notifyWorkflowChanged();
            push({
              tone: 'success',
              title: tf('expensePaid'),
              message: tf('expensePaidDetail'),
            });
            setPayingExpense(null);
            void expenses.reload();
          }}
        />
      ) : null}

      {previewExpense ? (
        <Dialog
          open
          onClose={() => setPreviewExpense(null)}
          title={previewExpense.purpose}
          size="md"
          footer={
            <DialogFooter>
              <Button variant="secondary" onClick={() => setPreviewExpense(null)}>
                {tCommon('close')}
              </Button>
            </DialogFooter>
          }
        >
          <div className="flex flex-col gap-4">
            <LifecycleStepper
              variant="expense"
              status={previewExpense.status}
              feedback={
                previewExpense.latestApproval?.note
                  ? {
                      kind:
                        previewExpense.latestApproval.approvalStatus ===
                        'changes_requested'
                          ? 'changes_requested'
                          : 'rejected',
                      actorName: previewExpense.latestApproval.actorName,
                      actedAt: previewExpense.latestApproval.actedAt,
                      note: previewExpense.latestApproval.note,
                    }
                  : null
              }
            />
            {previewExpense.attachmentMediaId ? (
              <EvidencePreview
                mediaId={previewExpense.attachmentMediaId}
                title={tl('receiptProofTitle')}
              />
            ) : null}
            {previewExpense.paymentAttachmentMediaId ? (
              <EvidencePreview
                mediaId={previewExpense.paymentAttachmentMediaId}
                title={tl('paymentProofTitle')}
              />
            ) : null}
          </div>
        </Dialog>
      ) : null}

      {addingSupplier ? (
        <CreateSupplierDialog
          onClose={() => setAddingSupplier(false)}
          onCreated={() => {
            setAddingSupplier(false);
            void suppliers.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function PayExpenseDialog({
  expense,
  onClose,
  onPaid,
}: {
  expense: Expense;
  onClose: () => void;
  onPaid: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const tl = useTranslations('ApprovalLifecycle');
  const [paymentMethod, setPaymentMethod] = useState('bank_transfer');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAttachmentMediaId, setPaymentAttachmentMediaId] = useState<
    string | null
  >(null);

  return (
    <FormDialog
      title={tl('paySettleTitle')}
      description={tl('paySettleDesc')}
      submitLabel={tl('confirmPayPost')}
      onClose={onClose}
      onSubmit={async () => {
        await apiFetch(`/api/v1/expenses/${expense.id}/pay`, {
          method: 'POST',
          json: {
            ...(paymentMethod ? { paymentMethod } : {}),
            ...(paymentReference.trim()
              ? { paymentReference: paymentReference.trim() }
              : {}),
            ...(paymentAttachmentMediaId ? { paymentAttachmentMediaId } : {}),
          },
        });
        onPaid();
      }}
    >
      {() => (
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-semibold text-foreground">
                {expense.purpose}
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                {formatMoney(expense.amountMinor, expense.currency)}
              </span>
            </div>
          </div>

          <Field label={tf('method')}>
            <Select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {tf(`payment_${m}` as 'payment_cash')}
                </option>
              ))}
            </Select>
          </Field>

          <Field label={tf('reference')} hint={tf('referenceHint')}>
            <Input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              maxLength={120}
              placeholder={tf('referencePlaceholder')}
            />
          </Field>

          <EvidenceDropzone
            label={tl('paymentVoucherLabel')}
            value={paymentAttachmentMediaId}
            onChange={setPaymentAttachmentMediaId}
            compact
          />
        </div>
      )}
    </FormDialog>
  );
}

function CreateSupplierDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');

  return (
    <FormDialog
      title={tf('newSupplier')}
      submitLabel={tf('createSupplier')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!/^[A-Z0-9_-]+$/.test(code.trim())) e.code = tf('supplierCode');
        if (!name.trim()) e.name = tf('supplierName');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/suppliers', {
          method: 'POST',
          json: { code: code.trim().toUpperCase(), name: name.trim() },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <div className="flex flex-col gap-4">
          <Field label={tf('supplierCode')} required error={errors.code}>
            <Input
              data-autofocus
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ACME"
              maxLength={50}
            />
          </Field>
          <Field label={tf('supplierName')} required error={errors.name}>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme Supplies Ltd"
              maxLength={200}
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}

function ExpenseFormDialog({
  initialExpense,
  accounts,
  funds,
  units,
  suppliers,
  onClose,
  onSaved,
}: {
  initialExpense?: Expense;
  accounts: Account[];
  funds: Fund[];
  units: OrganisationalUnit[];
  suppliers: Array<{ id: string; code: string; name: string }>;
  onClose: () => void;
  onSaved: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const tl = useTranslations('ApprovalLifecycle');
  const isEdit = Boolean(initialExpense);

  const [amount, setAmount] = useState(() =>
    initialExpense ? String(initialExpense.amountMinor / 100) : '',
  );
  const [expenseDate, setExpenseDate] = useState(
    () => initialExpense?.expenseDate ?? todayLocalIso(),
  );
  const [purpose, setPurpose] = useState(() => initialExpense?.purpose ?? '');
  const [unitId, setUnitId] = useState(
    () => initialExpense?.organisationalUnitId ?? '',
  );
  const [categoryId, setCategoryId] = useState(
    () => initialExpense?.categoryId ?? '',
  );
  const [financialAccountId, setFinancialAccountId] = useState(
    () => initialExpense?.financialAccountId ?? '',
  );
  const [accountId, setAccountId] = useState(
    () => initialExpense?.accountId ?? '',
  );
  const [paymentAccountId, setPaymentAccountId] = useState(
    () => initialExpense?.paymentAccountId ?? '',
  );
  const [fundId, setFundId] = useState(() => initialExpense?.fundId ?? '');
  const [supplierId, setSupplierId] = useState(
    () => initialExpense?.supplierId ?? '',
  );
  const [reimbursementPersonId, setReimbursementPersonId] = useState(
    () => initialExpense?.reimbursementPersonId ?? '',
  );
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [isRecurring, setIsRecurring] = useState(
    () => initialExpense?.isRecurring ?? false,
  );
  const [attachmentMediaId, setAttachmentMediaId] = useState<string | null>(
    () => initialExpense?.attachmentMediaId ?? null,
  );

  const categories = useApiList<{
    id: string;
    code: string;
    name: string;
    defaultAccountId: string;
    defaultFundId: string | null;
  }>('/api/v1/finance-categories?kind=expense&status=active&limit=100');
  const financialAccounts = useApiList<{
    id: string;
    code: string;
    name: string;
    ledgerAccountId: string;
  }>('/api/v1/financial-accounts?status=active&limit=100');

  const expenseAccounts = accounts.filter((a) => a.accountType === 'expense');
  const paymentAccounts = accounts.filter((a) => a.accountType === 'asset');

  const feedback = initialExpense?.latestApproval;

  return (
    <FormDialog
      title={isEdit ? tl('editExpenseTitle') : tf('newExpenseTitle')}
      description={isEdit ? tl('editExpenseDesc') : tf('newExpenseDesc')}
      submitLabel={isEdit ? tl('saveChanges') : tf('saveDraft')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (toMinorUnits(amount) === null) e.amountMinor = tf('amountGreaterThanZero');
        if (!expenseDate) e.expenseDate = tf('chooseDate');
        if (!purpose.trim()) e.purpose = tf('describePurpose');
        return e;
      }}
      onSubmit={async () => {
        if (isEdit && initialExpense) {
          await apiFetch(`/api/v1/expenses/${initialExpense.id}`, {
            method: 'PATCH',
            json: {
              amountMinor: toMinorUnits(amount),
              expenseDate,
              purpose: purpose.trim(),
              organisationalUnitId: unitId || null,
              categoryId: categoryId || null,
              financialAccountId: financialAccountId || null,
              accountId: accountId || null,
              paymentAccountId: paymentAccountId || null,
              fundId: fundId || null,
              supplierId: supplierId || null,
              reimbursementPersonId: reimbursementPersonId.trim() || null,
              attachmentMediaId,
              isRecurring,
            },
          });
          onSaved();
          return;
        }

        const created = await apiFetch<{ id: string }>('/api/v1/expenses', {
          method: 'POST',
          json: {
            amountMinor: toMinorUnits(amount),
            expenseDate,
            purpose: purpose.trim(),
            ...(unitId ? { organisationalUnitId: unitId } : {}),
            ...(categoryId ? { categoryId } : {}),
            ...(financialAccountId ? { financialAccountId } : {}),
            ...(accountId ? { accountId } : {}),
            ...(paymentAccountId ? { paymentAccountId } : {}),
            ...(fundId ? { fundId } : {}),
            ...(supplierId ? { supplierId } : {}),
            ...(reimbursementPersonId.trim()
              ? { reimbursementPersonId: reimbursementPersonId.trim() }
              : {}),
            ...(attachmentMediaId ? { attachmentMediaId } : {}),
            ...(isRecurring ? { isRecurring: true } : {}),
          },
        });
        if (supplierId && invoiceNumber.trim()) {
          await apiFetch('/api/v1/supplier-invoices', {
            method: 'POST',
            json: {
              supplierId,
              invoiceNumber: invoiceNumber.trim(),
              invoiceDate: expenseDate,
              amountMinor: toMinorUnits(amount),
              expenseId: created.id,
              ...(attachmentMediaId ? { attachmentMediaId } : {}),
            },
          });
        }
        onSaved();
      }}
    >
      {(errors) => (
        <>
          {isEdit && initialExpense ? (
            <LifecycleStepper
              variant="expense"
              status={initialExpense.status}
              feedback={
                feedback?.note
                  ? {
                      kind:
                        feedback.approvalStatus === 'changes_requested'
                          ? 'changes_requested'
                          : 'rejected',
                      actorName: feedback.actorName,
                      actedAt: feedback.actedAt,
                      note: feedback.note,
                    }
                  : null
              }
            />
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tf('amountTzs')} required error={errors.amountMinor}>
              <Input
                data-autofocus
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="150000"
              />
            </Field>
            <Field label={tf('date')} required error={errors.expenseDate}>
              <Input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </Field>
          </div>
          <Field label={tf('purpose')} required error={errors.purpose}>
            <Textarea
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              rows={2}
              maxLength={1000}
              placeholder={tf('purposePlaceholder')}
            />
          </Field>
          <Field label={tf('ministryUnit')} error={errors.organisationalUnitId}>
            <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
              <option value="">{tf('churchWide')}</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </Select>
          </Field>
          {categories.items.length > 0 ? (
            <Field label={tf('category')} hint={tf('chooseCategoryOptional')}>
              <Select
                value={categoryId}
                onChange={(e) => {
                  const next = e.target.value;
                  setCategoryId(next);
                  const cat = categories.items.find((c) => c.id === next);
                  if (cat) {
                    setAccountId(cat.defaultAccountId);
                    if (cat.defaultFundId) setFundId(cat.defaultFundId);
                  }
                }}
              >
                <option value="">{tf('notSet')}</option>
                {categories.items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          {financialAccounts.items.length > 0 ? (
            <Field label={tf('paidFrom')} hint={tf('chooseFinancialAccountOptional')}>
              <Select
                value={financialAccountId}
                onChange={(e) => {
                  const next = e.target.value;
                  setFinancialAccountId(next);
                  const fa = financialAccounts.items.find((f) => f.id === next);
                  if (fa) setPaymentAccountId(fa.ledgerAccountId);
                }}
              >
                <option value="">{tf('notSet')}</option>
                {financialAccounts.items.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.code})
                  </option>
                ))}
              </Select>
            </Field>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={tf('expenseAccount')}
              hint={tf('expenseAccountHint')}
              error={errors.accountId}
            >
              <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">{tf('chooseLater')}</option>
                {expenseAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {accountLabel(a)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={tf('paidFrom')} hint={tf('paidFromHint')} error={errors.paymentAccountId}>
              <Select
                value={paymentAccountId}
                onChange={(e) => setPaymentAccountId(e.target.value)}
              >
                <option value="">{tf('chooseLater')}</option>
                {paymentAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {accountLabel(a)}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          <Field label={tf('fund')} error={errors.fundId}>
            <Select value={fundId} onChange={(e) => setFundId(e.target.value)}>
              <option value="">{tf('noSpecificFund')}</option>
              {funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('supplier')}>
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">{tf('noSupplier')}</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} · {s.name}
                </option>
              ))}
            </Select>
          </Field>
          {!isEdit && supplierId ? (
            <Field label={tf('invoiceNumber')} hint={tf('linkSupplierInvoice')}>
              <Input
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="INV-1042"
                maxLength={100}
              />
            </Field>
          ) : null}
          <Field
            label={tf('reimbursementPersonId')}
            hint={tf('reimbursementPersonHint')}
          >
            <Input
              value={reimbursementPersonId}
              onChange={(e) => setReimbursementPersonId(e.target.value)}
              placeholder="Person UUID"
            />
          </Field>

          <EvidenceDropzone
            label={tf('attachment')}
            hint={tf('attachmentHint')}
            value={attachmentMediaId}
            onChange={setAttachmentMediaId}
          />

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={(e) => setIsRecurring(e.target.checked)}
            />
            {tf('isRecurringExpense')}
          </label>
        </>
      )}
    </FormDialog>
  );
}
