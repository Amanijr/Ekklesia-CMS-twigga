'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';
import { useLoadEffect } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Panel,
  Select,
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
    id: string;
    sessionRef: string;
    expiresAt: string | null;
    expired: boolean | null;
    deliveryTracked: boolean;
    lastSentAt: string | null;
    pendingMfa: boolean;
    canResend: boolean;
    resendBlockedSeconds: number;
    canInvalidate: boolean;
  }>;
  mfaInterventions: Array<{
    id: string;
    action: string;
    outcome: string;
    createdAt: string;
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

type ActivityTimelineItem = {
  id: string;
  occurredAt: string;
  category: string;
  description: string;
  actor: { kind: string; label: string; userAccountId: string | null };
  outcome: string;
  source: string;
  scope: string;
  churchId: string | null;
  churchName: string | null;
  referenceId: string | null;
  requestId: string | null;
};

type ActivityTimeline = {
  items: ActivityTimelineItem[];
  nextCursor: string | null;
  churches: Array<{ id: string; name: string }>;
  coverage: {
    loginLogoutHistory: string;
    loginLogoutNote: string;
    tenantActivity: string;
  };
};

const ACTIVITY_CATEGORY_LABELS: Record<string, string> = {
  account_lifecycle: 'Account lifecycle',
  authentication: 'Authentication',
  mfa: 'MFA / OTP',
  session: 'Sessions',
  recovery: 'Recovery',
  platform_admin: 'Platform admin',
  tenant: 'Church (tenant)',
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
  const [operatorPin, setOperatorPin] = useState('');
  const [activityItems, setActivityItems] = useState<ActivityTimelineItem[]>([]);
  const [activityCursor, setActivityCursor] = useState<string | null>(null);
  const [activityCoverage, setActivityCoverage] =
    useState<ActivityTimeline['coverage'] | null>(null);
  const [activityChurches, setActivityChurches] = useState<
    ActivityTimeline['churches']
  >([]);
  const [activityCategory, setActivityCategory] = useState('');
  const [activityChurchId, setActivityChurchId] = useState('');
  const [activityFrom, setActivityFrom] = useState('');
  const [activityTo, setActivityTo] = useState('');
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [activityLoaded, setActivityLoaded] = useState(false);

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

  const loadActivity = useCallback(
    async (opts: { reset: boolean; cursor?: string | null }) => {
      setActivityLoading(true);
      setActivityError(null);
      try {
        const params = new URLSearchParams();
        if (activityCategory) params.set('category', activityCategory);
        if (activityChurchId) params.set('churchId', activityChurchId);
        if (activityFrom) {
          params.set(
            'from',
            new Date(activityFrom).toISOString(),
          );
        }
        if (activityTo) {
          params.set('to', new Date(activityTo).toISOString());
        }
        params.set('limit', '25');
        if (!opts.reset && (opts.cursor ?? activityCursor)) {
          params.set('cursor', opts.cursor ?? activityCursor ?? '');
        }
        const res = await platformApi<ActivityTimeline>(
          `/api/v1/platform/accounts/directory/${accountId}/activity?${params}`,
        );
        setActivityCoverage(res.coverage);
        setActivityChurches(res.churches);
        setActivityCursor(res.nextCursor);
        setActivityItems((prev) =>
          opts.reset ? res.items : [...prev, ...res.items],
        );
        setActivityLoaded(true);
      } catch (err: unknown) {
        setActivityError(humanizePlatformError(err));
      } finally {
        setActivityLoading(false);
      }
    },
    [
      accountId,
      activityCategory,
      activityChurchId,
      activityCursor,
      activityFrom,
      activityTo,
    ],
  );

  function applyActivityFilters(event: FormEvent) {
    event.preventDefault();
    setActivityCursor(null);
    void loadActivity({ reset: true, cursor: null });
  }

  async function runMfaAssist(
    action: 'resend' | 'invalidate',
    sessionId: string,
  ) {
    if (reason.trim().length < 8) {
      setError('Add a reason of at least 8 characters.');
      return;
    }
    if (!/^\d{4,8}$/.test(operatorPin)) {
      setError('Enter your operator PIN (4–8 digits).');
      return;
    }
    if (
      action === 'invalidate' &&
      !window.confirm(
        'This ends the incomplete MFA sign-in for this session only. The user will need to sign in again with PIN and MFA. Continue?',
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await platformApi<{
        delivered?: boolean;
        deliveryError?: string | null;
        invalidated?: boolean;
      }>(`/api/v1/platform/accounts/directory/${accountId}/mfa/${action}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId,
          reason: reason.trim(),
          pin: operatorPin,
        }),
      });
      if (action === 'resend') {
        setNotice(
          res.delivered
            ? 'A new verification code was requested through the normal delivery channels.'
            : `Resend recorded but delivery failed${res.deliveryError ? `: ${res.deliveryError}` : '.'}`,
        );
      } else {
        setNotice('The stuck MFA session was cleared.');
      }
      setOperatorPin('');
      await load();
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setBusy(false);
    }
  }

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
                    <li key={challenge.id} className="py-3 text-sm">
                      Session {challenge.sessionRef} · expires{' '}
                      {challenge.expiresAt
                        ? new Date(challenge.expiresAt).toLocaleString()
                        : 'unknown'}{' '}
                      · {challenge.expired ? 'expired' : 'open'} · delivery{' '}
                      {challenge.deliveryTracked ? 'tracked' : 'not tracked'}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </TabPanel>

        <TabPanel value="authentication">
          <div className="flex flex-col gap-4">
          <Panel title="MFA / OTP operator assistance">
            <div className="flex flex-col gap-4 px-5 py-4">
              <p className="text-sm text-muted-foreground">
                Resend uses the same SMS/email workflow as sign-in verification.
                Codes and hashes are never shown. PIN confirmation and a reason
                are required for every action.
              </p>
              <Field label="Intervention reason">
                <Textarea
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  rows={2}
                />
              </Field>
              <Field label="Your operator PIN">
                <Input
                  type="password"
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={operatorPin}
                  onChange={(event) => setOperatorPin(event.target.value)}
                  maxLength={8}
                />
              </Field>
              {!data.mfaEnabled ? (
                <p className="text-sm text-muted-foreground">
                  MFA is not enabled on this account&apos;s credential.
                </p>
              ) : data.challenges.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No MFA challenge records for this account. Challenges appear
                  after a user passes PIN and reaches the verify step.
                </p>
              ) : (
                <ul className="divide-y divide-border rounded-card border border-border">
                  {data.challenges.map((challenge) => (
                    <li key={challenge.id} className="space-y-2 px-4 py-3 text-sm">
                      <div className="font-medium">
                        Session {challenge.sessionRef}
                        {challenge.pendingMfa ? ' · awaiting MFA' : ''}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        Code expires{' '}
                        {challenge.expiresAt
                          ? new Date(challenge.expiresAt).toLocaleString()
                          : '—'}
                        {challenge.lastSentAt
                          ? ` · last sent ${new Date(challenge.lastSentAt).toLocaleString()}`
                          : ''}
                        {challenge.resendBlockedSeconds > 0
                          ? ` · resend in ${challenge.resendBlockedSeconds}s`
                          : ''}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={
                            busy ||
                            !challenge.canResend ||
                            reason.trim().length < 8
                          }
                          onClick={() => void runMfaAssist('resend', challenge.id)}
                        >
                          Resend code
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={
                            busy ||
                            !challenge.canInvalidate ||
                            reason.trim().length < 8
                          }
                          onClick={() => void runMfaAssist('invalidate', challenge.id)}
                        >
                          Clear stuck session
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {data.mfaInterventions.length > 0 ? (
                <div>
                  <h3 className="text-sm font-medium">Recent operator interventions</h3>
                  <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {data.mfaInterventions.slice(0, 8).map((event) => (
                      <li key={event.id}>
                        {event.action} · {event.outcome || 'recorded'} ·{' '}
                        {event.createdAt
                          ? new Date(event.createdAt).toLocaleString()
                          : '—'}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </Panel>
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
          </div>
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
          <Panel title="Unified activity timeline">
            <div className="border-b border-border px-5 py-4">
              <form
                className="flex flex-col gap-3"
                onSubmit={applyActivityFilters}
              >
                <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                  <li>
                    Newest events first. History is loaded in pages — not
                    everything is kept in the browser at once.
                  </li>
                  {activityCoverage?.loginLogoutHistory === 'unavailable' ? (
                    <li>{activityCoverage.loginLogoutNote}</li>
                  ) : null}
                  {activityCoverage?.tenantActivity === 'withheld_permission' ? (
                    <li>
                      Church-level audit events require{' '}
                      <code className="text-[11px]">platform:audit_read</code>{' '}
                      (or security read / admin). They are not shown on this
                      timeline for your role.
                    </li>
                  ) : null}
                </ul>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Category">
                    <Select
                      value={activityCategory}
                      onChange={(e) => setActivityCategory(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {Object.entries(ACTIVITY_CATEGORY_LABELS).map(
                        ([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ),
                      )}
                    </Select>
                  </Field>
                  <Field label="Church">
                    <Select
                      value={activityChurchId}
                      onChange={(e) => setActivityChurchId(e.target.value)}
                      disabled={
                        activityChurches.length === 0 &&
                        (data?.organizations.length ?? 0) === 0
                      }
                    >
                      <option value="">All linked churches</option>
                      {(activityChurches.length > 0
                        ? activityChurches
                        : (data?.organizations ?? []).map((org) => ({
                            id: org.churchId,
                            name: org.churchName,
                          }))
                      ).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="From">
                    <Input
                      type="datetime-local"
                      value={activityFrom}
                      onChange={(e) => setActivityFrom(e.target.value)}
                    />
                  </Field>
                  <Field label="To">
                    <Input
                      type="datetime-local"
                      value={activityTo}
                      onChange={(e) => setActivityTo(e.target.value)}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" size="sm" disabled={activityLoading}>
                    Apply filters
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={activityLoading}
                    onClick={() => {
                      if (!activityLoaded) void loadActivity({ reset: true });
                    }}
                  >
                    {activityLoaded ? 'Refresh' : 'Load timeline'}
                  </Button>
                </div>
              </form>
            </div>
            {activityError ? (
              <p className="px-5 py-4 text-sm text-destructive">{activityError}</p>
            ) : null}
            {!activityLoaded && !activityLoading ? (
              <EmptyState
                className="m-5"
                title="Timeline not loaded"
                description="Choose filters if needed, then load the timeline."
              />
            ) : null}
            {activityLoading && activityItems.length === 0 ? (
              <div className="space-y-2 px-5 py-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : null}
            {activityLoaded && activityItems.length === 0 && !activityLoading ? (
              <p className="px-5 py-4 text-sm text-muted-foreground">
                No events match these filters for this account.
              </p>
            ) : null}
            {activityItems.length > 0 ? (
              <ul className="divide-y divide-border px-5">
                {activityItems.map((event) => (
                  <li key={event.id} className="py-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{event.description}</span>
                      <Badge tone="lavender">
                        {ACTIVITY_CATEGORY_LABELS[event.category] ??
                          event.category}
                      </Badge>
                      <Badge tone="neutral">{event.outcome}</Badge>
                    </div>
                    <p className="mt-1 text-muted-foreground">
                      {new Date(event.occurredAt).toLocaleString()} ·{' '}
                      {event.actor.label}
                      {event.churchName
                        ? ` · ${event.churchName}`
                        : event.churchId
                          ? ` · church ${event.churchId.slice(0, 8)}…`
                          : ''}
                      {event.referenceId
                        ? ` · ref ${event.referenceId.slice(0, 12)}`
                        : ''}
                      {event.requestId
                        ? ` · request ${event.requestId.slice(0, 12)}`
                        : ''}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Source: {event.source.replaceAll('_', ' ')} ·{' '}
                      {event.scope} scope
                    </p>
                  </li>
                ))}
              </ul>
            ) : null}
            {activityCursor ? (
              <div className="border-t border-border px-5 py-4">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  disabled={activityLoading}
                  onClick={() => void loadActivity({ reset: false })}
                >
                  {activityLoading ? 'Loading…' : 'Load older events'}
                </Button>
              </div>
            ) : null}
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
