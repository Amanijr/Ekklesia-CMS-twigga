'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { apiFetch } from '@/app/_ekklesia/session';
import {
  Button,
  Field,
  FilePickerButton,
  Input,
  PageHeader,
  Panel,
  Select,
  StatusPill,
  Tab,
  TabList,
  Table,
  TableWrap,
  Tabs,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Textarea,
  useObjectUrls,
} from '@/app/_ekklesia/ui';
import type { Fund, OrganisationalUnit } from '../../_lib/api-types';
import { FormDialog, ListState } from '../../_components/kit';
import { toMinorUnits } from '../../_lib/errors';
import { formatDate, formatMoney, titleCase } from '../../_lib/format';
import { useApiList } from '../../_lib/use-api-list';
import type { Project } from './project-types';

const FILTERS = ['active', 'draft', 'pending_approval', 'closed'] as const;

export function ProjectsClient(): React.ReactElement {
  const t = useTranslations('AdminPages');
  const tp = useTranslations('AdminProjects');
  const tc = useTranslations('Common');
  const router = useRouter();
  const [status, setStatus] = useState<(typeof FILTERS)[number]>('active');
  const projects = useApiList<Project>(`/api/v1/projects?status=${status}&limit=100`);
  const funds = useApiList<Fund>('/api/v1/funds');
  const units = useApiList<OrganisationalUnit>('/api/v1/organisational-units?limit=100');
  const [creating, setCreating] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t('projects')}
        lede={t('projectsLede')}
        actions={
          <Button iconLeft="plus" onClick={() => setCreating(true)}>
            {tp('newProject')}
          </Button>
        }
      />

      <Tabs value={status} onValueChange={(v) => setStatus(v as (typeof FILTERS)[number])}>
        <TabList aria-label={tp('projectStatusAria')}>
          {FILTERS.map((f) => (
            <Tab key={f} value={f}>
              {titleCase(f)}
            </Tab>
          ))}
        </TabList>
      </Tabs>

      <Panel
        title={tp('statusProjects', { status: titleCase(status) })}
        subtitle={
          projects.loading
            ? tc('loading')
            : tc('shownCount', { count: projects.items.length })
        }
        flush
      >
        <ListState
          loading={projects.loading}
          error={projects.error}
          forbidden={projects.forbidden}
          isEmpty={projects.items.length === 0}
          onRetry={() => void projects.reload()}
          empty={{
            icon: 'briefcase',
            title: tp('noStatusProjects', { status }),
            description:
              status === 'active' ? tp('startProjectBody') : undefined,
          }}
        >
          <TableWrap>
            <Table>
              <THead>
                <TR noHover>
                  <TH>{tp('project')}</TH>
                  <TH>{tp('runs')}</TH>
                  <TH className="text-right">{tp('goal')}</TH>
                  <TH>{tp('status')}</TH>
                </TR>
              </THead>
              <TBody>
                {projects.items.map((p) => (
                  <TR key={p.id}>
                    <TD>
                      <Link
                        href={`/admin/projects/${p.id}`}
                        className="font-medium text-foreground hover:underline"
                      >
                        {p.name}
                      </Link>
                      {p.description ? (
                        <div className="line-clamp-1 text-xs text-muted-foreground">
                          {p.description}
                        </div>
                      ) : null}
                    </TD>
                    <TD className="text-sm text-muted-foreground">
                      {p.startsOn ? formatDate(p.startsOn) : tp('openStart')}
                      {' – '}
                      {p.endsOn ? formatDate(p.endsOn) : tp('ongoing')}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {p.targetAmountMinor
                        ? formatMoney(p.targetAmountMinor, p.currency)
                        : tp('emDash')}
                    </TD>
                    <TD>
                      <StatusPill tone={p.status === 'active' ? 'success' : 'neutral'}>
                        {titleCase(p.status)}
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
        <CreateProjectDialog
          funds={funds.items}
          units={units.items}
          onClose={() => setCreating(false)}
          onCreated={(p) => router.push(`/admin/projects/${p.id}`)}
        />
      ) : null}
    </div>
  );
}

function CreateProjectDialog({
  funds,
  units,
  onClose,
  onCreated,
}: {
  funds: Fund[];
  units: OrganisationalUnit[];
  onClose: () => void;
  onCreated: (p: Project) => void;
}): React.ReactElement {
  const tp = useTranslations('AdminProjects');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [policy, setPolicy] = useState<'voluntary' | 'voluntary_commitment'>('voluntary');
  const [target, setTarget] = useState('');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [fundId, setFundId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const mediaPreviewUrls = useObjectUrls(mediaFiles);

  return (
    <FormDialog
      title={tp('newProjectTitle')}
      submitLabel={tp('createProject')}
      onClose={onClose}
      validate={() => {
        const e: Record<string, string> = {};
        if (!name.trim()) e.name = tp('enterName');
        if (code.trim() && !/^[A-Z0-9_-]+$/.test(code.trim())) e.code = tp('codeInvalid');
        if (target.trim() && toMinorUnits(target) === null)
          e.targetAmountMinor = tp('enterGoal');
        if (startsOn && endsOn && endsOn < startsOn) e.endsOn = tp('endAfterStart');
        if (mediaFiles.length > 12) e.mediaIds = tp('mediaMax');
        return e;
      }}
      onSubmit={async () => {
        const mediaIds: string[] = [];
        for (const file of mediaFiles) {
          const form = new FormData();
          form.append('file', file);
          form.append('kind', 'project_image');
          const uploaded = await apiFetch<{ id: string }>('/api/v1/media/uploads', {
            method: 'POST',
            body: form,
          });
          mediaIds.push(uploaded.id);
        }
        const created = await apiFetch<Project>('/api/v1/projects', {
          method: 'POST',
          json: {
            name: name.trim(),
            contributionPolicy: policy,
            ...(code.trim() ? { code: code.trim().toUpperCase() } : {}),
            ...(description.trim() ? { description: description.trim() } : {}),
            ...(target.trim() ? { targetAmountMinor: toMinorUnits(target) } : {}),
            ...(startsOn ? { startsOn } : {}),
            ...(endsOn ? { endsOn } : {}),
            ...(fundId ? { fundId } : {}),
            ...(unitId ? { organisationalUnitId: unitId } : {}),
            ...(mediaIds.length ? { mediaIds } : {}),
          },
        });
        onCreated(created);
      }}
    >
      {(errors) => (
        <>
          <Field label={tp('name')} required error={errors.name}>
            <Input
              data-autofocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tp('namePlaceholder')}
              maxLength={200}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tp('code')} hint={tp('codeHint')} error={errors.code}>
              <Input
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={tp('codePlaceholder')}
                maxLength={50}
              />
            </Field>
            <Field label={tp('contributionPolicy')} error={errors.contributionPolicy}>
              <Select
                value={policy}
                onChange={(e) =>
                  setPolicy(e.target.value as 'voluntary' | 'voluntary_commitment')
                }
              >
                <option value="voluntary">{tp('policyVoluntary')}</option>
                <option value="voluntary_commitment">{tp('policyCommitment')}</option>
              </Select>
            </Field>
          </div>
          <Field label={tp('description')} error={errors.description}>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={5000}
            />
          </Field>
          <Field
            label={tp('projectPhotos')}
            hint={tp('projectPhotosHint')}
            error={errors.mediaIds}
          >
            <div className="flex flex-col gap-3">
              <FilePickerButton
                multiple
                disabled={mediaFiles.length >= 12}
                onFiles={(files) =>
                  setMediaFiles((prev) => [...prev, ...files].slice(0, 12))
                }
              />
              {mediaFiles.length > 0 ? (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {mediaFiles.map((file, index) => {
                    const src = mediaPreviewUrls[index];
                    return (
                      <li
                        key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                        className="relative overflow-hidden rounded-lg border border-border bg-surface-muted"
                      >
                        {src ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={src}
                            alt={file.name}
                            className="aspect-[4/3] w-full object-cover"
                          />
                        ) : (
                          <div className="aspect-[4/3] w-full" />
                        )}
                        <button
                          type="button"
                          className="absolute right-1 top-1 rounded-md bg-surface/90 px-2 py-0.5 text-[11px] font-medium text-foreground"
                          onClick={() =>
                            setMediaFiles((prev) =>
                              prev.filter((_, i) => i !== index),
                            )
                          }
                        >
                          {tp('removePhoto')}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="flex aspect-[16/7] w-full items-center justify-center rounded-md border border-dashed border-border bg-surface-muted px-3 text-center text-xs text-muted-foreground">
                  {tp('photoPreviewHint')}
                </div>
              )}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label={tp('goalTzs')} hint={tp('optional')} error={errors.targetAmountMinor}>
              <Input inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
            </Field>
            <Field label={tp('starts')} error={errors.startsOn}>
              <Input type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
            </Field>
            <Field label={tp('ends')} error={errors.endsOn}>
              <Input type="date" value={endsOn} onChange={(e) => setEndsOn(e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tp('fund')} hint={tp('fundHint')} error={errors.fundId}>
              <Select value={fundId} onChange={(e) => setFundId(e.target.value)}>
                <option value="">{tp('none')}</option>
                {funds.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={tp('ministryUnit')} error={errors.organisationalUnitId}>
              <Select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                <option value="">{tp('churchWide')}</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </>
      )}
    </FormDialog>
  );
}
