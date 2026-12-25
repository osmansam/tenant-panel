import { useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { FiArrowLeft, FiDatabase, FiSearch } from 'react-icons/fi';
import { Badge, Button, EmptyState, Input, PageHeader, ResourceLoading } from '../components/ui';
import { ContainerDetailsModal, type ContainerDialogSection } from '../components/panelComponents/Modals/ContainerDetailsModal';
import { useCurrentProject } from '../hooks/useCurrentProject';
import { useUserContext } from '../context/User.context';
import { useContainersQuery } from '../utils/api/container';
import { hasManagementPermission } from '../utils/managementPermissions';
const sections = new Set(['structured', 'api', 'pipelines', 'workflows', 'apis', 'permissions', 'routes', 'json']);

/** Guard before mounting the query/editor: tenant roles do not imply project access. */
export default function CollectionWorkspace() {
  const { currentProject, isInProject } = useCurrentProject();
  const { user } = useUserContext();
  const { t } = useTranslation();
  if (!isInProject || !currentProject) return <Navigate to="/projects" replace />;
  if (!hasManagementPermission(user?.roles, 'project.config.read')) return <div className="p-8" role="alert">{t('Collection access required')}</div>;
  return <CollectionResource key={`${user?.tenantId}/${currentProject.id}/${user?.projectId}/${JSON.stringify(user?.roles)}`} />;
}
function CollectionResource() {
  const { t } = useTranslation();
  const { collectionId } = useParams();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const query = useContainersQuery();
  const { currentProject } = useCurrentProject();
  const { user } = useUserContext();
  const readOnly = !hasManagementPermission(user?.roles, "project.schema.write");
  const selected = query.data.find(item => item.id === collectionId);
  const requested = params.get('section') || 'structured';
  const section = (sections.has(requested) ? requested : 'structured') as ContainerDialogSection;
  const onSectionChange = (next: ContainerDialogSection) => setParams(previous => { const nextParams = new URLSearchParams(previous); nextParams.set('section', next); return nextParams; });
  const filtered = query.data.filter(item => `${item.schemaName} ${item.collectionName || ''}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  return <div className="collection-workspace">
    <aside className="collection-workspace__rail" aria-label={t('Collection switcher')}>
      <Link to="/collections" className="ui-focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-ui-sm px-2 py-1.5 text-xs font-medium text-ui-muted transition-colors hover:bg-ui-surface hover:text-ui-foreground">
        <FiArrowLeft aria-hidden="true" />{t('All collections')}</Link>
      <span className="hidden h-4 w-px shrink-0 bg-ui-border sm:block" aria-hidden="true" />
      <nav className="collection-workspace__resources" aria-label={t('Project collections')}>
        {filtered.map(item => <Link key={item.id} to={`/collections/${encodeURIComponent(item.id)}?section=${section}`} aria-current={selected?.id === item.id ? 'page' : undefined} className="collection-workspace__resource ui-focus-ring">
          <FiDatabase aria-hidden="true" size={13} />
          <span className="max-w-[160px] truncate">{item.schemaName}</span>
        </Link>)}
        {search && filtered.length === 0 && <p role="status" className="px-2 py-1 text-xs text-ui-muted">{t('No matching collections')}</p>}
      </nav>
      <div className="flex shrink-0 items-center gap-2">
        <div className="relative w-44">
          <FiSearch className="pointer-events-none absolute left-2.5 top-2 text-ui-muted" size={13} aria-hidden="true" />
          <Input type="search" aria-label={t('Find a collection')} value={search} onChange={e => setSearch(e.target.value)} placeholder={t('Find a collection')} className="h-8 pl-7 text-xs" />
        </div>
        <span className="hidden rounded-full border border-ui-border bg-ui-surface px-2 py-0.5 text-[11px] font-medium text-ui-muted md:inline-block" title={currentProject?.name}>
          {query.isLoading || query.error ? '—' : query.data.length}
        </span>
      </div>
    </aside>
    <div className="min-w-0 flex-1">
      {query.isLoading ? <ResourceLoading label={t('Loading collection')} /> : query.error ? <EmptyState role="alert" title={t('Collection could not be loaded')} description={t('Your configuration has not been changed. Check your connection and retry.')} action={<Button variant="outline" onClick={() => void query.refetch()}>{t('Try again')}</Button>} /> : !selected ? <EmptyState title={t('Collection not found')} description={t('This collection may have been removed or belongs to another project.')} /> : <>
        <div className="px-5 py-6 sm:px-7">
          <PageHeader title={selected.schemaName} description={t('Schema, endpoints and automation in one workspace.')} context={<>{readOnly && <Badge variant="info">{t("Read-only access")}</Badge>}<Badge variant="mono">{selected.collectionName || selected.schemaName}</Badge>
            <Badge variant={selected.isAuthContainer ? 'success' : 'neutral'}>{selected.isAuthContainer ? t('Authentication') : t('Collection')}</Badge>
            <span className="font-mono text-xs text-ui-muted">{selected.id}</span>
          </>} />
        </div>
        <ContainerDetailsModal key={selected.id} isOpen readOnly={readOnly} onClose={() => window.history.back()} container={selected} initialSection={section} focusArea={params.get("focus") === "fields" ? "fields" : "summary"} presentation="inline" onSectionChange={onSectionChange} />
      </>}
    </div>
  </div>;
}
