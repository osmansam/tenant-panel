import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Input, PageHeader, PageShell, Section, SectionHeader, WorkspaceDialog } from '../components/ui';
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
  if ((linkedTenant && linkedTenant !== user?.tenantId) || (linkedProject && linkedProject !== user?.projectId)) return <PageShell><PageHeader title={t('Domains')} /><p role='alert' className='py-6'>Select the linked project from Projects before managing its domains.</p><Link to='/projects'>Choose project</Link></PageShell>;
  if (!isInProject || !currentProject || !user?.tenantId || !user.projectId || user.roleScope !== 'project' || !user.tenantSlug || !user.projectSlug || currentProject.id !== user.projectId || !hasManagementPermission(user.roles, 'project.domains.read')) return <PageShell><PageHeader title={t('Domains')} /><p role='alert' className='py-6'>Open a project with domain read access to view its addresses.</p><Link to='/projects'>Choose project</Link></PageShell>;
  const scope = { tenantId: user.tenantId, projectId: user.projectId, tenantSlug: user.tenantSlug, projectSlug: user.projectSlug };
  return <DomainWorkspace key={managementWorkspaceKey()} scope={scope} name={currentProject.name} canManage={hasManagementPermission(user.roles, 'project.domains.manage')} />;
}
function DomainWorkspace({ scope, name, canManage }: { scope: DomainScope; name: string; canManage: boolean }) {
  const [page, setPage] = useState(1);
  const query = useProjectDomains(scope, page);
  const add = useAddProjectDomain(scope), verify = useVerifyProjectDomain(scope), primary = useMakePrimaryProjectDomain(scope), remove = useRemoveProjectDomain(scope);
  const [hostname, setHostname] = useState(''), [notice, setNotice] = useState(''), [error, setError] = useState('');
  const [removing, setRemoving] = useState<ProjectDomain | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const busy = add.isPending || verify.isPending || primary.isPending || remove.isPending;
  async function run(action: 'add' | 'verify' | 'primary' | 'remove', value: string) {
    setError(''); setNotice('');
    try {
      await ({ add, verify, primary, remove })[action].mutateAsync(value);
      if (!alive.current) return;
      setNotice(action === 'primary' ? 'Primary address updated.' : 'Request queued. Automatic checks continue on the server; this page will update when the operation completes.');
      if (action === 'add') setHostname('');
      if (action === 'remove') setRemoving(null);
    } catch (e) { if (alive.current) setError(domainErrorMessage(e)); }
  }
  const data = query.data;
  const total = data?.total, limit = data?.limit;
  useEffect(() => {
    if (total !== undefined && limit && limit > 0) setPage(current => Math.min(current, Math.max(1, Math.ceil(total / limit))));
  }, [total, limit]);
  return <PageShell width='wide'>
    <PageHeader title='Domains' description={`Website addresses for ${name}.`} actions={<Button variant='outline' disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh</Button>} />
    {!canManage && <p className='mt-5 text-sm text-ui-muted'>Read-only access. A Project Admin can add, verify, or remove domains.</p>}
    {query.isPending && <p role='status' className='py-6'>Loading domains…</p>}
    {query.isError && <p role='alert' className='py-6 text-ui-danger'>{domainErrorMessage(query.error)}</p>}
    {error && <p role='alert' className='mt-5 rounded-ui-lg border border-ui-border p-4 text-ui-danger'>{error}</p>}
    {notice && <p role='status' className='mt-5 rounded-ui-lg border border-ui-border p-4'>{notice}</p>}
    {data && <>
      <Section><SectionHeader title='Project addresses' /><p className='break-all font-medium'>{data.platformHostname || 'Platform address unavailable'}</p><p className='mt-2 text-sm text-ui-muted'>{data.total} of {data.allowance.projectLimit} project domains used · Tenant allowance: {data.allowance.tenantLimit}</p></Section>
      {canManage && <Section surface='outlined' aria-labelledby='add-domain-heading'><SectionHeader id='add-domain-heading' title='Add a custom domain' description='Enter the exact hostname you own, then add the DNS records shown below. Ownership and hosting readiness are checked automatically.' /><form className='flex flex-wrap items-end gap-3' onSubmit={e => { e.preventDefault(); if (hostname.trim()) void run('add', hostname.trim()); }}><div className='min-w-0 flex-1'><label className='mb-2 block text-sm font-medium' htmlFor='domain-hostname'>Domain hostname</label><Input id='domain-hostname' className='w-full' value={hostname} onChange={e => setHostname(e.target.value)} placeholder='www.example.com' autoComplete='off' autoCapitalize='none' spellCheck={false} required disabled={busy} /></div><Button type='submit' disabled={busy || !hostname.trim() || data.total >= data.allowance.projectLimit}>Add domain</Button></form><p className='mt-3 text-sm text-ui-muted'>Add example.com and www.example.com separately when you use both.</p></Section>}
      <div className='mt-6 space-y-4'>
        {!data.items.length && <Section surface='outlined'><SectionHeader title='No custom domains yet' description='Your platform address remains available. Add a hostname to connect your own address.' /></Section>}
        {data.items.map(domain => {
          const quarantined = ['quarantined', 'reconciling'].includes(domain.operationState);
          const pending = ['queued', 'in_flight'].includes(domain.operationState);
          const paused = domain.status === 'pending' && !pending && !quarantined && !domain.nextCheckAt;
          const records = [domain.challenge, ...(domain.dnsRecords || [])].filter((r, i, all) => r?.type && all.findIndex(v => v?.type === r.type && v?.name === r.name && v?.value === r.value) === i);
          return <Section key={domain.id} surface='outlined' aria-label={domain.hostname}>
            <div className='flex flex-wrap items-start justify-between gap-4'><div><h2 className='break-all text-lg font-semibold'>{domain.hostname}</h2><div className='mt-2 flex gap-2'><Badge variant={domain.status === 'active' ? 'success' : 'info'}>{domain.status === 'active' ? 'Active' : domain.status === 'removing' ? 'Removing' : domain.status === 'failed' ? 'Needs attention' : 'Pending DNS'}</Badge>{domain.isPrimary && <Badge>Primary</Badge>}</div></div>
              {canManage && !quarantined && <div className='flex flex-wrap gap-2'>{domain.status !== 'removing' && <Button variant='outline' disabled={busy || domain.operationState === 'in_flight'} onClick={() => void run('verify', domain.id)} aria-label={`Check DNS for ${domain.hostname}`}>Check DNS</Button>}{domain.status === 'active' && !domain.isPrimary && <Button variant='outline' disabled={busy} onClick={() => void run('primary', domain.id)}>Make primary</Button>}<Button variant='outline' disabled={busy || domain.status === 'removing' && domain.operationState !== 'failed'} onClick={() => setRemoving(domain)}>{domain.status === 'removing' ? 'Retry removal' : 'Remove'}</Button></div>}
            </div>
            {quarantined ? <p className='mt-4 text-sm text-ui-danger'>This domain needs support reconciliation. Its hostname stays reserved until the earlier provider operation is resolved.</p> : paused ? <p className='mt-4 text-sm text-ui-muted'>Automatic verification is paused. Check DNS to request another check.{domain.ownershipStatus?.status !== 'ready' && ' The original reservation deadline still applies.'}</p> : pending && <p className='mt-4 text-sm text-ui-muted'>Automatic checks continue on the server. You can close this page.</p>}
            {domain.error && <p className='mt-3 text-sm text-ui-danger'>{domain.error}</p>}
            <dl className='my-5 grid gap-4 sm:grid-cols-3 lg:grid-cols-5'>{readiness.map(([label, key]) => <div key={key}><dt className='text-sm font-medium'>{label}</dt><dd className='mt-1 text-sm capitalize text-ui-muted'>{domain[key]?.status || 'unknown'}</dd><dd className='mt-1 text-xs text-ui-muted'>{date(domain[key]?.checkedAt)}</dd></div>)}</dl>
            <p className='text-xs text-ui-muted'>Last check: {date(domain.lastCheckedAt)}{domain.nextCheckAt && ` · Next check: ${date(domain.nextCheckAt)}`}{domain.nextAttemptAt && ` · Next attempt: ${date(domain.nextAttemptAt)}`}</p>
            {domain.ownershipStatus?.status !== 'ready' && <p className='mt-2 text-xs text-ui-muted'>Reservation expires: {date(domain.reservationExpiresAt)} · Automatic verification deadline: {date(domain.autoCheckDeadline)}</p>}
            {records.length > 0 && <div className='mt-5 overflow-x-auto rounded-ui-lg border border-ui-border'><table className='w-full text-left text-sm'><caption className='p-3 text-left font-medium'>DNS records for {domain.hostname}</caption><thead className='bg-ui-surface-subtle'><tr>{['Type', 'Name', 'Value'].map(label => <th className='p-3' scope='col' key={label}>{label}</th>)}</tr></thead><tbody>{records.map((r, i) => <tr className='border-t border-ui-border font-mono text-xs' key={i}><td className='p-3'>{r.type}</td><td className='p-3'>{r.name}</td><td className='break-all p-3'>{r.value}</td></tr>)}</tbody></table></div>}
          </Section>;
        })}
      </div>
      {data.total > data.limit && <div className='mt-5 flex items-center gap-3'><Button variant='outline' disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button><span>Page {page}</span><Button variant='outline' disabled={page * data.limit >= data.total} onClick={() => setPage(p => p + 1)}>Next</Button></div>}
    </>}
    <WorkspaceDialog open={Boolean(removing)} onClose={() => { if (!busy) setRemoving(null); }} title='Remove domain' description={`Disconnect ${removing?.hostname || 'this domain'}? Routing through this address stops when the removal request is accepted.`} footer={<><Button variant='outline' disabled={busy} onClick={() => setRemoving(null)}>Cancel</Button><Button variant='destructive' disabled={busy} onClick={() => { if (removing) void run('remove', removing.id); }}>Confirm removal</Button></>}><p>DNS records at your registrar are managed separately. Hosting cleanup continues on the server.</p></WorkspaceDialog>
  </PageShell>;
}
