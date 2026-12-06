'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ApiError, apiFetch } from '@/app/_ekklesia/session';
import { Button, Input } from '@/app/_ekklesia/ui';
import { ListState, useRowAction } from '../../_components/kit';
import { formatDateTime } from '../../_lib/format';
import {
  BuiltinTemplatePickCard,
  BuiltinTemplatePreviewPanel,
  type BuiltinTemplatePreview,
} from './template-preview';

type TemplateTab = 'builtin' | 'church';

type BuiltinRow = BuiltinTemplatePreview;

type ChurchRow = {
  id: string;
  name: string;
  contentType: string;
  archivedAt: string | null;
  updatedAt: string;
};

export function PastoralTemplatesClient({
  canPublish,
}: {
  canPublish: boolean;
}): React.ReactElement {
  const tp = useTranslations('AdminPastoral');
  const router = useRouter();
  const { busyKey, run } = useRowAction();
  const [tab, setTab] = useState<TemplateTab>('builtin');
  const [builtins, setBuiltins] = useState<BuiltinRow[]>([]);
  const [items, setItems] = useState<ChurchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [selectedBuiltinId, setSelectedBuiltinId] = useState<string | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.resolve();
      const res = await apiFetch<{
        data: ChurchRow[];
        meta?: { builtins?: BuiltinRow[] };
      }>('/api/v1/pastoral/templates?includeArchived=true&limit=100');
      setItems(Array.isArray(res) ? res : (res.data ?? []));
      const nextBuiltins = Array.isArray(res) ? [] : (res.meta?.builtins ?? []);
      setBuiltins(nextBuiltins);
      setSelectedBuiltinId((prev) => prev ?? nextBuiltins[0]?.id ?? null);
    } catch (err) {
      setItems([]);
      setBuiltins([]);
      setError(
        err instanceof ApiError ? err.message : tp('templatesLoadFailed'),
      );
    } finally {
      setLoading(false);
    }
  }, [tp]);

  const selectedBuiltin =
    builtins.find((item) => item.id === selectedBuiltinId) ?? builtins[0] ?? null;

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      await Promise.resolve();
      if (!cancelled) await load();
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const applyBuiltin = (id: string) => {
    router.push(`/admin/pastoral/compose/new?builtin=${encodeURIComponent(id)}`);
  };

  const applyChurch = (id: string) => {
    router.push(
      `/admin/pastoral/compose/new?churchTemplate=${encodeURIComponent(id)}`,
    );
  };

  return (
    <section
      aria-label={tp('templatesTitle')}
      className="mx-auto flex w-full max-w-[54rem] flex-col gap-0"
    >
      <div className="flex items-center gap-3 border-b border-border/70 px-1">
        <div className="flex min-w-0 flex-1 gap-0" role="tablist">
          {(
            [
              ['builtin', 'templatesBuiltin'],
              ['church', 'templatesOurs'],
            ] as const
          ).map(([value, labelKey]) => {
            const selected = tab === value;
            return (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={selected}
                className={
                  'relative shrink-0 px-3 py-3 text-sm font-medium transition-colors focus-ring ' +
                  (selected
                    ? 'text-foreground'
                    : 'text-muted-foreground hover:text-foreground')
                }
                onClick={() => setTab(value)}
              >
                {tp(labelKey)}
                {selected ? (
                  <span
                    aria-hidden
                    className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-foreground"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <p className="px-1 py-3 text-sm text-muted-foreground">
        {tab === 'builtin' ? tp('templatesPreviewHint') : tp('templatesDesc')}
      </p>

      {tab === 'builtin' ? (
        <ListState
          loading={loading}
          error={error}
          isEmpty={!loading && builtins.length === 0}
          onRetry={() => void load()}
          empty={{
            icon: 'book',
            title: tp('templatesEmpty'),
            description: tp('templatesHint'),
          }}
        >
          <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] lg:items-start">
            <ul className="flex flex-col gap-2">
              {builtins.map((item) => (
                <li key={item.id}>
                  <BuiltinTemplatePickCard
                    template={item}
                    selected={selectedBuiltin?.id === item.id}
                    onSelect={() => setSelectedBuiltinId(item.id)}
                  />
                </li>
              ))}
            </ul>
            {selectedBuiltin ? (
              <BuiltinTemplatePreviewPanel
                template={selectedBuiltin}
                useLabel={tp('templatesUse')}
                onUse={() => applyBuiltin(selectedBuiltin.id)}
              />
            ) : null}
          </div>
        </ListState>
      ) : (
        <ListState
          loading={loading}
          error={error}
          isEmpty={!loading && items.length === 0}
          onRetry={() => void load()}
          empty={{
            icon: 'book',
            title: tp('templatesEmpty'),
            description: tp('templatesEmptyBody'),
          }}
        >
          <ul className="flex flex-col gap-2">
            {items.map((row) => (
              <li
                key={row.id}
                className="flex flex-col gap-3 rounded-xl border border-border/70 bg-surface p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  {renameId === row.id ? (
                    <Input
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      aria-label={tp('templateName')}
                    />
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-foreground">
                        {row.name}
                        {row.archivedAt ? (
                          <span className="ml-2 text-xs font-normal text-muted-foreground">
                            ({tp('postsStatusArchived')})
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {row.contentType} · {formatDateTime(row.updatedAt)}
                      </p>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {!row.archivedAt ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="gold"
                      onClick={() => applyChurch(row.id)}
                    >
                      {tp('templatesUse')}
                    </Button>
                  ) : null}
                  {renameId === row.id ? (
                    <Button
                      type="button"
                      size="sm"
                      loading={busyKey === `rename-${row.id}`}
                      onClick={() =>
                        void run(
                          `rename-${row.id}`,
                          async () => {
                            await apiFetch(
                              `/api/v1/pastoral/templates/${row.id}`,
                              {
                                method: 'PATCH',
                                json: { name: renameValue.trim() },
                              },
                            );
                            setRenameId(null);
                            void load();
                          },
                          {
                            success: tp('templateRenamed'),
                            failure: tp('templateRenameFailed'),
                          },
                        )
                      }
                    >
                      {tp('templateSaveName')}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setRenameId(row.id);
                        setRenameValue(row.name);
                      }}
                    >
                      {tp('templateRename')}
                    </Button>
                  )}
                  {canPublish && !row.archivedAt ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      loading={busyKey === `arch-${row.id}`}
                      onClick={() =>
                        void run(
                          `arch-${row.id}`,
                          async () => {
                            await apiFetch(
                              `/api/v1/pastoral/templates/${row.id}`,
                              {
                                method: 'PATCH',
                                json: { archived: true },
                              },
                            );
                            void load();
                          },
                          {
                            success: tp('templateArchived'),
                            failure: tp('templateArchiveFailed'),
                          },
                        )
                      }
                    >
                      {tp('templateArchive')}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </ListState>
      )}

      {error ? null : (
        <p className="mt-4 px-1 text-xs text-muted-foreground">
          {tp('templatesHint')}
        </p>
      )}
    </section>
  );
}
