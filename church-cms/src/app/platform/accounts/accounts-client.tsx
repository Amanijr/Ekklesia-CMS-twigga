'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLoadEffect } from '@/app/_ekklesia/session';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  Select,
  Skeleton,
  Table,
  TableWrap,
  TBody,
  TD,
  TH,
  THead,
  TR,
  buttonClassName,
} from '@/app/_ekklesia/ui';
import { ConsoleHeader } from '../console-header';
import { humanizePlatformError, platformApi } from '../platform-api';

type DirectoryAccount = {
  id: string;
  displayName: string;
  email: string | null;
  phoneE164: string | null;
  status: string;
  emailVerified: boolean;
  createdAt: string | null;
  accountType: string;
  organizations: Array<{ churchId: string; name: string; status: string }>;
};

function statusTone(
  status: string,
): 'sage' | 'warning' | 'danger' | 'neutral' | 'sky' {
  if (status === 'active') return 'sage';
  if (status === 'pending') return 'sky';
  if (status === 'locked' || status === 'frozen') return 'warning';
  if (status === 'suspended' || status === 'disabled' || status === 'pending_deletion') {
    return 'danger';
  }
  return 'neutral';
}

export function AccountsClient() {
  const params = useSearchParams();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [items, setItems] = useState<DirectoryAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const search = new URLSearchParams();
    if (q.trim()) search.set('q', q.trim());
    if (status) search.set('status', status);
    try {
      const res = await platformApi<{ items: DirectoryAccount[] }>(
        `/api/v1/platform/accounts/directory?${search.toString()}`,
      );
      setItems(res.items);
    } catch (err: unknown) {
      setError(humanizePlatformError(err));
    } finally {
      setLoading(false);
    }
  }, [q, status]);

  useLoadEffect(load);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void load();
  }

  return (
    <div className="flex flex-col gap-6">
      <ConsoleHeader
        area="accounts"
        tab="directory"
        title="Account directory"
        description="Search platform and church accounts, then open an account to investigate verification, access, and recovery."
      />

      <form
        onSubmit={onSubmit}
        className="grid gap-3 rounded-card border border-border bg-surface p-4 sm:grid-cols-[1fr_12rem_auto]"
      >
        <Field label="Search">
          <Input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Name, email, phone, or account id"
          />
        </Field>
        <Field label="Status">
          <Select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="pending">Pending</option>
            <option value="locked">Locked</option>
            <option value="frozen">Frozen</option>
            <option value="suspended">Suspended</option>
            <option value="disabled">Disabled</option>
            <option value="pending_deletion">Pending deletion</option>
          </Select>
        </Field>
        <div className="flex items-end">
          <Button type="submit" variant="primary">
            Search
          </Button>
        </div>
      </form>

      {error ? (
        <div
          role="alert"
          className="rounded-card border border-[color:var(--danger-soft)] bg-[color:var(--danger-soft)] px-4 py-3 text-sm text-[color:var(--danger-ink)]"
        >
          {error}
        </div>
      ) : null}

      {loading ? (
        <Skeleton className="h-48 rounded-card" />
      ) : items.length === 0 ? (
        <EmptyState
          icon="users"
          title="No accounts match"
          description="Try a different name, email, phone, or status."
        />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <TR>
                <TH>Account</TH>
                <TH>Type</TH>
                <TH>Organization</TH>
                <TH>Status</TH>
                <TH>Verification</TH>
                <TH>Created</TH>
                <TH>
                  <span className="sr-only">Open</span>
                </TH>
              </TR>
            </THead>
            <TBody>
              {items.map((item) => (
                <TR key={item.id}>
                  <TD>
                    <Link
                      href={`/platform/accounts/${item.id}`}
                      className="font-medium text-foreground hover:underline"
                    >
                      {item.displayName}
                    </Link>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      {item.email ?? 'No email'} · {item.phoneE164 ?? 'No phone'}
                    </span>
                  </TD>
                  <TD className="text-muted-foreground">
                    {item.accountType.replaceAll('_', ' ')}
                  </TD>
                  <TD className="text-muted-foreground">
                    {item.organizations.length === 0
                      ? 'Unassigned'
                      : item.organizations.map((org) => org.name).join(', ')}
                  </TD>
                  <TD>
                    <Badge tone={statusTone(item.status)}>
                      {item.status.replaceAll('_', ' ')}
                    </Badge>
                  </TD>
                  <TD className="text-muted-foreground">
                    {item.emailVerified ? 'Email verified' : 'Email pending'}
                  </TD>
                  <TD className="text-muted-foreground">
                    {item.createdAt
                      ? new Date(item.createdAt).toLocaleString()
                      : '—'}
                  </TD>
                  <TD>
                    <Link
                      href={`/platform/accounts/${item.id}`}
                      className={buttonClassName({
                        variant: 'secondary',
                        size: 'sm',
                      })}
                    >
                      Open
                    </Link>
                  </TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
