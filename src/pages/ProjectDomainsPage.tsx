import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Input, PageHeader, PageShell, Section, SectionHeader, WorkspaceDialog, EmptyState, ResourceLoading, Select } from '../components/ui';
import { useCurrentProject } from '../hooks/useCurrentProject';
import { useUserContext } from '../context/User.context';
import { hasManagementPermission } from '../utils/managementPermissions';
import { managementWorkspaceKey } from '../utils/managementSession';
import { domainErrorMessage, useAddProjectDomain, useMakePrimaryProjectDomain, useProjectDomains, useRemoveProjectDomain, useVerifyProjectDomain } from '../utils/api/domains';
import type { DomainScope, ProjectDomain } from '../types/domains';

const date = (value?: string) => value && Date.parse(value) > 0 ? new Date(value).toLocaleString() : 'Not checked yet';
const readiness = [['Ownership', 'ownershipStatus'], ['Provider verification', 'providerOwnershipStatus'], ['DNS', 'dnsStatus'], ['TLS', 'tlsStatus'], ['Routing', 'routingStatus']] as const;
export default function ProjectDomainsPage() {
  const { currentProject, isInProject } = useCurrentProject();
  const { user } = useUserContext();
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const linkedTenant = params.get('tenantId'), linkedProject = params.get('projectId');
  if ((linkedTenant && linkedTenant !== user?.tenantId) || (linkedProject && linkedProject !== user?.projectId)) return <PageShell>
    <PageHeader title={t('Domains')} />
    <p role='alert' className='py-6'>Select the linked project from Projects before managing its domains.</p>
    <Link to='/projects'>Choose project</Link>
  </PageShell>;
  if (!isInProject || !currentProject || !user?.tenantId || !user.projectId || user.roleScope !== 'project' || !user.tenantSlug || !user.projectSlug || currentProject.id !== user.projectId || !hasManagementPermission(user.roles, 'project.domains.read')) return <PageShell>
    <PageHeader title={t('Domains')} />
    <p role='alert' className='py-6'>Open a project with domain read access to view its addresses.</p>
    <Link to='/projects'>Choose project</Link>
  </PageShell>;
  const scope = { tenantId: user.tenantId, projectId: user.projectId, tenantSlug: user.tenantSlug, projectSlug: user.projectSlug };
  return <DomainWorkspace key={managementWorkspaceKey()} scope={scope} name={currentProject.name} canManage={hasManagementPermission(user.roles, 'project.domains.manage')} />;
}
function DomainWorkspace({ scope, name, canManage }: { scope: DomainScope; name: string; canManage: boolean }) {
  const [page, setPage] = useState(1);
  const [params, setParams] = useSearchParams();
  const query = useProjectDomains(scope, page);
  const add = useAddProjectDomain(scope), verify = useVerifyProjectDomain(scope), primary = useMakePrimaryProjectDomain(scope), remove = useRemoveProjectDomain(scope);
  const [hostname, setHostname] = useState(''), [notice, setNotice] = useState(''), [error, setError] = useState('');
  const [search, setSearch] = useState(''), [status, setStatus] = useState('all'), [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<ProjectDomain | null>(null);
  const hostnameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (adding) hostnameRef.current?.focus(); }, [adding]);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const busy = add.isPending || verify.isPending || primary.isPending || remove.isPending;
  async function run(action: 'add' | 'verify' | 'primary' | 'remove', value: string) {
    setError(''); setNotice('');
    try {
      await ({ add, verify, primary, remove })[action].mutateAsync(value);
      if (!alive.current) return;
      setNotice(action === 'primary' ? 'Primary address updated.' : 'Request queued. Automatic checks continue on the server; this page will update when the operation completes.');
      if (action === 'add') { setHostname(''); setAdding(false); }
      if (action === 'remove') setRemoving(null);
    } catch (e) { if (alive.current) setError(domainErrorMessage(e)); }
  }
  const data = query.data;
  const total = data?.total, limit = data?.limit;
  useEffect(() => { if (total !== undefined && limit && limit > 0) setPage(current => Math.min(current, Math.max(1, Math.ceil(total / limit)))); }, [total, limit]);
  const requested = params.get('domain');
  const selected = requested ? data?.items.find(domain => domain.id === requested) : data?.items[0];
  const visible = data?.items.filter(domain => domain.hostname.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) && (status === 'all' || domain.status === status)) || [];
  const selectDomain = (id?: string) => setParams(previous => { const next = new URLSearchParams(previous); if (id) next.set('domain', id); else next.delete('domain'); return next; });
  const changePage = (next: number) => { setPage(next); selectDomain(); };
  return <PageShell width="wide">
    <PageHeader title="Domains" description={`Connect and inspect website addresses for ${name}.`} context={!canManage ? <Badge>Read-only access</Badge> : undefined} actions={<div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh</Button>{canManage && data && <Button aria-expanded={adding} aria-controls="domain-create" disabled={busy || data.total >= data.allowance.projectLimit} onClick={() => setAdding(value => !value)}>Add custom domain</Button>}</div>} />
    {!canManage && <p className="mt-4 text-sm text-ui-muted">Read-only access. A Project Admin can add, verify, or remove domains.</p>}
    {query.isPending && <ResourceLoading label="Loading domains…" />}
    {query.isError && <EmptyState role="alert" title="Domains could not be loaded" description={domainErrorMessage(query.error)} action={<Button variant="outline" onClick={() => void query.refetch()}>Try again</Button>} />}
    {error && <p role="alert" className="mt-5 rounded-ui-md border border-ui-danger/30 bg-ui-danger-subtle p-4 text-sm text-ui-danger">{error}</p>}
    {notice && <p role="status" className="mt-5 rounded-ui-md border border-ui-border bg-ui-surface p-4 text-sm">{notice}</p>}
    {data && <>
      {adding && canManage && <Section id="domain-create" surface="outlined" className="mt-5">
        <SectionHeader title="Add a custom domain" description="Enter the hostname you own. After adding it, use the DNS instructions in the inspection panel to verify ownership." />
        <form className="flex flex-wrap items-end gap-3" onSubmit={event => { event.preventDefault(); if (hostname.trim() && !busy) void run('add', hostname.trim()); }}>
          <div className="min-w-0 flex-1">
            <label className="mb-2 block text-sm font-medium" htmlFor="domain-hostname">Domain hostname</label>
            <Input ref={hostnameRef} id="domain-hostname" className="w-full" value={hostname} onChange={event => setHostname(event.target.value)} placeholder="www.example.com" autoComplete="off" autoCapitalize="none" spellCheck={false} required disabled={busy} />
          </div>
          <Button type="button" variant="outline" disabled={busy} onClick={() => setAdding(false)}>Cancel</Button>
          <Button type="submit" disabled={busy || !hostname.trim() || data.total >= data.allowance.projectLimit}>Add domain</Button>
        </form>
        <p className="mt-3 text-xs text-ui-muted">Add example.com and www.example.com separately when you use both.</p>
      </Section>}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-5" aria-label="Domain directory">
          <div className="border-b border-ui-border pb-4">
            <p className="text-xs font-medium text-ui-muted">Platform address</p>
            <p className="mt-1 break-all text-sm font-medium">{data.platformHostname || 'Platform address unavailable'}</p>
            <p className="mt-2 text-xs leading-5 text-ui-muted">{data.total} of {data.allowance.projectLimit} project domains used · Tenant allowance: {data.allowance.tenantLimit}</p>
          </div>
          <div className="space-y-2">
            <Input type="search" aria-label="Filter domains on this page" placeholder="Find a domain…" value={search} onChange={event => setSearch(event.target.value)} />
            <Select aria-label="Domain status" value={status} onChange={event => setStatus(event.target.value)} searchable={false}>
              <option value="all">All statuses</option>
              <option value="pending">Pending DNS</option>
              <option value="active">Active</option>
              <option value="failed">Needs attention</option>
              <option value="removing">Removing</option>
            </Select>
          </div>
          <nav aria-label="Custom domains" className="space-y-1">{visible.map(domain => <button type="button" key={domain.id} aria-current={selected?.id === domain.id ? 'page' : undefined} onClick={() => selectDomain(domain.id)} className={`ui-focus-ring w-full rounded-ui-md border px-3 py-3 text-left ${selected?.id === domain.id ? 'border-ui-border bg-ui-surface shadow-ui-sm' : 'border-transparent hover:bg-ui-surface-subtle'}`}>
            <span className="block break-all text-sm font-medium">{domain.hostname}</span>
            <span className="mt-1 flex items-center gap-2 text-xs text-ui-muted">
              <span className={`size-1.5 rounded-full ${domain.status === 'active' ? 'bg-ui-success' : domain.status === 'failed' ? 'bg-ui-danger' : 'bg-ui-warning'}`} aria-hidden="true" />{domain.status === 'active' ? 'Active' : domain.status === 'failed' ? 'Needs attention' : domain.status === 'removing' ? 'Removing' : 'Pending DNS'}{domain.isPrimary && <span>· Primary</span>}</span>
          </button>)}</nav>
          {!visible.length && data.items.length > 0 && <div className="space-y-2 text-xs text-ui-muted">
            <p>No domains match these filters.</p>
            <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setStatus('all'); }}>Clear filters</Button>
          </div>}
          {data.total > data.limit && <nav aria-label="Domain pages" className="space-y-3 border-t border-ui-border pt-4">
            <p className="text-xs text-ui-muted">Filters apply to this page. Page {page} of {Math.max(1, Math.ceil(data.total / data.limit))}</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page === 1} onClick={() => changePage(page - 1)}>Previous</Button>
              <Button variant="outline" size="sm" disabled={page * data.limit >= data.total} onClick={() => changePage(page + 1)}>Next</Button>
            </div>
          </nav>}
        </aside>
        <div className="min-w-0">{!data.items.length ? <EmptyState title="No custom domains yet" description="Your platform address remains available. Add a hostname to connect your own address." action={canManage ? <Button onClick={() => setAdding(true)}>Add custom domain</Button> : undefined} /> : !selected ? <EmptyState title="Choose a domain to inspect" description="The linked domain may have been removed or may be on another page. Choose an address from the directory." /> : <DomainInspection domain={selected} canManage={canManage} busy={busy} run={run} onRemove={() => setRemoving(selected)} />}</div>
      </div>
    </>}
    <WorkspaceDialog open={Boolean(removing)} onClose={() => { if (!busy) setRemoving(null); }} title="Remove domain" description={`Disconnect ${removing?.hostname || 'this domain'}? Routing through this address stops when the removal request is accepted.`} footer={<>
      <Button variant="outline" disabled={busy} onClick={() => setRemoving(null)}>Cancel</Button>
      <Button variant="destructive" disabled={busy} onClick={() => { if (removing) void run('remove', removing.id); }}>Confirm removal</Button>
    </>}>
      <p>DNS records at your registrar are managed separately. Hosting cleanup continues on the server.</p>
    </WorkspaceDialog>
  </PageShell>;
}
function DomainInspection({ domain, canManage, busy, run, onRemove }: { domain: ProjectDomain; canManage: boolean; busy: boolean; run: (action: 'add' | 'verify' | 'primary' | 'remove', value: string) => Promise<void>; onRemove: () => void }) {
  const quarantined = ['quarantined', 'reconciling'].includes(domain.operationState);
  const pending = ['queued', 'in_flight'].includes(domain.operationState);
  const paused = domain.status === 'pending' && !pending && !quarantined && !domain.nextCheckAt;
  const records = [domain.challenge, ...(domain.dnsRecords || [])].filter((record, index, all) => record?.type && all.findIndex(value => value?.type === record.type && value?.name === record.name && value?.value === record.value) === index);
  return <Section surface="outlined" className="pt-5" aria-label={domain.hostname}>
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <p className="mb-2 text-xs font-medium text-ui-muted">Domain inspection</p>
        <h2 className="break-all text-xl font-semibold">{domain.hostname}</h2>
        <div className="mt-2 flex gap-2">
          <Badge variant={domain.status === 'active' ? 'success' : domain.status === 'failed' ? 'danger' : 'info'}>{domain.status === 'active' ? 'Active' : domain.status === 'removing' ? 'Removing' : domain.status === 'failed' ? 'Needs attention' : 'Pending DNS'}</Badge>{domain.isPrimary && <Badge>Primary</Badge>}</div>
      </div>{canManage && !quarantined && <div className="flex flex-wrap gap-2">{domain.status !== 'removing' && <Button size="sm" variant="outline" disabled={busy || domain.operationState === 'in_flight'} onClick={() => void run('verify', domain.id)} aria-label={`Check DNS for ${domain.hostname}`}>Check DNS</Button>}{domain.status === 'active' && !domain.isPrimary && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('primary', domain.id)}>Make primary</Button>}<Button size="sm" variant="ghost" disabled={busy || domain.status === 'removing' && domain.operationState !== 'failed'} onClick={onRemove}>{domain.status === 'removing' ? 'Retry removal' : 'Remove'}</Button>
      </div>}</div>
    {quarantined ? <p className="mt-4 text-sm text-ui-danger">This domain needs support reconciliation. Its hostname stays reserved until the earlier provider operation is resolved.</p> : paused ? <p className="mt-4 text-sm text-ui-muted">Automatic verification is paused. Check DNS to request another check.{domain.ownershipStatus?.status !== 'ready' && ' The original reservation deadline still applies.'}</p> : pending && <p className="mt-4 text-sm text-ui-muted">Automatic checks continue on the server. You can close this page.</p>}
    {domain.error && <p role="alert" className="mt-3 text-sm text-ui-danger">{domain.error}</p>}
    <dl className="my-6 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">{readiness.map(([label, key]) => <div key={key} className="rounded-ui-md border border-ui-border p-3">
      <dt className="text-xs font-medium">{label}</dt>
      <dd className="mt-2">
        <Badge variant={domain[key]?.status === 'ready' ? 'success' : domain[key]?.status === 'error' ? 'danger' : 'neutral'}>{domain[key]?.status || 'unknown'}</Badge>
      </dd>
      <dd className="mt-2 text-[11px] leading-4 text-ui-muted">{date(domain[key]?.checkedAt)}</dd>
    </div>)}</dl>
    <div className="space-y-2 border-y border-ui-border py-3 text-xs leading-5 text-ui-muted">
      <p>Last check: {date(domain.lastCheckedAt)}{domain.nextCheckAt && ` · Next check: ${date(domain.nextCheckAt)}`}{domain.nextAttemptAt && ` · Next attempt: ${date(domain.nextAttemptAt)}`}</p>{domain.ownershipStatus?.status !== 'ready' && <p>Reservation expires: {date(domain.reservationExpiresAt)} · Automatic verification deadline: {date(domain.autoCheckDeadline)}</p>}</div>
    {records.length > 0 && <details className="mt-5" open={domain.status !== 'active'}>
      <summary className="ui-focus-ring cursor-pointer text-sm font-semibold">DNS records for {domain.hostname}</summary>
      <p className="mt-2 text-xs leading-5 text-ui-muted">Add these records with your DNS provider, then choose Check DNS. Changes may take time to propagate.</p>
      <div className="mt-3 overflow-x-auto rounded-ui-md border border-ui-border">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">DNS records for {domain.hostname}</caption>
          <thead className="bg-ui-surface-subtle">
            <tr>{['Type', 'Name', 'Value'].map(label => <th scope="col" key={label} className="p-3 text-xs font-medium">{label}</th>)}</tr>
          </thead>
          <tbody>{records.map((record, i) => <tr key={i} className="border-t border-ui-border font-mono text-xs">
            <td className="p-3">{record.type}</td>
            <td className="break-all p-3">{record.name}</td>
            <td className="break-all p-3">{record.value}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </details>}
  </Section>;
}
