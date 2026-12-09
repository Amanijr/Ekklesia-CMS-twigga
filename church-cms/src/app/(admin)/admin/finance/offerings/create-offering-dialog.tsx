'use client';

import { useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, ApiError, useRole } from '@/app/_ekklesia/session';
import {
  Button,
  Dialog,
  DialogFooter,
  Field,
  Input,
  Select,
  Textarea,
} from '@/app/_ekklesia/ui';
import type { Fund, Offering, Person } from '../../../_lib/api-types';
import {
  EvidenceDropzone,
  LifecycleStepper,
  notifyWorkflowChanged,
} from '../../../_components/approval-lifecycle';
import { asList } from '../../../_lib/list';
import { extractValidationErrors } from '../../people/form-errors';

const PAYMENT_METHODS = [
  'cash',
  'bank_transfer',
  'mobile_money',
  'cheque',
  'other',
] as const;

interface AccountOption {
  id: string;
  code: string;
  name: string;
  accountType: string;
  status?: string;
}

interface CategoryOption {
  id: string;
  kind: string;
  code: string;
  name: string;
  status: string;
  defaultAccountId: string;
  defaultFundId: string | null;
}

interface FinancialAccountOption {
  id: string;
  code: string;
  name: string;
  kind: string;
  status: string;
  ledgerAccountId: string;
}

interface CreateOfferingDialogProps {
  open: boolean;
  initialOffering?: Offering | null;
  funds: readonly Fund[];
  onClose: () => void;
  onCreated: (offering: Offering, wasResubmitted?: boolean) => void;
}

export function CreateOfferingDialog({
  open,
  initialOffering = null,
  funds,
  onClose,
  onCreated,
}: CreateOfferingDialogProps): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const { can } = useRole();
  const canAttribute = can('people:read');
  const formId = useId();
  const isEdit = Boolean(initialOffering);

  const [serviceDate, setServiceDate] = useState('');
  const [amount, setAmount] = useState('');
  const [fundId, setFundId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [financialAccountId, setFinancialAccountId] = useState('');
  const [incomeAccountId, setIncomeAccountId] = useState('');
  const [depositAccountId, setDepositAccountId] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [reference, setReference] = useState('');
  const [personQuery, setPersonQuery] = useState('');
  const [personResults, setPersonResults] = useState<Person[]>([]);
  const [personId, setPersonId] = useState('');
  const [searchingPeople, setSearchingPeople] = useState(false);
  const [note, setNote] = useState('');
  const [attachmentMediaId, setAttachmentMediaId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [financialAccounts, setFinancialAccounts] = useState<FinancialAccountOption[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    void (async () => {
      try {
        const [acctPayload, catPayload, faPayload] = await Promise.all([
          apiFetch<AccountOption[] | { data: AccountOption[] }>('/api/v1/accounts'),
          apiFetch<CategoryOption[] | { data: CategoryOption[] }>(
            '/api/v1/finance-categories?kind=income&status=active&limit=100',
          ),
          apiFetch<FinancialAccountOption[] | { data: FinancialAccountOption[] }>(
            '/api/v1/financial-accounts?status=active&limit=100',
          ),
        ]);
        setAccounts(asList(acctPayload));
        setCategories(asList(catPayload));
        setFinancialAccounts(asList(faPayload));
      } catch {
        setAccounts([]);
        setCategories([]);
        setFinancialAccounts([]);
      }
    })();
  }, [open]);

  // Hydrate form state when opening for create or edit.
  const [syncedKey, setSyncedKey] = useState<string | null>(null);
  const currentKey = open ? (initialOffering?.id ?? '__new__') : null;
  if (currentKey !== syncedKey) {
    setSyncedKey(currentKey);
    if (open) {
      if (initialOffering) {
        setServiceDate(initialOffering.serviceDate);
        setAmount(String(initialOffering.amountMinor / 100));
        setFundId(initialOffering.fundId ?? '');
        setCategoryId(initialOffering.categoryId ?? '');
        setFinancialAccountId(initialOffering.financialAccountId ?? '');
        setIncomeAccountId(initialOffering.incomeAccountId ?? '');
        setDepositAccountId(initialOffering.depositAccountId ?? '');
        setPaymentMethod(initialOffering.paymentMethod ?? '');
        setReference(initialOffering.reference ?? '');
        setPersonId(initialOffering.personId ?? '');
        setPersonQuery('');
        setNote(initialOffering.note ?? '');
        setAttachmentMediaId(initialOffering.attachmentMediaId ?? null);
      } else {
        setServiceDate(new Date().toISOString().slice(0, 10));
        setAmount('');
        setFundId('');
        setCategoryId('');
        setFinancialAccountId('');
        setIncomeAccountId('');
        setDepositAccountId('');
        setPaymentMethod('');
        setReference('');
        setPersonId('');
        setPersonQuery('');
        setNote('');
        setAttachmentMediaId(null);
      }
      setFieldErrors({});
      setFormError(null);
    }
  }

  const incomeAccounts = useMemo(
    () => accounts.filter((a) => a.accountType === 'income'),
    [accounts],
  );
  const depositAccounts = useMemo(
    () => accounts.filter((a) => a.accountType === 'asset'),
    [accounts],
  );

  useEffect(() => {
    if (!open || !canAttribute) return;
    const q = personQuery.trim();
    if (q.length < 2) return;
    const handle = window.setTimeout(() => {
      void (async () => {
        setSearchingPeople(true);
        try {
          const payload = await apiFetch<Person[] | { data: Person[] }>(
            `/api/v1/people?q=${encodeURIComponent(q)}&limit=10`,
          );
          setPersonResults(asList(payload));
        } catch {
          setPersonResults([]);
        } finally {
          setSearchingPeople(false);
        }
      })();
    }, 250);
    return () => window.clearTimeout(handle);
  }, [personQuery, open, canAttribute]);

  const handleClose = (): void => {
    if (submitting) return;
    onClose();
  };

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (submitting) return;
    const amountNumber = Number(amount);
    if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
      setFieldErrors({ amountMinor: tf('amountGreaterThanZero') });
      return;
    }
    setSubmitting(true);
    setFieldErrors({});
    setFormError(null);

    try {
      if (isEdit && initialOffering) {
        const wasRejected = initialOffering.status === 'rejected';
        const updated = await apiFetch<Offering>(
          `/api/v1/offerings/${initialOffering.id}`,
          {
            method: 'PATCH',
            json: {
              serviceDate,
              amountMinor: Math.round(amountNumber * 100),
              fundId: fundId || null,
              categoryId: categoryId || null,
              financialAccountId: financialAccountId || null,
              incomeAccountId: incomeAccountId || null,
              depositAccountId: depositAccountId || null,
              paymentMethod: paymentMethod || null,
              reference: reference.trim() || null,
              note: note.trim() || null,
              attachmentMediaId,
            },
          },
        );
        notifyWorkflowChanged();
        setSubmitting(false);
        onCreated(updated, wasRejected);
        return;
      }

      const payload: Record<string, unknown> = {
        serviceDate,
        amountMinor: Math.round(amountNumber * 100),
      };
      if (fundId) payload.fundId = fundId;
      if (categoryId) payload.categoryId = categoryId;
      if (financialAccountId) payload.financialAccountId = financialAccountId;
      if (incomeAccountId) payload.incomeAccountId = incomeAccountId;
      if (depositAccountId) payload.depositAccountId = depositAccountId;
      if (paymentMethod) payload.paymentMethod = paymentMethod;
      if (reference.trim()) payload.reference = reference.trim();
      if (personId) payload.personId = personId;
      if (note.trim()) payload.note = note.trim();
      if (attachmentMediaId) payload.attachmentMediaId = attachmentMediaId;

      const created = await apiFetch<Offering>('/api/v1/offerings', {
        method: 'POST',
        json: payload,
      });
      notifyWorkflowChanged();
      setSubmitting(false);
      onCreated(created, false);
    } catch (err) {
      if (err instanceof ApiError) {
        const parsed = extractValidationErrors(err);
        if (parsed.fieldErrors) setFieldErrors(parsed.fieldErrors);
        setFormError(parsed.formError ?? err.message);
      } else {
        setFormError(
          err instanceof Error ? err.message : tf('couldNotRecordOffering'),
        );
      }
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title={isEdit ? tl('editOfferingTitle') : tf('recordOfferingTitle')}
      description={isEdit ? tl('editOfferingDesc') : tf('recordOfferingDescVerify')}
      size="md"
      footer={
        <DialogFooter>
          <Button
            variant="secondary"
            onClick={handleClose}
            disabled={submitting}
          >
            {tc('cancel')}
          </Button>
          <Button type="submit" form={formId} loading={submitting}>
            {submitting
              ? tf('saving')
              : isEdit
                ? initialOffering?.status === 'rejected'
                  ? tl('editResubmitOffering')
                  : tl('saveChanges')
                : tf('saveOffering')}
          </Button>
        </DialogFooter>
      }
    >
      <form
        id={formId}
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        className="flex flex-col gap-4"
      >
        {isEdit && initialOffering ? (
          <LifecycleStepper
            variant="offering"
            status={initialOffering.status}
            feedback={
              initialOffering.rejectionReason
                ? {
                    kind: 'rejected',
                    actorName: initialOffering.rejectedByName,
                    actedAt: initialOffering.rejectedAt,
                    note: initialOffering.rejectionReason,
                  }
                : null
            }
          />
        ) : null}

        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-3 py-2 text-sm text-[color:var(--danger-ink)]"
          >
            {formError}
          </div>
        ) : null}

        <Field label={tf('serviceDate')} required error={fieldErrors.serviceDate}>
          <Input
            type="date"
            value={serviceDate}
            onChange={(e) => setServiceDate(e.target.value)}
            required
          />
        </Field>

        <Field
          label={tf('amount')}
          required
          hint={tf('amountHint')}
          error={fieldErrors.amountMinor}
        >
          <Input
            data-autofocus
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </Field>

        {categories.length > 0 ? (
          <Field label={tf('category')} hint={tf('chooseCategoryOptional')} error={fieldErrors.categoryId}>
            <Select
              value={categoryId}
              onChange={(e) => {
                const next = e.target.value;
                setCategoryId(next);
                const cat = categories.find((c) => c.id === next);
                if (cat) {
                  setIncomeAccountId(cat.defaultAccountId);
                  if (cat.defaultFundId) setFundId(cat.defaultFundId);
                }
              }}
            >
              <option value="">{tf('notSet')}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        {financialAccounts.length > 0 ? (
          <Field
            label={tf('financialAccount')}
            hint={tf('chooseFinancialAccountOptional')}
            error={fieldErrors.financialAccountId}
          >
            <Select
              value={financialAccountId}
              onChange={(e) => {
                const next = e.target.value;
                setFinancialAccountId(next);
                const fa = financialAccounts.find((f) => f.id === next);
                if (fa) setDepositAccountId(fa.ledgerAccountId);
              }}
            >
              <option value="">{tf('notSet')}</option>
              {financialAccounts.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.code})
                </option>
              ))}
            </Select>
          </Field>
        ) : null}

        <Field label={tf('method')} hint={tc('optional')} error={fieldErrors.paymentMethod}>
          <Select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
          >
            <option value="">{tf('notSet')}</option>
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {tf(`payment_${m}` as 'payment_cash')}
              </option>
            ))}
          </Select>
        </Field>

        <Field label={tf('reference')} hint={tf('referenceHint')} error={fieldErrors.reference}>
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            maxLength={120}
            placeholder={tf('referencePlaceholder')}
          />
        </Field>

        {!isEdit && canAttribute ? (
          <div className="flex flex-col gap-1">
          <Field
            label={tf('attributeToPerson')}
            hint={tf('attributeToPersonHint')}
            error={fieldErrors.personId}
          >
            <Input
              value={personQuery}
              onChange={(e) => {
                const next = e.target.value;
                setPersonQuery(next);
                if (next.trim().length < 2) {
                  setPersonResults([]);
                  setPersonId('');
                }
              }}
              placeholder={tf('searchPerson')}
            />
          </Field>
            {searchingPeople ? (
              <p className="mt-1 text-xs text-muted-foreground">{tf('searching')}</p>
            ) : null}
            {personResults.length > 0 ? (
              <ul className="mt-2 max-h-36 overflow-auto rounded-md border border-border">
                {personResults.map((p) => {
                  const active = p.id === personId;
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        className={`w-full px-3 py-2 text-left text-sm ${
                          active
                            ? 'bg-brand-gold-tint text-foreground'
                            : 'hover:bg-surface-muted'
                        }`}
                        onClick={() => {
                          setPersonId(p.id);
                          setPersonQuery(p.displayName ?? p.fullName ?? p.id);
                          setPersonResults([]);
                        }}
                      >
                        {p.displayName ?? p.fullName ?? p.id}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        ) : null}

        <Field label={tf('fund')} hint={tc('optional')} error={fieldErrors.fundId}>
          <Select value={fundId} onChange={(e) => setFundId(e.target.value)}>
            <option value="">{tf('unassigned')}</option>
            {funds.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.code})
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label={tf('incomeAccount')}
          hint={tf('incomeAccountHint')}
          error={fieldErrors.incomeAccountId}
        >
          <Select
            value={incomeAccountId}
            onChange={(e) => setIncomeAccountId(e.target.value)}
          >
            <option value="">{tf('notSet')}</option>
            {incomeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {a.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field
          label={tf('depositAccount')}
          hint={tf('depositAccountHint')}
          error={fieldErrors.depositAccountId}
        >
          <Select
            value={depositAccountId}
            onChange={(e) => setDepositAccountId(e.target.value)}
          >
            <option value="">{tf('notSet')}</option>
            {depositAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.code} — {a.name}
              </option>
            ))}
          </Select>
        </Field>

        <EvidenceDropzone
          value={attachmentMediaId}
          onChange={setAttachmentMediaId}
          compact
        />

        <Field label={tf('note')} error={fieldErrors.note}>
          <Textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder={tf('optionalNotePlaceholder')}
          />
        </Field>
      </form>
    </Dialog>
  );
}
