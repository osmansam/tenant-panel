import { getRoleLabel } from '../utils/roleLabels';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useUserContext } from '../context/User.context';
import { PageShell, PageHeader, Section, WorkspaceDialog, Input, Label, Select, Badge, EmptyState, ResourceLoading, Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui';
import { GenericButton } from '../components/panelComponents/FormElements/GenericButton';
import type { CollaborationScope, Collaborator, InvitationSummary } from '../types/collaboration';
import { collaborationBase } from '../types/collaboration';
import * as api from '../utils/api/collaboration';
import { axiosClient } from '../utils/api/axiosClient';
import { ChangeCollaboratorRoleDialog, InviteCollaboratorDialog, ProjectInvitationsList } from '../features/collaboration';
export default function ProjectMembersPage() {
  const {
    user
  } = useUserContext();
  const {
    projectId
  } = useParams();
  const scope: CollaborationScope = projectId ? {
    authority: 'tenant',
    tenantId: user?.tenantId || '',
    projectId
  } : {
    authority: 'project',
    tenantId: user?.tenantId || '',
    projectId: user?.projectId || '',
    tenantSlug: user?.tenantSlug || '',
    projectSlug: user?.projectSlug || ''
  };
  const authorized = api.canAdministerCollaboration(user, scope);
  if (!authorized) return <PageShell>
    <p role="alert">Project or tenant administrator access is required.</p>
  </PageShell>;
  return <MembersWorkspace key={JSON.stringify(scope)} scope={scope} />;
}
function MembersWorkspace({
  scope
}: {
  scope: CollaborationScope;
}) {
  const {
    t
  } = useTranslation();
  const {
    user
  } = useUserContext();
  const caps = api.useCollaborationCapabilities(user);
  const enabled = !!caps.data?.membersEnabled && !!caps.data?.canManageMembers;
  const members = api.useProjectMembers(scope, enabled);
  const invitations = api.useProjectInvitations(scope, enabled && !!caps.data?.canInvite);
  const change = api.useChangeProjectMemberRole(scope),
    remove = api.useRemoveProjectMember(scope),
    create = api.useCreateProjectInvitation(scope),
    resend = api.useResendProjectInvitation(scope),
    revoke = api.useRevokeProjectInvitation(scope),
    recover = api.useRecoverProjectAdmin(scope);
  const [invite, setInvite] = useState(false),
    [edit, setEdit] = useState<Collaborator>(),
    [confirmation, setConfirmation] = useState<{
      member?: Collaborator;
      invitation?: InvitationSummary;
    }>(),
    [error, setError] = useState(''),
    [notice, setNotice] = useState('');
  const [query, setQuery] = useState(''),
    [candidates, setCandidates] = useState<{
      id: string;
      email: string;
      name: string;
      membershipVersion: number;
    }[]>([]),
    [selected, setSelected] = useState(''),
    [reason, setReason] = useState(''),
    [searching, setSearching] = useState(false);
  const [activeView, setActiveView] = useState('people');
  const [directoryQuery, setDirectoryQuery] = useState(''), [roleFilter, setRoleFilter] = useState('all'), [invitationQuery, setInvitationQuery] = useState('');
  const items = members.data?.pages.flatMap(p => p.items) || [];
  const invitationItems = invitations.data?.pages.flatMap(p => p.items) || [];
  const availableRoles = [...new Set(items.flatMap(member => member.roles))].sort();
  const visibleMembers = items.filter(member => [member.name, member.email, ...member.roles.map(getRoleLabel)].join(' ').toLocaleLowerCase().includes(directoryQuery.trim().toLocaleLowerCase()) && (roleFilter === 'all' || member.roles.includes(roleFilter)));
  const visibleInvitations = invitationItems.filter(item => `${item.email} ${item.role} ${item.status}`.toLocaleLowerCase().includes(invitationQuery.trim().toLocaleLowerCase()));
  const recoveryRequired = members.data?.pages[0]?.recoveryRequired;
  const busy = change.isPending || remove.isPending || create.isPending || resend.isPending || revoke.isPending || recover.isPending;
  const run = async (operation: () => Promise<unknown>, success: string) => {
    setError('');
    try {
      await operation();
      setNotice(success);
      return true;
    } catch (e) {
      setError(api.collaborationError(e));
      return false;
    }
  };
  if (caps.isPending) return <PageShell>
    <p role="status">{t('Checking collaboration access…')}</p>
  </PageShell>;
  if (caps.error) return <PageShell>
    <PageHeader title={t('Project members')} />
    <p role="alert">{t('Unable to load collaboration access. Try again.')}</p>
    <GenericButton onClick={() => void caps.refetch()}>{t('Try again')}</GenericButton>
  </PageShell>;
  if (!caps.data.membersEnabled) return <PageShell>
    <PageHeader title={t('Project members')} description={t('Invite people and manage their project roles.')} />
    <Section>
      <div className="space-y-4 p-4">
        <p role="alert">{t('Project collaboration is not enabled for this workspace yet. A workspace administrator must enable it before you can invite people.')}</p>
        <GenericButton disabled>{t('Invite collaborator')}</GenericButton>
      </div>
    </Section>
  </PageShell>;
  if (!caps.data.canManageMembers) return <PageShell>
    <p role="alert">{t('Project or tenant administrator access is required.')}</p>
  </PageShell>;
  return <PageShell>
    <PageHeader title={t('Project members')} description={scope.authority === 'tenant' ? t('Manage project access with tenant authority. Project configuration access is separate.') : t('Manage access to the current project.')} context={<Badge variant="info">{scope.authority === 'tenant' ? t('Tenant authority') : t('Project authority')}</Badge>} actions={(!recoveryRequired || scope.authority === 'tenant') ? <GenericButton disabled={!caps.data.canInvite || busy} onClick={() => { setError(''); setInvite(true); }}>{t('Invite collaborator')}</GenericButton> : undefined} />
    {notice && <p role="status" className="mt-5 rounded-ui-md border border-ui-border bg-ui-surface p-3 text-sm">{t(notice)}</p>}
    {error && <p role="alert" className="mt-5 rounded-ui-md border border-ui-danger/30 bg-ui-danger-subtle p-3 text-sm text-ui-danger">{t(error)} <button type="button" className="ml-2 underline underline-offset-2" onClick={() => { void members.refetch(); void invitations.refetch(); }}>{t('Reload lists')}</button>
    </p>}
    {!caps.data.canInvite && <p role="status" className="mt-4 text-sm text-ui-muted">{t('Member invitations are not enabled for this workspace yet. Contact your workspace administrator to enable them.')}</p>}
    {recoveryRequired && <p role="status" className="mt-5 rounded-ui-md border border-ui-warning/30 bg-ui-warning-subtle p-4 text-sm text-ui-warning">{t('Administrator recovery is required before project memberships can be changed.')}</p>}
    <Tabs value={activeView} onValueChange={setActiveView} className="mt-5">
      <TabsList className="ui-tabs-line" aria-label={t('Collaboration directory')}>
        <TabsTrigger value="people">{t('Members')}{!members.isPending && <span className="ml-2 text-xs text-ui-muted">{items.length}{members.hasNextPage ? '+' : ''}</span>}</TabsTrigger>{caps.data.canInvite && <TabsTrigger value="invitations">{t('Invitations')}{!invitations.isPending && <span className="ml-2 text-xs text-ui-muted">{invitationItems.length}{invitations.hasNextPage ? '+' : ''}</span>}</TabsTrigger>}</TabsList>
      <TabsContent value="people">
        <div className="flex flex-wrap gap-3 pb-4">
          <div className="min-w-0 flex-1">
            <Input type="search" aria-label={t('Search members')} placeholder={t('Search by name, email or role…')} value={directoryQuery} onChange={event => setDirectoryQuery(event.target.value)} />
          </div>
          <Select className="w-full sm:w-56" searchable={false} aria-label={t('Member role')} value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
            <option value="all">{t('All roles')}</option>{availableRoles.map(role => <option key={role} value={role}>{t(getRoleLabel(role))}</option>)}</Select>
        </div>
        {members.isPending ? <ResourceLoading label={t('Loading members…')} /> : members.error ? <EmptyState role="alert" title={t('Members could not be loaded')} description={api.collaborationError(members.error)} action={<GenericButton variant="outline" onClick={() => void members.refetch()}>{t('Try again')}</GenericButton>} /> : !items.length ? <EmptyState title={t('No project members.')} description={t('Invite a collaborator to give them access to this project.')} /> : !visibleMembers.length ? <EmptyState title={t('No members match these filters.')} action={<GenericButton variant="outline" onClick={() => { setDirectoryQuery(''); setRoleFilter('all'); }}>{t('Clear filters')}</GenericButton>} /> : <div className="overflow-hidden rounded-ui-lg border border-ui-border bg-ui-surface divide-y divide-ui-border">{visibleMembers.map(member => <article key={member.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span aria-hidden="true" className="hidden size-9 shrink-0 items-center justify-center rounded-ui-md border border-ui-border bg-ui-surface-subtle text-xs font-semibold sm:flex">{(member.name || member.email).slice(0, 1).toLocaleUpperCase()}</span>
            <div className="min-w-0">
              <h2 className="break-words text-sm font-semibold">{member.name || member.email}</h2>
              <p className="mt-0.5 break-all text-xs text-ui-muted">{member.email}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">{member.roles.map(role => <Badge key={role}>{t(getRoleLabel(role))}</Badge>)}<Badge variant={member.status === 'active' ? 'success' : 'neutral'}>{t(member.status)}</Badge>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <GenericButton size="sm" variant="outline" disabled={busy || recoveryRequired} onClick={() => { setError(''); setEdit(member); }}>{t('Change role')}</GenericButton>{member.status === 'active' && <GenericButton size="sm" variant="ghost" disabled={busy || recoveryRequired} onClick={() => setConfirmation({ member })}>{t('Remove access')}</GenericButton>}</div>
        </article>)}</div>}
        {members.hasNextPage && <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-ui-muted">{t('Search filters the members loaded so far.')}</p>
          <GenericButton variant="outline" disabled={members.isFetchingNextPage} onClick={() => void members.fetchNextPage()}>{t('More members')}</GenericButton>
        </div>}
      </TabsContent>
      {caps.data.canInvite && <TabsContent value="invitations">
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <h2 className="text-sm font-semibold">{t('Invitations')}</h2>
          <Input className="min-w-0 sm:ml-auto sm:max-w-sm" type="search" aria-label={t('Search invitations')} placeholder={t('Find an invitation…')} value={invitationQuery} onChange={event => setInvitationQuery(event.target.value)} />
        </div>{invitations.isPending ? <ResourceLoading label={t('Loading invitations…')} /> : invitations.error ? <EmptyState role="alert" title={t('Invitations could not be loaded')} description={api.collaborationError(invitations.error)} action={<GenericButton variant="outline" onClick={() => void invitations.refetch()}>{t('Try again')}</GenericButton>} /> : invitationQuery && !visibleInvitations.length ? <EmptyState title={t('No invitations match this search.')} action={<GenericButton variant="outline" onClick={() => setInvitationQuery('')}>{t('Clear search')}</GenericButton>} /> : <ProjectInvitationsList items={visibleInvitations} busy={busy} onResend={item => { void run(() => resend.mutateAsync({ id: item.id, version: item.version, key: crypto.randomUUID() }), 'Invitation queued.'); }} onCancel={item => setConfirmation({ invitation: item })} />}{invitations.hasNextPage && <GenericButton variant="outline" disabled={invitations.isFetchingNextPage} onClick={() => void invitations.fetchNextPage()}>{t('More invitations')}</GenericButton>}</TabsContent>}
    </Tabs>
    {recoveryRequired && <Section>
      <div className="space-y-3 p-4">
        <h2>{t('Administrator recovery required')}</h2>
        <p>{t('This project has no usable administrator. A tenant owner or administrator can explicitly appoint a verified tenant member.')}</p>{caps.data.canRecover && scope.authority === 'tenant' ? <form className="space-y-3" onSubmit={e => {
          e.preventDefault();
          void run(() => recover.mutateAsync({
            userId: selected,
            expectedVersion: candidates.find(candidate => candidate.id === selected)?.membershipVersion ?? 0,
            reason
          }), 'Project administrator restored.');
        }}>
          <Label htmlFor="recovery-query">{t('Find verified tenant member by email')}</Label>
          <Input id="recovery-query" value={query} onChange={e => {
            setQuery(e.target.value);
            setCandidates([]);
            setSelected('');
          }} />
          <GenericButton type="button" disabled={query.trim().length < 3 || searching} onClick={async () => {
            setSearching(true);
            await run(async () => {
              const r = await axiosClient.get(`${collaborationBase(scope)}/members/recovery-candidates`, {
                params: {
                  query
                }
              });
              setCandidates(r.data.data.items);
            }, 'Search completed.');
            setSearching(false);
          }}>{t('Search')}</GenericButton>
          <Label htmlFor="recovery-target">{t('Appoint administrator')}</Label>
          <Select id="recovery-target" value={selected} onChange={e => setSelected(e.target.value)}>
            <option value="">{t('Choose a verified member')}</option>{candidates.map(c => <option key={c.id} value={c.id}>{c.email}</option>)}</Select>
          <Label htmlFor="recovery-reason">{t('Reason')}</Label>
          <Input id="recovery-reason" required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} />
          <GenericButton disabled={busy || !selected || !reason.trim()} type="submit">{t('Restore administrator')}</GenericButton>
        </form> : <p>{t('Contact a tenant administrator. Recovery is unavailable in this workspace.')}</p>}</div>
    </Section>}
    {invite && <InviteCollaboratorDialog busy={busy} error={error} onClose={() => setInvite(false)} onSave={input => {
      void run(() => create.mutateAsync(input), 'Invitation queued.').then(ok => {
        if (ok) { setInvite(false); setActiveView('invitations'); }
      });
    }} />}
    {edit && <ChangeCollaboratorRoleDialog key={edit.id + ':' + edit.version} member={edit} busy={busy} error={error} onClose={() => setEdit(undefined)} onSave={input => {
      void run(() => change.mutateAsync({
        ...input,
        userId: edit.userId
      }), 'Project role updated.').then(ok => {
        if (ok) setEdit(undefined);
      });
    }} />}
    {confirmation && <WorkspaceDialog open onClose={() => {
      if (!busy) setConfirmation(undefined);
    }} title={t(confirmation.member ? 'Remove project access?' : 'Cancel invitation?')}>
      <p>{confirmation.member?.email || confirmation.invitation?.email}</p>
      <p>{t('This affects only this project.')}</p>
      <GenericButton disabled={busy} onClick={() => {
        void run(() => confirmation.member ? remove.mutateAsync({
          userId: confirmation.member.userId,
          expectedVersion: confirmation.member.version
        }) : revoke.mutateAsync({
          id: confirmation.invitation!.id,
          version: confirmation.invitation!.version
        }), 'Project access updated.').then(ok => {
          if (ok) setConfirmation(undefined);
        });
      }}>{t('Confirm')}</GenericButton>{error && <p role="alert">{t(error)}</p>}</WorkspaceDialog>}
  </PageShell>;
}
