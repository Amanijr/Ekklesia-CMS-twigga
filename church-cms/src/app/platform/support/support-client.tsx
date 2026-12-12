'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useLoadEffect } from '@/app/_ekklesia/session';
import { Button } from '@/app/_ekklesia/ui';
import {
  SUPPORT_CASE_STATUSES,
  buildSupportCasesListQuery,
  parseSupportCaseStatusParam,
} from '@/modules/platform-ops/support-cases-query';
import {
  SUPPORT_SESSION_STATUSES,
  buildSupportSessionsListQuery,
  parseSupportSessionStatusParam,
  sanitizeSupportWorkspaceSearchParams,
} from '@/modules/platform-ops/support-sessions-query';
import { ConsoleHeader } from '../console-header';
import { humanizePlatformError, platformApi } from '../platform-api';
import { useConsoleTab } from '../use-console-tab';

type SupportCase = {
  id: string;
  caseNumber: string;
  title: string;
  status: string;
  priority: string;
  severity: string;
  churchName: string | null;
  createdAt: string;
};

type SupportSession = {
  id: string;
  churchName: string;
  purpose: string;
  accessLevel: string;
  canInspectContent: boolean;
  status: string;
  startedAt: string;
  expiresAt: string;
};

type Church = { id: string; name: string; slug: string };

const SUPPORT_TABS = ['cases', 'sessions'] as const;

export function SupportClient() {
  const t = useTranslations('PlatformContentInspection');
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [tab] = useConsoleTab(SUPPORT_TABS, 'cases');

  const caseStatusFilter = useMemo(() => {
    if (tab === 'sessions') return undefined;
    return parseSupportCaseStatusParam(searchParams.get('status'));
  }, [searchParams, tab]);

  const sessionStatusFilter = useMemo(() => {
    if (tab !== 'sessions') return undefined;
    return parseSupportSessionStatusParam(searchParams.get('status'));
  }, [searchParams, tab]);

  const [cases, setCases] = useState<SupportCase[]>([]);
  const [sessions, setSessions] = useState<SupportSession[]>([]);
  const [churches, setChurches] = useState<Church[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [churchId, setChurchId] = useState('');
  const [priority, setPriority] = useState('medium');

  const [sessionChurchId, setSessionChurchId] = useState('');
  const [sessionCaseId, setSessionCaseId] = useState('');
  const [purpose, setPurpose] = useState('');
  const [accessLevel, setAccessLevel] = useState<'read' | 'interactive'>('read');
  const [sessionPin, setSessionPin] = useState('');

  useEffect(() => {
    const raw = searchParams.toString();
    const next = sanitizeSupportWorkspaceSearchParams(
      new URLSearchParams(raw),
    );
    const clean = next.toString();
    if (clean === raw) return;
    router.replace(clean ? `${pathname}?${clean}` : pathname);
  }, [pathname, router, searchParams]);

  const setCaseStatusFilter = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set('status', value);
      } else {
        params.delete('status');
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, searchParams],
  );

  const refreshCases = useCallback(async () => {
    const q = buildSupportCasesListQuery({
      status: caseStatusFilter,
      limit: 50,
    });
    const res = await platformApi<{ items: SupportCase[] }>(
      `/api/v1/platform/support/cases${q}`,
    );
    setCases(res.items);
  }, [caseStatusFilter]);

  const setSessionStatusFilter = useCallback(
    (value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set('status', value);
      } else {
        params.delete('status');
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname, router, searchParams],
  );

  const refreshSessions = useCallback(async () => {
    const q = buildSupportSessionsListQuery({
      status: sessionStatusFilter,
      limit: 50,
    });
    const res = await platformApi<{ items: SupportSession[] }>(
      `/api/v1/platform/support/sessions${q}`,
    );
    setSessions(res.items);
  }, [sessionStatusFilter]);

  const refreshChurches = useCallback(async () => {
    const res = await platformApi<{ items: Church[] }>(
      '/api/v1/platform/churches',
    );
    setChurches(res.items);
    if (res.items[0]) {
      setChurchId((prev) => prev || res.items[0]!.id);
      setSessionChurchId((prev) => prev || res.items[0]!.id);
    }
  }, []);

  useLoadEffect(() =>
    Promise.all([refreshCases(), refreshChurches()]).catch((err: unknown) =>
      setError(humanizePlatformError(err)),
    ),
  );

  useEffect(() => {
    if (tab !== 'sessions') return;
    void refreshSessions().catch((err: unknown) =>
      setError(humanizePlatformError(err)),
    );
  }, [tab, refreshSessions]);

  async function onCreateCase(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await platformApi('/api/v1/platform/support/cases', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim() || undefined,
          priority,
          churchId: churchId || undefined,
        }),
      });
      setTitle('');
      setDescription('');
      await refreshCases();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  async function patchCaseStatus(
    id: string,
    status: 'in_progress' | 'resolved',
  ) {
    setBusy(true);
    try {
      await platformApi(`/api/v1/platform/support/cases/${id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      await refreshCases();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  async function onStartSession(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await platformApi('/api/v1/platform/support/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          churchId: sessionChurchId,
          purpose: purpose.trim(),
          accessLevel,
          caseId: sessionCaseId,
          expiresInMinutes: 60,
          ...(accessLevel === 'interactive' ? { pin: sessionPin } : {}),
        }),
      });
      setPurpose('');
      setSessionPin('');
      await refreshSessions();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  async function revokeSession(id: string) {
    const reason = window.prompt('Reason for revoke (min 8 chars):');
    if (!reason || reason.trim().length < 8) return;
    setBusy(true);
    try {
      await platformApi(`/api/v1/platform/support/sessions/${id}/revoke`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      await refreshSessions();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ConsoleHeader
        area="support"
        tab={tab}
        title="Support centre"
        description="Cases and controlled tenant support sessions. Read access is the default; interactive is exceptional."
      />

      {error ? <p className="platform-error">{error}</p> : null}

      {tab === 'cases' ? (
        <>
          <form className="platform-panel" onSubmit={(e) => void onCreateCase(e)}>
            <div className="platform-panel-head">
              <h2>Open case</h2>
              <button
                type="submit"
                className="platform-btn platform-btn-primary"
                disabled={busy}
              >
                Create
              </button>
            </div>
            <div style={{ padding: '1rem' }} className="space-y-3">
              <input
                className="platform-input w-full"
                placeholder="Title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={4}
              />
              <textarea
                className="platform-input w-full"
                placeholder="Description (optional)"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                <select
                  className="platform-input"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                  <option value="urgent">urgent</option>
                </select>
                <select
                  className="platform-input"
                  value={churchId}
                  onChange={(e) => setChurchId(e.target.value)}
                >
                  <option value="">No church</option>
                  {churches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </form>

          <section className="platform-panel">
            <div className="platform-panel-head flex flex-wrap items-end justify-between gap-3">
              <h2>Cases</h2>
              <label className="text-sm">
                <span className="platform-muted">Status</span>
                <select
                  className="platform-select mt-1 block"
                value={caseStatusFilter ?? ''}
                onChange={(e) => setCaseStatusFilter(e.target.value)}
                >
                  <option value="">All</option>
                  {SUPPORT_CASE_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <table className="platform-table">
              <thead>
                <tr>
                  <th>Number</th>
                  <th>Title</th>
                  <th>Status</th>
                  <th>Severity</th>
                  <th>Priority</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.id}>
                    <td className="text-xs">{c.caseNumber}</td>
                    <td>
                      <div>{c.title}</div>
                      {c.churchName ? (
                        <div className="platform-muted text-xs">{c.churchName}</div>
                      ) : null}
                    </td>
                    <td>{c.status}</td>
                    <td>{c.severity}</td>
                    <td>{c.priority}</td>
                    <td className="space-x-1 whitespace-nowrap">
                      {c.status === 'open' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void patchCaseStatus(c.id, 'in_progress')}
                        >
                          Acknowledge
                        </Button>
                      ) : null}
                      {c.status !== 'resolved' && c.status !== 'closed' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void patchCaseStatus(c.id, 'resolved')}
                        >
                          Resolve
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
                {cases.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="platform-muted py-4 text-center">
                      No support cases yet. Use severity for incident-style triage.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </section>
        </>
      ) : null}

      {tab === 'sessions' ? (
        <>
          <form
            className="platform-panel"
            onSubmit={(e) => void onStartSession(e)}
          >
            <div className="platform-panel-head">
              <h2>Start support session</h2>
              <button
                type="submit"
                className="platform-btn platform-btn-primary"
                disabled={busy}
              >
                Start
              </button>
            </div>
            <div style={{ padding: '1rem' }} className="space-y-3">
              <select
                className="platform-input w-full"
                value={sessionChurchId}
                onChange={(e) => setSessionChurchId(e.target.value)}
                required
              >
                {churches.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                className="platform-input w-full"
                value={sessionCaseId}
                onChange={(e) => setSessionCaseId(e.target.value)}
                required
              >
                <option value="">Select support case</option>
                {cases.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.caseNumber} — {c.title}
                  </option>
                ))}
              </select>
              <textarea
                className="platform-input w-full"
                placeholder="Purpose / reason"
                rows={2}
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                required
                minLength={8}
              />
              <select
                className="platform-input"
                value={accessLevel}
                onChange={(e) =>
                  setAccessLevel(e.target.value as 'read' | 'interactive')
                }
              >
                <option value="read">read (default)</option>
                <option value="interactive">interactive (exceptional)</option>
              </select>
              {accessLevel === 'interactive' ? (
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  className="platform-input w-full"
                  placeholder="Operator PIN"
                  value={sessionPin}
                  onChange={(e) => setSessionPin(e.target.value)}
                  required
                />
              ) : null}
            </div>
          </form>

          <section className="platform-panel">
            <div className="platform-panel-head flex flex-wrap items-end justify-between gap-3">
              <h2>Sessions</h2>
              <label className="text-sm">
                <span className="platform-muted">Status</span>
                <select
                  className="platform-select mt-1 block"
                  value={sessionStatusFilter ?? ''}
                  onChange={(e) => setSessionStatusFilter(e.target.value)}
                >
                  <option value="">All</option>
                  {SUPPORT_SESSION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <table className="platform-table">
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Church</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="text-xs">
                      {new Date(s.startedAt).toLocaleString()}
                    </td>
                    <td className="text-xs">{s.churchName}</td>
                    <td>{s.accessLevel}</td>
                    <td>{s.status}</td>
                    <td className="text-xs">
                      {new Date(s.expiresAt).toLocaleString()}
                    </td>
                    <td>
                      {s.canInspectContent ? (
                        <Link className="mr-2 text-sm underline" href={`/platform/support/content?sessionId=${encodeURIComponent(s.id)}`}>
                          {t('title')}
                        </Link>
                      ) : null}
                      {s.status === 'active' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void revokeSession(s.id)}
                        >
                          Revoke
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="platform-muted py-4 text-center">
                      No support sessions yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </section>
        </>
      ) : null}
    </>
  );
}
