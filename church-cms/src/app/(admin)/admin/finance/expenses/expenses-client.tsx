'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useRole } from '@/app/_ekklesia/session';
import {
  Button,
  buttonClassName,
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
import { FormDialog, ListState, useRowAction } from '../../../_components/kit';
import { errorMessage, todayLocalIso, toMinorUnits } from '../../../_lib/errors';
import { formatDate, formatMoney } from '../../../_lib/format';
import { useApiList } from '../../../_lib/use-api-list';
import { accountLabel, type Account } from '../_lib/finance-types';
import type { Expense } from './expense-types';

const FILTERS = ['all', 'draft', 'pending_approval', 'approved', 'posted', 'rejected'] as const;
type Filter = (typeof FILTERS)[number];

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
  const { can } = useRole();
  const canRequest = can('disbursements:request');
  const canPay = can('disbursements:pay');
  const [filter, setFilter] = useState<Filter>('all');
  const expenses = useApiList<Expense>(
    `/api/v1/expenses?limit=100${filter === 'all' ? '' : `&status=${filter}`}`,
  );
  const accounts = useApiList<Account>('/api/v1/accounts');
  const funds = useApiList<Fund>('/api/v1/funds');
  const units = useApiList<OrganisationalUnit>('/api/v1/organisational-units?limit=100');
  const [creating, setCreating] = useState(false);
  const [addingSupplier, setAddingSupplier] = useState(false);
  const { push } = useToast();
  const tCommon = useTranslations('Common');
  const { busyKey, run } = useRowAction();
  const [submitBusyId, setSubmitBusyId] = useState<string | null>(null);
  const suppliers = useApiList<{
    id: string;
    code: string;
    name: string;
    status: string;
  }>('/api/v1/suppliers?limit=100');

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

  const act = async (e: Expense, action: 'submit' | 'pay'): Promise<void> => {
    if (action === 'pay') {
      const ok = await run(
        `${e.id}:pay`,
        () => apiFetch(`/api/v1/expenses/${e.id}/pay`, { method: 'POST', json: {} }),
        {
          success: tf('expensePaid'),
          detail: tf('expensePaidDetail'),
          failure: tf('couldNotPayExpense'),
        },
      );
      if (ok) void expenses.reload();
      return;
    }

    if (busyKey !== null || submitBusyId !== null) return;
    setSubmitBusyId(e.id);
    try {
      const result = await apiFetch<{ autoApproved?: boolean }>(
        `/api/v1/expenses/${e.id}/submit`,
        { method: 'POST' },
      );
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
    } finally {
      setSubmitBusyId(null);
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
                {expenses.items.map((e) => (
                  <TR key={e.id}>
                    <TD>
                      <div className="font-medium text-foreground">{e.purpose}</div>
                      {e.organisationalUnitId ? (
                        <div className="text-xs text-muted-foreground">
                          {unitById.get(e.organisationalUnitId)?.name ?? ''}
                        </div>
                      ) : null}
                      {e.attachmentMediaId ? (
                        <a
                          href={`/api/v1/media/${e.attachmentMediaId}/content`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-xs text-brand-gold underline-offset-2 hover:underline"
                        >
                          {tf('viewAttachment')}
                        </a>
                      ) : null}
                    </TD>
                    <TD className="text-sm">{formatDate(e.expenseDate)}</TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(e.amountMinor, e.currency)}
                    </TD>
                    <TD className="hidden text-xs text-muted-foreground lg:table-cell">
                      {e.accountId ? accountLabel(accountById.get(e.accountId)) : tf('noExpenseAccount')}
                      <br />
                      {e.paymentAccountId
                        ? tf('fromAccount', {
                            account: accountLabel(accountById.get(e.paymentAccountId)),
                          })
                        : tf('noPaymentAccount')}
                    </TD>
                    <TD>
                      <StatusPill tone={TONE[e.status]}>{statusLabel(e.status)}</StatusPill>
                    </TD>
                    <TD className="text-right">
                      {canRequest && e.status === 'draft' ? (
                        <Button
                          size="sm"
                          loading={submitBusyId === e.id}
                          disabled={busyKey !== null || submitBusyId !== null}
                          onClick={() => void act(e, 'submit')}
                        >
                          {tf('submit')}
                        </Button>
                      ) : canPay && e.status === 'approved' && !e.journalId ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          loading={busyKey === `${e.id}:pay`}
                          disabled={
                            busyKey !== null ||
                            submitBusyId !== null ||
                            !e.accountId ||
                            !e.paymentAccountId
                          }
                          title={
                            !e.accountId || !e.paymentAccountId
                              ? tf('setBothAccountsToPost')
                              : tf('payExpenseTitle')
                          }
                          onClick={() => void act(e, 'pay')}
                        >
                          {tf('pay')}
                        </Button>
                      ) : null}
                    </TD>
                  </TR>
                ))}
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
        <CreateExpenseDialog
          accounts={accounts.items}
          funds={funds.items}
          units={units.items}
          suppliers={suppliers.items}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void expenses.reload();
          }}
        />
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

function CreateExpenseDialog({
  accounts,
  funds,
  units,
  suppliers,
  onClose,
  onCreated,
}: {
  accounts: Account[];
  funds: Fund[];
  units: OrganisationalUnit[];
  suppliers: Array<{ id: string; code: string; name: string }>;
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(todayLocalIso);
  const [purpose, setPurpose] = useState('');
  const [unitId, setUnitId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [financialAccountId, setFinancialAccountId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [fundId, setFundId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [reimbursementPersonId, setReimbursementPersonId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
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

  return (
    <FormDialog
      title={tf('newExpenseTitle')}
      description={tf('newExpenseDesc')}
      submitLabel={tf('saveDraft')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (toMinorUnits(amount) === null) e.amountMinor = tf('amountGreaterThanZero');
        if (!expenseDate) e.expenseDate = tf('chooseDate');
        if (!purpose.trim()) e.purpose = tf('describePurpose');
        return e;
      }}
      onSubmit={async () => {
        let attachmentMediaId: string | undefined;
        if (attachmentFile) {
          const form = new FormData();
          form.append('file', attachmentFile);
          form.append('kind', 'finance_attachment');
          const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
            method: 'POST',
            body: form,
          });
          attachmentMediaId = uploaded.id;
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
        onCreated();
      }}
    >
      {(errors) => (
        <>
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
          {supplierId ? (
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
          <Field label={tf('attachment')} hint={tf('attachmentHint')} error={errors.attachment}>
            <Input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf,.pdf"
              onChange={(e) => setAttachmentFile(e.target.files?.[0] ?? null)}
            />
            {attachmentFile ? (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <span>{tf('attachmentChosen', { name: attachmentFile.name })}</span>
                <button
                  type="button"
                  className="underline-offset-2 hover:underline"
                  onClick={() => setAttachmentFile(null)}
                >
                  {tf('clearAttachment')}
                </button>
              </div>
            ) : null}
          </Field>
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
