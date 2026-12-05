'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch, useRole } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  Input,
  PageHeader,
  Panel,
  Select,
  StatusPill,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Textarea,
} from '@/app/_ekklesia/ui';
import { FormDialog, ListState } from '../../../_components/kit';
import { todayLocalIso, toMinorUnits } from '../../../_lib/errors';
import { formatDate, formatMoney } from '../../../_lib/format';
import { useApiList } from '../../../_lib/use-api-list';
import { ReconcilePanel } from './reconcile-panel';

interface FinancialAccount {
  id: string;
  code: string;
  name: string;
  kind: string;
  currency: string;
  status: string;
  balanceMinor?: number;
}

interface AccountTransfer {
  id: string;
  fromFinancialAccountId: string;
  toFinancialAccountId: string;
  amountMinor: number;
  currency: string;
  transferDate: string;
  memo: string | null;
  reference: string | null;
  journalId: string | null;
  status: string;
  createdAt: string;
}

function faLabel(a: Pick<FinancialAccount, 'code' | 'name' | 'kind'> | undefined): string {
  if (!a) return '—';
  return `${a.code} · ${a.name}`;
}

export function CashbookClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tf = useTranslations('AdminFinance');
  const { can } = useRole();
  const canWrite = can('transfers:write');
  const canReconcile = can('reconciliations:write');
  const accounts = useApiList<FinancialAccount>(
    '/api/v1/financial-accounts?status=active&limit=100',
  );
  const transfers = useApiList<AccountTransfer>('/api/v1/account-transfers?limit=100');
  const [creating, setCreating] = useState(false);

  const accountById = useMemo(
    () => new Map(accounts.items.map((a) => [a.id, a])),
    [accounts.items],
  );

  const kindLabel = (kind: string): string => {
    switch (kind) {
      case 'bank':
        return tf('kindBank');
      case 'cash':
        return tf('kindCash');
      case 'mobile_money':
        return tf('kindMobileMoney');
      default:
        return kind;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('cashbook')}
        lede={t('cashbookLede')}
        actions={
          canWrite ? (
            <Button iconLeft="plus" onClick={() => setCreating(true)}>
              {tf('newTransfer')}
            </Button>
          ) : null
        }
      />

      <Panel
        title={tf('accountBalances')}
        subtitle={
          accounts.loading
            ? tf('loading')
            : tf('accountsShown', { count: accounts.items.length })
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
            title: tf('noFinancialAccountsYet'),
            description: tf('noFinancialAccountsBody'),
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('account')}</TH>
                  <TH>{tf('kind')}</TH>
                  <TH className="text-right">{tf('balance')}</TH>
                </TR>
              </THead>
              <TBody>
                {accounts.items.map((a) => (
                  <TR key={a.id}>
                    <TD>
                      <div className="font-medium">{faLabel(a)}</div>
                      <div className="text-xs text-muted-foreground">{a.currency}</div>
                    </TD>
                    <TD className="text-sm text-muted-foreground">{kindLabel(a.kind)}</TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(a.balanceMinor ?? 0, a.currency)}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableWrap>
        </ListState>
      </Panel>

      <ReconcilePanel accounts={accounts.items} canWrite={canReconcile} />

      <Panel
        title={tf('transfers')}
        subtitle={
          transfers.loading
            ? tf('loading')
            : tf('transfersShown', { count: transfers.items.length })
        }
        flush
      >
        <ListState
          loading={transfers.loading}
          error={transfers.error}
          forbidden={transfers.forbidden}
          isEmpty={transfers.items.length === 0}
          onRetry={() => void transfers.reload()}
          empty={{
            icon: 'book',
            title: tf('noTransfersYet'),
            description: tf('noTransfersBody'),
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tf('date')}</TH>
                  <TH>{tf('from')}</TH>
                  <TH>{tf('to')}</TH>
                  <TH className="text-right">{tf('amount')}</TH>
                  <TH>{tf('status')}</TH>
                </TR>
              </THead>
              <TBody>
                {transfers.items.map((xfer) => (
                  <TR key={xfer.id}>
                    <TD className="text-sm">
                      {formatDate(xfer.transferDate)}
                      {xfer.reference ? (
                        <div className="text-xs text-muted-foreground">{xfer.reference}</div>
                      ) : null}
                    </TD>
                    <TD className="text-sm">
                      {faLabel(accountById.get(xfer.fromFinancialAccountId))}
                    </TD>
                    <TD className="text-sm">
                      {faLabel(accountById.get(xfer.toFinancialAccountId))}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {formatMoney(xfer.amountMinor, xfer.currency)}
                    </TD>
                    <TD>
                      <StatusPill tone={xfer.status === 'posted' ? 'success' : 'neutral'}>
                        {xfer.status === 'posted' ? tf('statusPosted') : xfer.status}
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
        <CreateTransferDialog
          accounts={accounts.items}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            void transfers.reload();
            void accounts.reload();
          }}
        />
      ) : null}
    </div>
  );
}

function CreateTransferDialog({
  accounts,
  onClose,
  onCreated,
}: {
  accounts: FinancialAccount[];
  onClose: () => void;
  onCreated: () => void;
}): React.ReactElement {
  const tf = useTranslations('AdminFinance');
  const [fromId, setFromId] = useState(accounts[0]?.id ?? '');
  const [toId, setToId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [transferDate, setTransferDate] = useState(todayLocalIso);
  const [reference, setReference] = useState('');
  const [memo, setMemo] = useState('');

  return (
    <FormDialog
      title={tf('newTransferTitle')}
      description={tf('newTransferDesc')}
      onClose={onClose}
      submitLabel={tf('recordTransfer')}
      validate={() => {
        const next: Record<string, string> = {};
        if (!fromId) next.fromFinancialAccountId = tf('chooseFromAccount');
        if (!toId) next.toFinancialAccountId = tf('chooseToAccount');
        if (fromId && toId && fromId === toId) {
          next.toFinancialAccountId = tf('accountsMustDiffer');
        }
        if (toMinorUnits(amount) === null) next.amountMinor = tf('amountGreaterThanZero');
        if (!transferDate) next.transferDate = tf('chooseDate');
        return next;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/account-transfers', {
          method: 'POST',
          json: {
            fromFinancialAccountId: fromId,
            toFinancialAccountId: toId,
            amountMinor: toMinorUnits(amount),
            transferDate,
            ...(reference.trim() ? { reference: reference.trim() } : {}),
            ...(memo.trim() ? { memo: memo.trim() } : {}),
          },
        });
        onCreated();
      }}
    >
      {(errors) => (
        <div className="flex flex-col gap-4">
          <Field label={tf('from')} error={errors.fromFinancialAccountId}>
            <Select
              value={fromId}
              onChange={(e) => setFromId(e.target.value)}
              aria-label={tf('from')}
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {faLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('to')} error={errors.toFinancialAccountId}>
            <Select value={toId} onChange={(e) => setToId(e.target.value)} aria-label={tf('to')}>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {faLabel(a)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={tf('amountTzs')} error={errors.amountMinor}>
            <Input
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label={tf('date')} error={errors.transferDate}>
            <Input
              type="date"
              value={transferDate}
              onChange={(e) => setTransferDate(e.target.value)}
            />
          </Field>
          <Field label={tf('reference')} hint={tf('transferReferenceHint')}>
            <Input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder={tf('transferReferencePlaceholder')}
            />
          </Field>
          <Field label={tf('memo')}>
            <Textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              rows={2}
              placeholder={tf('transferMemoPlaceholder')}
            />
          </Field>
        </div>
      )}
    </FormDialog>
  );
}
