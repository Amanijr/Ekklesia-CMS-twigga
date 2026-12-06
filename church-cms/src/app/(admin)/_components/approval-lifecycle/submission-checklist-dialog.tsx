'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Icon } from '@/app/_ekklesia/icons';
import {
  Button,
  cn,
  Dialog,
  DialogFooter,
  Field,
  Textarea,
} from '@/app/_ekklesia/ui';
import { EvidenceDropzone } from './evidence-dropzone';

export interface SubmissionChecklistDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  amountFormatted?: string | null;
  accountsMapped: boolean;
  initialAttachmentMediaId: string | null;
  receiptRequired?: boolean;
  onConfirm: (payload: {
    submissionNote?: string;
    attachmentMediaId?: string;
  }) => Promise<void>;
}

export function SubmissionChecklistDialog({
  open,
  onClose,
  title,
  subtitle,
  amountFormatted,
  accountsMapped,
  initialAttachmentMediaId,
  receiptRequired = false,
  onConfirm,
}: SubmissionChecklistDialogProps): React.ReactElement {
  const tl = useTranslations('ApprovalLifecycle');
  const tc = useTranslations('Common');
  const [attachmentMediaId, setAttachmentMediaId] = useState<string | null>(
    initialAttachmentMediaId,
  );
  const [submissionNote, setSubmissionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const missingBlocked = receiptRequired && !attachmentMediaId;

  const handleSubmit = async (): Promise<void> => {
    if (submitting || missingBlocked) return;
    setSubmitting(true);
    try {
      await onConfirm({
        submissionNote: submissionNote.trim() || undefined,
        attachmentMediaId: attachmentMediaId ?? undefined,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!submitting) onClose();
      }}
      title={tl('submitChecklistTitle')}
      description={tl('submitChecklistDesc')}
      size="md"
      footer={
        <DialogFooter>
          <Button
            variant="secondary"
            disabled={submitting}
            onClick={onClose}
          >
            {tc('cancel')}
          </Button>
          <Button
            loading={submitting}
            disabled={missingBlocked}
            onClick={() => void handleSubmit()}
          >
            {tl('confirmSubmit')}
          </Button>
        </DialogFooter>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="rounded-lg border border-border bg-surface-muted/50 px-4 py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-semibold text-foreground">{title}</p>
            {amountFormatted ? (
              <p className="font-semibold tabular-nums text-foreground">
                {amountFormatted}
              </p>
            ) : null}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>

        <ul className="space-y-2 rounded-lg border border-border bg-surface px-3.5 py-3 text-xs">
          <li className="flex items-center gap-2 text-foreground">
            <Icon
              name="check-circle"
              size={15}
              className="shrink-0 text-[color:var(--success-ink)]"
            />
            <span>{tl('checkDetailsReady')}</span>
          </li>
          <li className="flex items-center gap-2 text-foreground">
            <Icon
              name={accountsMapped ? 'check-circle' : 'info'}
              size={15}
              className={cn(
                'shrink-0',
                accountsMapped
                  ? 'text-[color:var(--success-ink)]'
                  : 'text-muted-foreground',
              )}
            />
            <span>
              {accountsMapped
                ? tl('checkAccountsReady')
                : tl('checkAccountsMissing')}
            </span>
          </li>
          <li className="flex items-center gap-2 text-foreground">
            <Icon
              name={attachmentMediaId ? 'check-circle' : 'alert-circle'}
              size={15}
              className={cn(
                'shrink-0',
                attachmentMediaId
                  ? 'text-[color:var(--success-ink)]'
                  : receiptRequired
                    ? 'text-[color:var(--danger-ink)]'
                    : 'text-amber-600',
              )}
            />
            <span
              className={cn(
                missingBlocked && 'font-medium text-[color:var(--danger-ink)]',
              )}
            >
              {attachmentMediaId
                ? tl('checkEvidenceAttached')
                : receiptRequired
                  ? tl('checkEvidenceMissingBlock')
                  : tl('checkEvidenceMissingWarn')}
            </span>
          </li>
        </ul>

        <EvidenceDropzone
          value={attachmentMediaId}
          onChange={setAttachmentMediaId}
          required={receiptRequired}
          compact
        />

        <Field
          label={tl('submissionNoteLabel')}
          hint={tl('submissionNoteHint')}
        >
          <Textarea
            rows={2}
            maxLength={1000}
            value={submissionNote}
            onChange={(e) => setSubmissionNote(e.target.value)}
            placeholder={tl('submissionNotePlaceholder')}
          />
        </Field>

        <div className="flex items-start gap-2 rounded-md bg-surface-muted/70 px-3 py-2 text-xs text-muted-foreground">
          <Icon name="shield" size={15} className="mt-0.5 shrink-0" />
          <span>{tl('dualControlNotice')}</span>
        </div>
      </div>
    </Dialog>
  );
}
