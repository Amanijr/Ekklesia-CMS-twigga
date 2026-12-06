'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  EmptyState,
  Field,
  Panel,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { FormDialog } from '@/app/(admin)/_components/kit';
import type { MemberGift } from '../_shared/api-types';
import { formatMoney, formatRelativeToToday } from '../_shared/formatters';

function giftTone(status: string): 'success' | 'pending' | 'neutral' {
  if (status === 'posted' || status === 'confirmed') return 'success';
  return 'pending';
}

export function OfficialGiftsPanel({
  title,
  subtitle,
  emptyTitle,
  emptyBody,
  gifts,
  fundNames,
  showTitheBadge,
}: {
  title: string;
  subtitle: string;
  emptyTitle: string;
  emptyBody: string;
  gifts: MemberGift[];
  fundNames: ReadonlyMap<string, string>;
  showTitheBadge?: boolean;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const [reportFor, setReportFor] = useState<MemberGift | null>(null);

  const giftStatusLabel = (status: string): string => {
    if (status === 'posted') return t('giftPosted');
    if (status === 'confirmed') return t('giftConfirmed');
    return t('giftPending');
  };

  return (
    <Panel title={title} subtitle={subtitle}>
      {gifts.length === 0 ? (
        <EmptyState
          icon="coin"
          tone="gold"
          title={emptyTitle}
          description={emptyBody}
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {gifts.map((gift) => (
            <li
              key={gift.id}
              className="flex items-start justify-between gap-3 py-4 first:pt-0 last:pb-0"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold tabular-nums text-foreground">
                  {formatMoney(gift.amountMinor, gift.currency)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatRelativeToToday(gift.serviceDate)}
                  {gift.categoryName ? ` · ${gift.categoryName}` : null}
                  {gift.fundId
                    ? ` · ${fundNames.get(gift.fundId) ?? ''}`
                    : null}
                  {gift.reference ? ` · ${gift.reference}` : null}
                </p>
                {showTitheBadge && gift.isTithe ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t('titheBadge')}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <StatusPill tone={giftTone(gift.status)} hideDot>
                  {giftStatusLabel(gift.status)}
                </StatusPill>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setReportFor(gift)}
                >
                  {t('reportIssue')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{t('confidentialNote')}</p>
      {reportFor ? (
        <ReportGiftDialog gift={reportFor} onClose={() => setReportFor(null)} />
      ) : null}
    </Panel>
  );
}

function ReportGiftDialog({
  gift,
  onClose,
}: {
  gift: MemberGift;
  onClose: () => void;
}): React.ReactElement {
  const t = useTranslations('MemberGiving');
  const { push } = useToast();
  const categories = useMemo(
    () =>
      [
        'incorrect_amount',
        'incorrect_date',
        'incorrect_payment_method',
        'missing_receipt',
        'missing_tithe',
        'other',
      ] as const,
    [],
  );
  const [category, setCategory] = useState<(typeof categories)[number]>(
    gift.isTithe ? 'incorrect_amount' : 'incorrect_amount',
  );
  const [message, setMessage] = useState('');

  const categoryLabel = (c: string): string => {
    switch (c) {
      case 'incorrect_amount':
        return t('queryIncorrectAmount');
      case 'incorrect_date':
        return t('queryIncorrectDate');
      case 'incorrect_payment_method':
        return t('queryIncorrectMethod');
      case 'missing_receipt':
        return t('queryMissingReceipt');
      case 'missing_tithe':
        return t('queryMissingTithe');
      default:
        return t('queryOther');
    }
  };

  return (
    <FormDialog
      title={t('reportIssueTitle')}
      submitLabel={t('submitQuery')}
      size="sm"
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!message.trim()) e.message = t('explainIssue');
        return e;
      }}
      onSubmit={async () => {
        await apiFetch('/api/v1/member/giving/queries', {
          method: 'POST',
          json: {
            category,
            message: message.trim(),
            subjectType: 'offering',
            subjectId: gift.id,
          },
        });
        push({
          tone: 'success',
          title: t('querySubmitted'),
          message: t('querySubmittedDetail'),
        });
        onClose();
      }}
    >
      {(errors) => (
        <>
          <p className="text-xs text-muted-foreground">{t('reportIssueHelp')}</p>
          <Field label={t('queryCategory')}>
            <Select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as (typeof categories)[number])
              }
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {categoryLabel(c)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('queryMessage')} required error={errors.message}>
            <Textarea
              data-autofocus
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              placeholder={t('queryMessagePlaceholder')}
            />
          </Field>
        </>
      )}
    </FormDialog>
  );
}
