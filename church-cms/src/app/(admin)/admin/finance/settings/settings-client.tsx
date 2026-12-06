'use client';

import { useEffect, useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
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
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog, ListState, useRowAction } from '../../../_components/kit';
import type { Fund } from '../../../_lib/api-types';
import { errorMessage } from '../../../_lib/errors';
import { formatDate } from '../../../_lib/format';
import { useApiList } from '../../../_lib/use-api-list';
import {
  ACCOUNT_TYPES,
  accountLabel,
  type Account,
  type FinancialYear,
} from '../_lib/finance-types';

type TabId =
  | 'categories'
  | 'funds'
  | 'financialAccounts'
  | 'coa'
  | 'years'
  | 'approvals';

interface ApprovalCaps {
  expenseAutoApproveMaxMinor: number | null;
  budgetAutoApproveMaxMinor: number | null;
}

function minorToMajorInput(minor: number | null): string {
  if (minor == null) return '';
  const major = minor / 100;
  return Number.isInteger(major) ? String(major) : major.toFixed(2);
}

/** Empty → null (always dual-control); otherwise major units → minor. */
function parseCapMajor(value: string): number | null | 'invalid' {
  const trimmed = value.replace(/,/g, '').trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0) return 'invalid';
  return Math.round(n * 100);
}

interface FinanceCategory {
  id: string;
  kind: 'income' | 'expense';
  code: string;
  name: string;
  defaultAccountId: string;
  defaultFundId: string | null;
  status: string;
}

interface FinancialAccount {
  id: string;
  code: string;
  name: string;
  kind: string;
  ledgerAccountId: string;
  currency: string;
  status: string;
}

export function FinanceSettingsClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tf = useTranslations('AdminFinance');
  const { push } = useToast();
  const [tab, setTab] = useState<TabId>('categories');
  const categories = useApiList<FinanceCategory>('/api/v1/finance-categories?limit=200');
  const funds = useApiList<Fund>('/api/v1/funds');
  const fas = useApiList<FinancialAccount>('/api/v1/financial-accounts?limit=200');
  const accounts = useApiList<Account>('/api/v1/accounts');
  const years = useApiList<FinancialYear>('/api/v1/financial-years');
  const { busyKey, run } = useRowAction();
  const [dialog, setDialog] = useState<
    | null
    | 'category'
    | 'fund'
    | 'fa'
    | 'account'
    | 'year'
  >(null);
  const [seeding, setSeeding] = useState(false);

  const accountById = useMemo(
    () => new Map(accounts.items.map((a) => [a.id, a])),
    [accounts.items],
  );
  const fundById = useMemo(
    () => new Map(funds.items.map((f) => [f.id, f])),
    [funds.items],
  );

  const reloadAll = (): void => {
    void categories.reload();
    void funds.reload();
    void fas.reload();
    void accounts.reload();
    void years.reload();
  };

  const seedMakeup = async (): Promise<void> => {
    setSeeding(true);
    try {
      const result = await apiFetch<{ created: string[] }>('/api/v1/finance/seed-makeup', {
        method: 'POST',
      });
      push({
        tone: 'success',
        title: tf('seedMakeupDone'),
        message:
          result.created.length === 0
            ? tf('seedMakeupNothingNew')
            : tf('seedMakeupCreated', { count: result.created.length }),
      });
      reloadAll();
    } catch (err) {
      push({
        tone: 'danger',
        title: tf('seedMakeupFailed'),
        message: err instanceof Error ? err.message : tf('somethingWrong'),
      });
    } finally {
      setSeeding(false);
    }
  };

  const deactivate = async (
    kind: 'category' | 'fund' | 'fa' | 'account',
    id: string,
  ): Promise<void> => {
    const path =
      kind === 'category'
        ? `/api/v1/finance-categories/${id}`
        : kind === 'fund'
          ? `/api/v1/funds/${id}`
          : kind === 'fa'
            ? `/api/v1/financial-accounts/${id}`
            : `/api/v1/accounts/${id}`;
    const ok = await run(id, () => apiFetch(path, { method: 'PATCH', json: { status: 'inactive' } }), {
      success: tf('deactivated'),
      failure: tf('couldNotDeactivate'),
    });
    if (ok) reloadAll();
  };

  const activate = async (
    kind: 'category' | 'fund' | 'fa' | 'account',
    id: string,
  ): Promise<void> => {
    const path =
      kind === 'category'
        ? `/api/v1/finance-categories/${id}`
        : kind === 'fund'
          ? `/api/v1/funds/${id}`
          : kind === 'fa'
            ? `/api/v1/financial-accounts/${id}`
            : `/api/v1/accounts/${id}`;
    const ok = await run(id, () => apiFetch(path, { method: 'PATCH', json: { status: 'active' } }), {
      success: tf('activated'),
      failure: tf('couldNotActivate'),
    });
    if (ok) reloadAll();
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('financeSettings')}
        lede={t('financeSettingsLede')}
        actions={
          <Button
            variant="secondary"
            loading={seeding}
            onClick={() => void seedMakeup()}
          >
            {tf('seedStarterMakeup')}
          </Button>
        }
      />

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabId)}>
        <TabList aria-label={tf('settingsTabsAria')}>
          <Tab value="categories">{tf('categories')}</Tab>
          <Tab value="funds">{tf('funds')}</Tab>
          <Tab value="financialAccounts">{tf('financialAccounts')}</Tab>
          <Tab value="coa">{tf('chartOfAccounts')}</Tab>
          <Tab value="years">{tf('financialYears')}</Tab>
          <Tab value="approvals">{tf('approvalsTab')}</Tab>
        </TabList>
      </Tabs>

      {tab === 'categories' ? (
        <Panel
          title={tf('categories')}
          subtitle={tf('categoriesSubtitle')}
          actions={
            <Button size="sm" iconLeft="plus" onClick={() => setDialog('category')}>
              {tf('newCategory')}
            </Button>
          }
          flush
        >
          <ListState
            loading={categories.loading}
            error={categories.error}
            forbidden={categories.forbidden}
            isEmpty={categories.items.length === 0}
            onRetry={() => void categories.reload()}
            empty={{
              icon: 'tag',
              title: tf('noCategoriesYet'),
              description: tf('noCategoriesBody'),
            }}
          >
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('kind')}</TH>
                    <TH>{tf('code')}</TH>
                    <TH>{tf('name')}</TH>
                    <TH>{tf('defaultAccount')}</TH>
                    <TH>{tf('fund')}</TH>
                    <TH>{tf('status')}</TH>
                    <TH className="text-right">{tf('actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {categories.items.map((c) => (
                    <TR key={c.id}>
                      <TD className="text-sm capitalize">{c.kind}</TD>
                      <TD className="font-mono text-xs">{c.code}</TD>
                      <TD className="font-medium">{c.name}</TD>
                      <TD className="text-xs text-muted-foreground">
                        {accountLabel(accountById.get(c.defaultAccountId))}
                      </TD>
                      <TD className="text-sm text-muted-foreground">
                        {c.defaultFundId
                          ? fundById.get(c.defaultFundId)?.name ?? '—'
                          : '—'}
                      </TD>
                      <TD>
                        <StatusPill tone={c.status === 'active' ? 'success' : 'neutral'}>
                          {c.status === 'active' ? tf('statusActive') : tf('statusInactive')}
                        </StatusPill>
                      </TD>
                      <TD className="text-right">
                        {c.status === 'active' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyKey === c.id}
                            disabled={busyKey !== null}
                            onClick={() => void deactivate('category', c.id)}
                          >
                            {tf('deactivate')}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyKey === c.id}
                            disabled={busyKey !== null}
                            onClick={() => void activate('category', c.id)}
                          >
                            {tf('activate')}
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </ListState>
        </Panel>
      ) : null}

      {tab === 'funds' ? (
        <Panel
          title={tf('funds')}
          subtitle={tf('fundsSettingsSubtitle')}
          actions={
            <Button size="sm" iconLeft="plus" onClick={() => setDialog('fund')}>
              {tf('newFund')}
            </Button>
          }
          flush
        >
          <ListState
            loading={funds.loading}
            error={funds.error}
            forbidden={funds.forbidden}
            isEmpty={funds.items.length === 0}
            onRetry={() => void funds.reload()}
            empty={{
              icon: 'briefcase',
              title: tf('noFundsYet'),
              description: tf('noFundsBody'),
            }}
          >
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('code')}</TH>
                    <TH>{tf('name')}</TH>
                    <TH>{tf('type')}</TH>
                    <TH>{tf('status')}</TH>
                    <TH className="text-right">{tf('actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {funds.items.map((f) => (
                    <TR key={f.id}>
                      <TD className="font-mono text-xs">{f.code}</TD>
                      <TD className="font-medium">{f.name}</TD>
                      <TD className="text-sm capitalize">{f.fundType}</TD>
                      <TD>
                        <StatusPill tone={f.status === 'active' ? 'success' : 'neutral'}>
                          {f.status === 'active' ? tf('statusActive') : tf('statusInactive')}
                        </StatusPill>
                      </TD>
                      <TD className="text-right">
                        {f.status === 'active' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyKey === f.id}
                            disabled={busyKey !== null}
                            onClick={() => void deactivate('fund', f.id)}
                          >
                            {tf('deactivate')}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyKey === f.id}
                            disabled={busyKey !== null}
                            onClick={() => void activate('fund', f.id)}
                          >
                            {tf('activate')}
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </ListState>
        </Panel>
      ) : null}

      {tab === 'financialAccounts' ? (
        <Panel
          title={tf('financialAccounts')}
          subtitle={tf('financialAccountsSettingsSubtitle')}
          actions={
            <Button size="sm" iconLeft="plus" onClick={() => setDialog('fa')}>
              {tf('newFinancialAccount')}
            </Button>
          }
          flush
        >
          <ListState
            loading={fas.loading}
            error={fas.error}
            forbidden={fas.forbidden}
            isEmpty={fas.items.length === 0}
            onRetry={() => void fas.reload()}
            empty={{
              icon: 'wallet',
              title: tf('noFinancialAccountsYet'),
              description: tf('noFinancialAccountsBody'),
            }}
          >
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('code')}</TH>
                    <TH>{tf('name')}</TH>
                    <TH>{tf('type')}</TH>
                    <TH>{tf('ledgerAccount')}</TH>
                    <TH>{tf('status')}</TH>
                    <TH className="text-right">{tf('actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {fas.items.map((f) => (
                    <TR key={f.id}>
                      <TD className="font-mono text-xs">{f.code}</TD>
                      <TD className="font-medium">{f.name}</TD>
                      <TD className="text-sm capitalize">
                        {f.kind.replace(/_/g, ' ')}
                      </TD>
                      <TD className="text-xs text-muted-foreground">
                        {accountLabel(accountById.get(f.ledgerAccountId))}
                      </TD>
                      <TD>
                        <StatusPill tone={f.status === 'active' ? 'success' : 'neutral'}>
                          {f.status === 'active' ? tf('statusActive') : tf('statusInactive')}
                        </StatusPill>
                      </TD>
                      <TD className="text-right">
                        {f.status === 'active' ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyKey === f.id}
                            disabled={busyKey !== null}
                            onClick={() => void deactivate('fa', f.id)}
                          >
                            {tf('deactivate')}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busyKey === f.id}
                            disabled={busyKey !== null}
                            onClick={() => void activate('fa', f.id)}
                          >
                            {tf('activate')}
                          </Button>
                        )}
                      </TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableWrap>
          </ListState>
        </Panel>
      ) : null}

      {tab === 'coa' ? (
        <Panel
          title={tf('chartOfAccounts')}
          subtitle={tf('accountsCount', { count: accounts.items.length })}
          actions={
            <Button size="sm" iconLeft="plus" onClick={() => setDialog('account')}>
              {tf('newAccount')}
            </Button>
          }
          flush
        >
          <ListState
            loading={accounts.loading}
            error={accounts.error}
            forbidden={accounts.forbidden}
            isEmpty={accounts.items.length === 0}
            onRetry={() => void accounts.reload()}
            empty={{
              icon: 'wallet',
              title: tf('noAccountsYet'),
              description: tf('noAccountsBody'),
            }}
          >
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('code')}</TH>
                    <TH>{tf('name')}</TH>
                    <TH>{tf('type')}</TH>
                    <TH>{tf('status')}</TH>
                    <TH className="text-right">{tf('actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {accounts.items
                    .slice()
                    .sort((a, b) => a.code.localeCompare(b.code))
                    .map((a) => (
                      <TR key={a.id}>
                        <TD className="font-mono text-xs">{a.code}</TD>
                        <TD className="font-medium">{a.name}</TD>
                        <TD className="text-sm capitalize">{a.accountType}</TD>
                        <TD>
                          <StatusPill tone={a.status === 'active' ? 'success' : 'neutral'}>
                            {a.status === 'active' ? tf('statusActive') : tf('statusInactive')}
                          </StatusPill>
                        </TD>
                        <TD className="text-right">
                          {a.status === 'active' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busyKey === a.id}
                              disabled={busyKey !== null}
                              onClick={() => void deactivate('account', a.id)}
                            >
                              {tf('deactivate')}
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="ghost"
                              loading={busyKey === a.id}
                              disabled={busyKey !== null}
                              onClick={() => void activate('account', a.id)}
                            >
                              {tf('activate')}
                            </Button>
                          )}
                        </TD>
                      </TR>
                    ))}
                </TBody>
              </Table>
            </TableWrap>
          </ListState>
        </Panel>
      ) : null}

      {tab === 'years' ? (
        <Panel
          title={tf('financialYears')}
          subtitle={tf('financialYearsSubtitle')}
          actions={
            <Button size="sm" iconLeft="plus" onClick={() => setDialog('year')}>
              {tf('newYear')}
            </Button>
          }
          flush
        >
          <ListState
            loading={years.loading}
            error={years.error}
            forbidden={years.forbidden}
            isEmpty={years.items.length === 0}
            onRetry={() => void years.reload()}
            empty={{
              icon: 'calendar',
              title: tf('noFinancialYearsYet'),
              description: tf('noFinancialYearsBody'),
            }}
          >
            <TableWrap>
              <Table>
                <THead>
                  <TR noHover>
                    <TH>{tf('year')}</TH>
                    <TH>{tf('starts')}</TH>
                    <TH>{tf('ends')}</TH>
                    <TH>{tf('status')}</TH>
                    <TH className="text-right">{tf('actions')}</TH>
                  </TR>
                </THead>
                <TBody>
                  {years.items.map((y) => (
                    <TR key={y.id}>
                      <TD className="font-medium">{y.label}</TD>
                      <TD className="text-sm">{formatDate(y.startsOn)}</TD>
                      <TD className="text-sm">{formatDate(y.endsOn)}</TD>
                      <TD>
                        <StatusPill tone={y.status === 'open' ? 'success' : 'neutral'}>
                          {y.status === 'open' ? tf('statusOpen') : tf('statusClosed')}
                        </StatusPill>
                      </TD>
                      <TD className="text-right">
                        {y.status === 'open' ? (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyKey === y.id}
                            disabled={busyKey !== null}
                            onClick={() =>
                              void run(
                                y.id,
                                () =>
                                  apiFetch(`/api/v1/financial-years/${y.id}/close`, {
                                    method: 'POST',
                                  }),
                                {
                                  success: tf('yearClosed', { label: y.label }),
                                  failure: tf('couldNotCloseYear'),
                                },
                              ).then((ok) => {
                                if (ok) void years.reload();
                              })
                            }
                          >
                            {tf('closeYear')}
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
      ) : null}

      {tab === 'approvals' ? <ApprovalsCapsPanel /> : null}

      {dialog === 'category' ? (
        <CreateCategoryDialog
          accounts={accounts.items}
          funds={funds.items}
          onClose={() => setDialog(null)}
          onCreated={() => {
            setDialog(null);
            void categories.reload();
          }}
        />
      ) : null}
      {dialog === 'fund' ? (
        <CreateFundDialog
          onClose={() => setDialog(null)}
          onCreated={() => {
            setDialog(null);
            void funds.reload();
          }}
        />
      ) : null}
      {dialog === 'fa' ? (
        <CreateFinancialAccountDialog
          accounts={accounts.items}
          onClose={() => setDialog(null)}
          onCreated={() => {
            setDialog(null);
            void fas.reload();
          }}
        />
      ) : null}
      {dialog === 'account' ? (
        <CreateAccountDialog
          onClose={() => setDialog(null)}
          onCreated={() => {
            setDialog(null);
            void accounts.reload();
          }}
        />
      ) : null}
      {dialog === 'year' ? (
        <CreateYearDialog
          onClose={() => setDialog(null)}
          onCreated={() => {
            setDialog(null);
            void years.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function ApprovalsCapsPanel(): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const tCommon = useTranslations('Common');
  const { push } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expenseCap, setExpenseCap] = useState('');
  const [budgetCap, setBudgetCap] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const load = async (): Promise<void> => {
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const caps = await apiFetch<ApprovalCaps>('/api/v1/finance/approval-caps');
      setExpenseCap(minorToMajorInput(caps.expenseAutoApproveMaxMinor));
      setBudgetCap(minorToMajorInput(caps.budgetAutoApproveMaxMinor));
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setForbidden(true);
      } else {
        setError(errorMessage(err, tf('couldNotLoadApprovalCaps')));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- load once on mount
  }, []);

  const save = async (): Promise<void> => {
    const nextErrors: Record<string, string> = {};
    const expenseParsed = parseCapMajor(expenseCap);
    const budgetParsed = parseCapMajor(budgetCap);
    if (expenseParsed === 'invalid') nextErrors.expense = tf('enterValidAmountOrEmpty');
    if (budgetParsed === 'invalid') nextErrors.budget = tf('enterValidAmountOrEmpty');
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      await apiFetch('/api/v1/finance/approval-caps', {
        method: 'PATCH',
        json: {
          expenseAutoApproveMaxMinor: expenseParsed,
          budgetAutoApproveMaxMinor: budgetParsed,
        },
      });
      push({
        tone: 'success',
        title: tf('approvalCapsSaved'),
        message: tf('approvalCapsSavedDetail'),
      });
    } catch (err) {
      push({
        tone: 'danger',
        title: tf('couldNotSaveApprovalCaps'),
        message: errorMessage(err, tCommon('pleaseTryAgain')),
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel title={tf('approvalsTab')} subtitle={tf('approvalsTabSubtitle')}>
      <ListState
        loading={loading}
        error={error}
        forbidden={forbidden}
        isEmpty={loading}
        onRetry={() => void load()}
        empty={{ icon: 'shield', title: tf('approvalsTab') }}
      >
        <div className="flex max-w-lg flex-col gap-4 p-4">
          <p className="text-sm text-muted-foreground">{tf('approvalsTabHelp')}</p>
          <Field
            label={tf('expenseAutoApproveMax')}
            hint={tf('expenseAutoApproveMaxHint')}
            error={fieldErrors.expense}
          >
            <Input
              inputMode="decimal"
              value={expenseCap}
              onChange={(e) => setExpenseCap(e.target.value)}
              placeholder={tf('alwaysDualControlPlaceholder')}
            />
          </Field>
          <Field
            label={tf('budgetAutoApproveMax')}
            hint={tf('budgetAutoApproveMaxHint')}
            error={fieldErrors.budget}
          >
            <Input
              inputMode="decimal"
              value={budgetCap}
              onChange={(e) => setBudgetCap(e.target.value)}
              placeholder={tf('alwaysDualControlPlaceholder')}
            />
          </Field>
          <div>
            <Button loading={saving} onClick={() => void save()}>
              {tf('saveApprovalCaps')}
            </Button>
          </div>
        </div>
      </ListState>
    </Panel>
  );
}

function CreateCategoryDialog({
  accounts,
  funds,
  onClose,
  onCreated,
}: {
  accounts: Account[];
  funds: Fund[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [kind, setKind] = useState<'income' | 'expense'>('income');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [defaultAccountId, setDefaultAccountId] = useState('');
  const [defaultFundId, setDefaultFundId] = useState('');
  const filtered = accounts.filter(
    (a) => a.status === 'active' && a.accountType === kind,
  );

  return (
    <FormDialog
      title={tf('newCategoryTitle')}
      submitLabel={tf('createCategory')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!code.trim()) e.code = tf('enterCode');
        if (!name.trim()) e.name = tf('enterName');
        if (!defaultAccountId) e.defaultAccountId = tf('chooseAccount');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/finance-categories', {
          method: 'POST',
          json: {
            kind,
            code: code.trim().toUpperCase(),
            name: name.trim(),
            defaultAccountId,
            ...(defaultFundId ? { defaultFundId } : {}),
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label={tf('kind')} required>
            <Select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as 'income' | 'expense');
                setDefaultAccountId('');
              }}
            >
              <option value="income">{tf('kindIncome')}</option>
              <option value="expense">{tf('kindExpense')}</option>
            </Select>
          </Field>
          <Field label={tf('code')} required error={errors.code}>
            <Input
              data-autofocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="TITHE"
            />
          </Field>
          <Field label={tf('name')} required error={errors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tf('defaultAccount')} required error={errors.defaultAccountId}>
            <Select
              value={defaultAccountId}
              onChange={(e) => setDefaultAccountId(e.target.value)}
            >
              <option value="">{tf('chooseAccount')}</option>
              {filtered.map((a) => (
                <option key={a.id} value={a.id}>
                  {accountLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('fund')}>
            <Select value={defaultFundId} onChange={(e) => setDefaultFundId(e.target.value)}>
              <option value="">{tf('noSpecificFund')}</option>
              {funds
                .filter((f) => f.status === 'active')
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
            </Select>
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function CreateFundDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [fundType, setFundType] = useState('unrestricted');

  return (
    <FormDialog
      title={tf('newFundTitle')}
      submitLabel={tf('createFund')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!code.trim()) e.code = tf('enterCode');
        if (!name.trim()) e.name = tf('enterName');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/funds', {
          method: 'POST',
          json: {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            fundType,
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label={tf('code')} required error={errors.code}>
            <Input
              data-autofocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="GENERAL"
            />
          </Field>
          <Field label={tf('name')} required error={errors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tf('type')}>
            <Select value={fundType} onChange={(e) => setFundType(e.target.value)}>
              <option value="unrestricted">{tf('fundUnrestricted')}</option>
              <option value="restricted">{tf('fundRestricted')}</option>
              <option value="designated">{tf('fundDesignated')}</option>
            </Select>
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function CreateFinancialAccountDialog({
  accounts,
  onClose,
  onCreated,
}: {
  accounts: Account[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState('bank');
  const [ledgerAccountId, setLedgerAccountId] = useState('');
  const assets = accounts.filter((a) => a.status === 'active' && a.accountType === 'asset');

  return (
    <FormDialog
      title={tf('newFinancialAccountTitle')}
      description={tf('newFinancialAccountDesc')}
      submitLabel={tf('createFinancialAccount')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!code.trim()) e.code = tf('enterCode');
        if (!name.trim()) e.name = tf('enterName');
        if (!ledgerAccountId) e.ledgerAccountId = tf('chooseAssetAccount');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/financial-accounts', {
          method: 'POST',
          json: {
            code: code.trim().toUpperCase(),
            name: name.trim(),
            kind,
            ledgerAccountId,
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label={tf('code')} required error={errors.code}>
            <Input
              data-autofocus
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="BANK"
            />
          </Field>
          <Field label={tf('name')} required error={errors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tf('type')}>
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="bank">{tf('kindBank')}</option>
              <option value="cash">{tf('kindCash')}</option>
              <option value="mobile_money">{tf('kindMobileMoney')}</option>
            </Select>
          </Field>
          <Field label={tf('ledgerAccount')} required error={errors.ledgerAccountId}>
            <Select
              value={ledgerAccountId}
              onChange={(e) => setLedgerAccountId(e.target.value)}
            >
              <option value="">{tf('chooseAssetAccount')}</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {accountLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function CreateAccountDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [accountType, setAccountType] = useState('asset');

  return (
    <FormDialog
      title={tf('newAccountTitle')}
      submitLabel={tf('createAccount')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!code.trim()) e.code = tf('enterCode');
        if (!name.trim()) e.name = tf('enterName');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/accounts', {
          method: 'POST',
          json: {
            code: code.trim(),
            name: name.trim(),
            accountType,
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label={tf('code')} required error={errors.code}>
            <Input data-autofocus value={code} onChange={(e) => setCode(e.target.value)} />
          </Field>
          <Field label={tf('name')} required error={errors.name}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={tf('type')}>
            <Select value={accountType} onChange={(e) => setAccountType(e.target.value)}>
              {ACCOUNT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </Select>
          </Field>
        </>
      )}
    </FormDialog>
  );
}

function CreateYearDialog({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const year = new Date().getFullYear();
  const [label, setLabel] = useState(String(year));
  const [startsOn, setStartsOn] = useState(`${year}-01-01`);
  const [endsOn, setEndsOn] = useState(`${year}-12-31`);

  return (
    <FormDialog
      title={tf('newYearTitle')}
      submitLabel={tf('createYear')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!label.trim()) e.label = tf('enterName');
        if (!startsOn) e.startsOn = tf('chooseDate');
        if (!endsOn) e.endsOn = tf('chooseDate');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/financial-years', {
          method: 'POST',
          json: { label: label.trim(), startsOn, endsOn },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <>
          <Field label={tf('year')} required error={errors.label}>
            <Input data-autofocus value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          <Field label={tf('starts')} required error={errors.startsOn}>
            <Input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </Field>
          <Field label={tf('ends')} required error={errors.endsOn}>
            <Input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
