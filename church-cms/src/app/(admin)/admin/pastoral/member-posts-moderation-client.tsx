'use client';

import { useCallback, useState } from 'react';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch, useLoadEffect } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  Input,
  Panel,
  Select,
  StatusPill,
  Textarea,
  useToast,
} from '@/app/_ekklesia/ui';
import { formatDateTime } from '../../_lib/format';

type PendingPost = {
  id: string;
  body: string;
  holdReason: string | null;
  createdAt: string;
  personId: string;
};

type ReportRow = {
  id: string;
  postId: string;
  reason: string;
  status: string;
  createdAt: string;
};

type Settings = {
  enabled: boolean;
  audience: 'my_ministries' | 'church';
  dailyLimit: number;
  holdLinks: boolean;
  keywords: string[];
};

export function MemberPostsModerationClient(): React.ReactElement {
  const t = useTranslations('AdminPastoral');
  const { push } = useToast();
  const [pending, setPending] = useState<PendingPost[]>([]);
  const [oldestPendingAt, setOldestPendingAt] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [keywordsText, setKeywordsText] = useState('');
  const [declineFor, setDeclineFor] = useState<string | null>(null);
  const [declineCode, setDeclineCode] = useState('needs_edit');
  const [declineNote, setDeclineNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [p, r, s] = await Promise.all([
        apiFetch<{
          data: PendingPost[];
          meta: { oldestPendingAt: string | null };
        }>('/api/v1/member-posts/pending'),
        apiFetch<{ data: ReportRow[] }>(
          '/api/v1/member-posts/reports?status=open',
        ),
        apiFetch<Settings>('/api/v1/member-posts/settings'),
      ]);
      setPending(p.data);
      setOldestPendingAt(p.meta.oldestPendingAt);
      setReports(r.data);
      setSettings(s);
      setKeywordsText(s.keywords.join(', '));
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError ? err.message : t('memberPostsLoadFailed'),
      });
    }
  }, [push, t]);

  useLoadEffect(load);

  const approve = async (id: string) => {
    setBusy(`approve-${id}`);
    try {
      await apiFetch(`/api/v1/member-posts/${id}/approve`, { method: 'POST' });
      push({ tone: 'success', message: t('memberPostApproved') });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('memberPostActionFailed'),
      });
    } finally {
      setBusy(null);
    }
  };

  const decline = async () => {
    if (!declineFor) return;
    setBusy(`decline-${declineFor}`);
    try {
      await apiFetch(`/api/v1/member-posts/${declineFor}/decline`, {
        method: 'POST',
        json: {
          reasonCode: declineCode,
          note: declineNote.trim() || undefined,
        },
      });
      setDeclineFor(null);
      setDeclineNote('');
      push({ tone: 'success', message: t('memberPostDeclined') });
      void load();
    } catch (err) {
      push({
        tone: 'danger',
        message: err instanceof ApiError ? err.message : t('memberPostActionFailed'),
      });
    } finally {
      setBusy(null);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setBusy('settings');
    try {
      const keywords = keywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const next = await apiFetch<Settings>('/api/v1/member-posts/settings', {
        method: 'PATCH',
        json: {
          enabled: settings.enabled,
          audience: settings.audience,
          dailyLimit: settings.dailyLimit,
          holdLinks: settings.holdLinks,
          keywords,
        },
      });
      setSettings(next);
      setKeywordsText(next.keywords.join(', '));
      push({ tone: 'success', message: t('memberPostsSettingsSaved') });
    } catch (err) {
      push({
        tone: 'danger',
        message:
          err instanceof ApiError ? err.message : t('memberPostActionFailed'),
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <Panel
        title={t('memberPostsPending')}
        subtitle={
          oldestPendingAt
            ? t('memberPostsOldest', {
                when: formatDateTime(oldestPendingAt),
              })
            : t('memberPostsPendingEmpty')
        }
        actions={
          <Button size="sm" variant="secondary" onClick={() => void load()}>
            {t('refreshQueue')}
          </Button>
        }
      >
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('memberPostsPendingEmpty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pending.map((row) => (
              <li
                key={row.id}
                className="rounded-md border border-border px-4 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="whitespace-pre-wrap text-sm text-foreground">
                    {row.body}
                  </p>
                  {row.holdReason ? (
                    <StatusPill tone="pending">{row.holdReason}</StatusPill>
                  ) : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(row.createdAt)}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={busy === `approve-${row.id}`}
                    onClick={() => void approve(row.id)}
                  >
                    {t('memberPostApprove')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDeclineFor(row.id);
                      setDeclineCode('needs_edit');
                      setDeclineNote('');
                    }}
                  >
                    {t('memberPostDecline')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {declineFor ? (
        <Panel title={t('memberPostDeclineTitle')}>
          <div className="flex flex-col gap-3">
            <Field label={t('memberPostDeclineReason')}>
              <Select
                value={declineCode}
                onChange={(e) => setDeclineCode(e.target.value)}
              >
                <option value="off_topic">{t('decline.off_topic')}</option>
                <option value="needs_edit">{t('decline.needs_edit')}</option>
                <option value="policy">{t('decline.policy')}</option>
                <option value="other">{t('decline.other')}</option>
              </Select>
            </Field>
            <Field label={t('memberPostDeclineNote')}>
              <Textarea
                value={declineNote}
                onChange={(e) => setDeclineNote(e.target.value)}
                rows={3}
                maxLength={500}
              />
            </Field>
            <div className="flex gap-2">
              <Button
                size="sm"
                loading={busy?.startsWith('decline-') ?? false}
                onClick={() => void decline()}
              >
                {t('memberPostDecline')}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setDeclineFor(null)}
              >
                {t('cancel')}
              </Button>
            </div>
          </div>
        </Panel>
      ) : null}

      <Panel title={t('memberPostsReports')}>
        {reports.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('memberPostsReportsEmpty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {reports.map((row) => (
              <li
                key={row.id}
                className="rounded-md border border-border px-4 py-3 text-sm"
              >
                <p className="font-medium text-foreground">{row.reason}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {row.postId} · {formatDateTime(row.createdAt)}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    loading={busy === `resolve-rm-${row.id}`}
                    onClick={() => {
                      void (async () => {
                        setBusy(`resolve-rm-${row.id}`);
                        try {
                          await apiFetch(
                            `/api/v1/member-posts/reports/${row.id}`,
                            {
                              method: 'POST',
                              json: { action: 'resolve', removePost: true },
                            },
                          );
                          push({
                            tone: 'success',
                            message: t('memberPostRemoved'),
                          });
                          void load();
                        } catch (err) {
                          push({
                            tone: 'danger',
                            message:
                              err instanceof ApiError
                                ? err.message
                                : t('memberPostActionFailed'),
                          });
                        } finally {
                          setBusy(null);
                        }
                      })();
                    }}
                  >
                    {t('memberPostRemove')}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={busy === `dismiss-${row.id}`}
                    onClick={() => {
                      void (async () => {
                        setBusy(`dismiss-${row.id}`);
                        try {
                          await apiFetch(
                            `/api/v1/member-posts/reports/${row.id}`,
                            {
                              method: 'POST',
                              json: { action: 'dismiss' },
                            },
                          );
                          push({
                            tone: 'success',
                            message: t('memberPostReportDismissed'),
                          });
                          void load();
                        } catch (err) {
                          push({
                            tone: 'danger',
                            message:
                              err instanceof ApiError
                                ? err.message
                                : t('memberPostActionFailed'),
                          });
                        } finally {
                          setBusy(null);
                        }
                      })();
                    }}
                  >
                    {t('memberPostReportDismiss')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {settings ? (
        <Panel title={t('memberPostsSettings')}>
          <div className="flex flex-col gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) =>
                  setSettings({ ...settings, enabled: e.target.checked })
                }
              />
              {t('memberPostsEnabled')}
            </label>
            <Field label={t('memberPostsAudience')}>
              <Select
                value={settings.audience}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    audience: e.target.value as Settings['audience'],
                  })
                }
              >
                <option value="my_ministries">
                  {t('memberPostsAudienceMinistries')}
                </option>
                <option value="church">
                  {t('memberPostsAudienceChurch')}
                </option>
              </Select>
            </Field>
            <Field label={t('memberPostsDailyLimit')}>
              <Input
                type="number"
                min={1}
                max={20}
                value={settings.dailyLimit}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    dailyLimit: Number(e.target.value) || 1,
                  })
                }
              />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={settings.holdLinks}
                onChange={(e) =>
                  setSettings({ ...settings, holdLinks: e.target.checked })
                }
              />
              {t('memberPostsHoldLinks')}
            </label>
            <Field label={t('memberPostsKeywords')}>
              <Input
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder={t('memberPostsKeywordsHint')}
              />
            </Field>
            <Button
              size="sm"
              loading={busy === 'settings'}
              onClick={() => void saveSettings()}
            >
              {t('memberPostsSaveSettings')}
            </Button>
          </div>
        </Panel>
      ) : null}
    </div>
  );
}
