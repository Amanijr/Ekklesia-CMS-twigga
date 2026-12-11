'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { useLoadEffect } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Panel,
  Skeleton,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Textarea,
} from '@/app/_ekklesia/ui';
import { humanizePlatformError, platformApi } from '../../platform-api';

type AccountDetail = {
  id: string;
  displayName: string;
  email: string | null;
  phoneE164: string | null;
  status: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  deletedAt: string | null;
  lastLoginAt: string | null;
  accountType: string;
  mfaEnabled: boolean;
  organizations: Array<{
    churchId: string;
    churchName: string;
    orgStatus: string;
    personId: string | null;
  }>;
  sessions: Array<{
    id: string;
    createdAt: string;
    expiresAt: string;
    activeChurchId: string | null;
  }>;
  recovery: Array<{
    id: string;
    createdAt: string | null;
    expiresAt: string | null;
    usedAt: string | null;
    expired: boolean;
  }>;
  challenges: Array<{
    sessionRef: string;
    expiresAt: string | null;
    expired: boolean | null;
    deliveryTracked: boolean;
  }>;
  audit: Array<{
    id: string;
    action: string;
    entityType: string;
    outcome: string;
    createdAt: string;
    churchId: string | null;
  }>;
  verification: {
    method: string;
    verifiedAt: string | null;
    verifiedBy: string | null;
    reason: string | null;
  };
};

const ACTIONS = [
  { status: 'frozen', label: 'Freeze' },
  { status: 'suspended', label: 'Suspend' },
  { status: 'locked', label: 'Lock' },
  { status: 'active', label: 'Reactivate' },
  { status: 'disabled', label: 'Deactivate' },
  { status: 'pending_deletion', label: 'Mark pending deletion' },
] as const;

export function AccountDetailClient({ accountId }: { accountId: string }) {
  const [data, setData] = useState<AccountDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [confirm, setConfirm] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await platformApi<AccountDetail>(
        `/api/v1/platform/accounts/directory/${accountId}`,
      );
      setData(res);
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useLoadEffect(load);

  async function run(path: string, body: Record<string, string>, method = 'POST') {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await platformApi(path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      setNotice('The account action was recorded.');
      setReason('');
      setEvidence('');
      setConfirm('');
      await load();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-2/3" />
        <Skeleton className="h-48 rounded-card" />
      </div>
    );
  }

  if (!data) {
    return (
      <EmptyState
        icon="users"
        title="Account unavailable"
        description={error ?? 'This account could not be loaded.'}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
        <Link href="/platform" className="hover:text-foreground">
          Platform
        </Link>
        <span>/</span>
        <Link href="/platform/accounts" className="hover:text-foreground">
          Account directory
        </Link>
        <span>/</span>
        <span className="text-foreground">{data.displayName}</span>
      </nav>

      <PageHeader
        title={data.displayName}
        lede={`${data.accountType.replaceAll('_', ' ')} · ${data.email ?? 'No email'}`}
        actions={<Badge>{data.status.replaceAll('_', ' ')}</Badge>}
      />

      {error ? (
        <div
          role="alert"
          className="rounded-card border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger-ink)]"
        >
          {error}
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="rounded-card border border-border px-4 py-3 text-sm">
          {notice}
        </div>
      ) : null}

      <Tabs defaultValue="overview">
        <TabList>
          <Tab value="overview">Overview</Tab>
          <Tab value="verification">Verification</Tab>
          <Tab value="authentication">Authentication</Tab>
          <Tab value="access">Access</Tab>
          <Tab value="activity">Activity</Tab>
          <Tab value="communications">Communications</Tab>
          <Tab value="audit">Audit and support</Tab>
        </TabList>

        <TabPanel value="overview">
          <Panel title="Account">
            <dl className="grid gap-3 px-5 py-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Account identifier</dt>
                <dd className="break-all text-sm">{data.id}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Status</dt>
                <dd className="text-sm">{data.status.replaceAll('_', ' ')}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email</dt>
                <dd className="text-sm">{data.email ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Phone</dt>
                <dd className="text-sm">{data.phoneE164 ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Created</dt>
                <dd className="text-sm">
                  {data.createdAt ? new Date(data.createdAt).toLocaleString() : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Last login</dt>
                <dd className="text-sm">
                  {data.lastLoginAt
                    ? new Date(data.lastLoginAt).toLocaleString()
                    : 'Not recorded'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Email verification</dt>
                <dd className="text-sm">
                  {data.emailVerified ? 'Verified' : 'Pending'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">MFA</dt>
                <dd className="text-sm">{data.mfaEnabled ? 'Enabled' : 'Not enabled'}</dd>
              </div>
            </dl>
          </Panel>
        </TabPanel>

        <TabPanel value="verification">
          <div className="flex flex-col gap-4">
            <Panel title="Verification state">
              <dl className="grid gap-3 px-5 py-4 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Method</dt>
                  <dd className="text-sm">{data.verification.method}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Verified at</dt>
                  <dd className="text-sm">{data.verification.verifiedAt ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Reason</dt>
                  <dd className="text-sm">{data.verification.reason ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Phone verification</dt>
                  <dd className="text-sm">
                    {data.phoneVerified ? 'Verified' : 'Not recorded'}
                  </dd>
                </div>
              </dl>
            </Panel>
            <Panel title="Challenge history">
              {data.challenges.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">
                  No active or recent challenge metadata is stored for this account.
                  Secret codes are never shown.
                </p>
              ) : (
                <ul className="divide-y divide-border px-5">
                  {data.challenges.map((challenge) => (
                    <li key={challenge.sessionRef} className="py-3 text-sm">
                      Session {challenge.sessionRef} · expires{' '}
                      {challenge.expiresAt ?? 'unknown'} ·{' '}
                      {challenge.expired ? 'expired' : 'open'} · delivery{' '}
                      {challenge.deliveryTracked ? 'tracked' : 'not tracked'}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </TabPanel>

        <TabPanel value="authentication">
          <Panel title="Sessions">
            {data.sessions.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                No active sessions.
              </p>
            ) : (
              <ul className="divide-y divide-border px-5">
                {data.sessions.map((session) => (
                  <li key={session.id} className="py-3 text-sm">
                    Started {new Date(session.createdAt).toLocaleString()} · expires{' '}
                    {new Date(session.expiresAt).toLocaleString()}
                    {session.activeChurchId
                      ? ` · church ${session.activeChurchId}`
                      : ''}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </TabPanel>

        <TabPanel value="access">
          <Panel title="Organizations">
            {data.organizations.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                This account is not linked to a church organization.
              </p>
            ) : (
              <ul className="divide-y divide-border px-5">
                {data.organizations.map((org) => (
                  <li key={`${org.churchId}-${org.orgStatus}`} className="py-3 text-sm">
                    <Link
                      href={`/platform/churches/${org.churchId}`}
                      className="font-medium hover:underline"
                    >
                      {org.churchName}
                    </Link>
                    <span className="text-muted-foreground">
                      {' '}
                      · {org.orgStatus}
                      {org.personId ? ` · person ${org.personId}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </TabPanel>

        <TabPanel value="activity">
          <Panel title="Audit activity">
            {data.audit.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                No platform audit events reference this account yet.
              </p>
            ) : (
              <ul className="divide-y divide-border px-5">
                {data.audit.map((event) => (
                  <li key={event.id} className="py-3 text-sm">
                    <Link
                      href={`/platform/audit?q=${encodeURIComponent(event.action)}`}
                      className="font-medium hover:underline"
                    >
                      {event.action}
                    </Link>
                    <span className="text-muted-foreground">
                      {' '}
                      · {event.outcome || 'recorded'} ·{' '}
                      {event.createdAt
                        ? new Date(event.createdAt).toLocaleString()
                        : '—'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </TabPanel>

        <TabPanel value="communications">
          <Panel title="Recovery delivery">
            {data.recovery.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                No PIN recovery requests are stored for this account.
              </p>
            ) : (
              <ul className="divide-y divide-border px-5">
                {data.recovery.map((item) => (
                  <li key={`${item.id}-${item.createdAt}`} className="py-3 text-sm">
                    Requested {item.createdAt ?? '—'} · expires {item.expiresAt ?? '—'} ·{' '}
                    {item.usedAt
                      ? `used ${item.usedAt}`
                      : item.expired
                        ? 'expired'
                        : 'open'}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </TabPanel>

        <TabPanel value="audit">
          <Panel title="Account assistance">
            <div className="flex flex-col gap-4 px-5 py-4">
              <p className="text-sm text-muted-foreground">
                Interventions require a reason. Recovery sends a time-limited link.
                The code and the link secret are never shown here.
              </p>
              <Field label="Reason">
                <Textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={3}
                />
              </Field>
              <Field label="Verification evidence">
                <Textarea
                  value={evidence}
                  onChange={(event) => setEvidence(event.target.value)}
                  rows={3}
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                {ACTIONS.map((action) => (
                  <Button
                    key={action.status}
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy || reason.trim().length < 8}
                    onClick={() =>
                      void run(
                        `/api/v1/platform/accounts/directory/${accountId}`,
                        { status: action.status, reason: reason.trim() },
                        'PATCH',
                      )
                    }
                  >
                    {action.label}
                  </Button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy || reason.trim().length < 8}
                  onClick={() =>
                    void run(
                      `/api/v1/platform/accounts/directory/${accountId}/sessions`,
                      { reason: reason.trim() },
                    )
                  }
                >
                  Revoke sessions
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={busy || reason.trim().length < 8}
                  onClick={() =>
                    void run(
                      `/api/v1/platform/accounts/directory/${accountId}/recovery`,
                      { reason: reason.trim() },
                    )
                  }
                >
                  Start PIN recovery
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={
                    busy ||
                    reason.trim().length < 8 ||
                    evidence.trim().length < 8
                  }
                  onClick={() =>
                    void run(
                      `/api/v1/platform/accounts/directory/${accountId}/verify`,
                      { reason: reason.trim(), evidence: evidence.trim() },
                    )
                  }
                >
                  Record manual email verification
                </Button>
              </div>
              <Field label="Type DELETE to soft-delete a pending-deletion account">
                <Input
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                />
              </Field>
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={
                    busy ||
                    reason.trim().length < 8 ||
                    confirm !== 'DELETE' ||
                    data.status !== 'pending_deletion'
                  }
                  onClick={() =>
                    void run(
                      `/api/v1/platform/accounts/directory/${accountId}/delete`,
                      { reason: reason.trim(), confirm },
                    )
                  }
                >
                  Soft delete account
                </Button>
              </div>
              {data.deletedAt ? (
                <p className="text-sm text-muted-foreground">
                  Soft-deleted at {new Date(data.deletedAt).toLocaleString()}.
                  Organization records are retained.
                </p>
              ) : null}
            </div>
          </Panel>
        </TabPanel>
      </Tabs>
    </div>
  );
}
