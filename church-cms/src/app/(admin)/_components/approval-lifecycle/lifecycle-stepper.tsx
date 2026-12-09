'use client';

import { useTranslations } from 'next-intl';
import { Icon } from '@/app/_ekklesia/icons';
import { cn } from '@/app/_ekklesia/ui';
import { formatDate } from '../../_lib/format';

export interface LifecycleFeedback {
  kind: 'changes_requested' | 'rejected' | 'cancelled' | 'verified';
  actorName?: string | null;
  actedAt?: string | null;
  note?: string | null;
}

export interface LifecycleStepperProps {
  variant: 'expense' | 'offering' | 'approval';
  status: string;
  feedback?: LifecycleFeedback | null;
  className?: string;
}

interface StepItem {
  key: string;
  label: string;
  state: 'done' | 'current' | 'upcoming' | 'issue';
}

export function LifecycleStepper({
  variant,
  status,
  feedback,
  className,
}: LifecycleStepperProps): React.ReactElement {
  const tl = useTranslations('ApprovalLifecycle');

  const steps: StepItem[] = (() => {
    if (variant === 'expense') {
      const labels = [
        { key: 'draft', label: tl('stepDraft') },
        { key: 'pending_approval', label: tl('stepPending') },
        { key: 'approved', label: tl('stepApproved') },
        { key: 'posted', label: tl('stepPaidPosted') },
      ];
      const activeIdx =
        status === 'posted'
          ? 3
          : status === 'approved'
            ? 2
            : status === 'pending_approval'
              ? 1
              : 0;
      return labels.map((s, idx) => ({
        ...s,
        state:
          status === 'rejected' && idx === 1
            ? 'issue'
            : idx < activeIdx || status === 'posted'
              ? 'done'
              : idx === activeIdx
                ? 'current'
                : 'upcoming',
      }));
    }

    if (variant === 'offering') {
      const labels = [
        { key: 'recorded', label: tl('stepRecorded') },
        { key: 'verified', label: tl('stepVerified') },
        { key: 'posted', label: tl('stepPosted') },
      ];
      const activeIdx =
        status === 'posted' ? 2 : status === 'verified' ? 1 : 0;
      return labels.map((s, idx) => ({
        ...s,
        state:
          status === 'rejected' && idx === 1
            ? 'issue'
            : idx < activeIdx || status === 'posted'
              ? 'done'
              : idx === activeIdx
                ? 'current'
                : 'upcoming',
      }));
    }

    const labels = [
      { key: 'submitted', label: tl('stepSubmitted') },
      { key: 'pending', label: tl('stepUnderReview') },
      { key: 'approved', label: tl('stepCompleted') },
    ];
    if (status === 'approved') {
      return labels.map((s) => ({ ...s, state: 'done' as const }));
    }
    if (
      status === 'changes_requested' ||
      status === 'rejected' ||
      status === 'cancelled'
    ) {
      return [
        { ...labels[0], state: 'done' },
        {
          key: status,
          label:
            status === 'changes_requested'
              ? tl('statusChangesRequested')
              : status === 'cancelled'
                ? tl('statusCancelled')
                : tl('statusRejected'),
          state: 'issue',
        },
        { ...labels[2], state: 'upcoming' },
      ];
    }
    return [
      { ...labels[0], state: 'done' },
      { ...labels[1], state: 'current' },
      { ...labels[2], state: 'upcoming' },
    ];
  })();

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3 md:flex md:items-center md:gap-2">
        {steps.map((step, index) => (
          <li
            key={step.key}
            className="flex items-center gap-2 md:flex-1"
          >
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold',
                step.state === 'done' &&
                  'bg-[color:var(--success-soft)] text-[color:var(--success-ink)]',
                step.state === 'current' &&
                  'bg-brand-gold text-brand-charcoal ring-2 ring-brand-gold/30',
                step.state === 'issue' &&
                  'bg-[color:var(--danger-soft)] text-[color:var(--danger-ink)]',
                step.state === 'upcoming' &&
                  'border border-border bg-surface-muted text-muted-foreground',
              )}
            >
              {step.state === 'done' ? (
                <Icon name="check" size={13} />
              ) : step.state === 'issue' ? (
                <Icon name="alert-circle" size={13} />
              ) : (
                index + 1
              )}
            </span>
            <span
              className={cn(
                'truncate text-xs',
                step.state === 'current' || step.state === 'done'
                  ? 'font-semibold text-foreground'
                  : step.state === 'issue'
                    ? 'font-semibold text-[color:var(--danger-ink)]'
                    : 'text-muted-foreground',
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 ? (
              <span
                aria-hidden
                className="hidden h-px flex-1 bg-border md:block"
              />
            ) : null}
          </li>
        ))}
      </ol>

      {feedback && (feedback.note || feedback.actorName) ? (
        <div
          className={cn(
            'rounded-lg border px-3.5 py-2.5 text-xs',
            feedback.kind === 'verified'
              ? 'border-[color:var(--success-soft)] bg-[color:var(--success-soft)]/50 text-[color:var(--success-ink)]'
              : feedback.kind === 'changes_requested'
                ? 'border-amber-300/70 bg-amber-50/80 text-amber-950'
                : 'border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)]/50 text-[color:var(--danger-ink)]',
          )}
        >
          <p className="font-semibold">
            {feedback.kind === 'verified'
              ? tl('stepVerified')
              : variant === 'offering'
                ? tl('stewardReasonTitle')
                : tl('reviewerFeedbackTitle')}
          </p>
          {feedback.actorName && feedback.actedAt ? (
            <p className="mt-0.5 opacity-80">
              {tl('reviewerFeedbackBy', {
                action:
                  feedback.kind === 'changes_requested'
                    ? tl('statusChangesRequested')
                    : feedback.kind === 'verified'
                      ? tl('stepVerified')
                      : tl('statusRejected'),
                actor: feedback.actorName,
                date: formatDate(feedback.actedAt),
              })}
            </p>
          ) : null}
          {feedback.note ? (
            <p className="mt-1 whitespace-pre-wrap">{feedback.note}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
