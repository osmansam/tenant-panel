import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WorkspaceDialog, Input, Label, ResponsiveActionBar, Select } from '../../components/ui';
import { GenericButton } from '../../components/panelComponents/FormElements/GenericButton';
import { collaborationRoles, type Collaborator, type RoleChange } from '../../types/collaboration';
export function ChangeCollaboratorRoleDialog({
  member,
  onClose,
  onSave,
  busy,
  error
}: {
  member: Collaborator;
  onClose: () => void;
  onSave: (body: RoleChange) => void;
  busy: boolean;
  error?: string;
}) {
  const {
    t
  } = useTranslation();
  const legacy = member.roles.length !== 1 || !collaborationRoles.some(r => r.value === member.roles[0]);
  const [role, setRole] = useState(legacy ? 'project_viewer' : member.roles[0]);
  const [convert, setConvert] = useState(false);
  const [activate, setActivate] = useState(false);
  return (
    <WorkspaceDialog
      open
      className="max-w-md"
      title={t('Change project role')}
      description={member.email}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <ResponsiveActionBar>
          <GenericButton variant="outline" onClick={onClose} disabled={busy}>{t('Cancel')}</GenericButton>
          <GenericButton type="submit" form="collaborator-role-form" disabled={busy || legacy && !convert || member.status !== 'active' && !activate}>{t('Save role')}</GenericButton>
        </ResponsiveActionBar>
      }
    >
      <form id="collaborator-role-form" className="space-y-5" onSubmit={e => {
        e.preventDefault();
        onSave({
          role,
          expectedVersion: member.version,
          expectedRoles: member.roles,
          convertLegacyRoleSet: legacy && convert,
          activateMembership: activate
        });
      }}>
        {error && <p role="alert" className="rounded-ui-md border border-ui-danger/20 bg-ui-danger-subtle px-3 py-2.5 text-[13px] leading-5 text-ui-danger">{t(error)}</p>}
        <p className="text-[13px] text-ui-muted">{t('Current roles')}: <span className="font-mono text-xs text-ui-foreground">{member.roles.join(', ')}</span></p>
        <div className="space-y-2">
          <Label htmlFor="collaborator-role">{t('Role')}</Label>
          <Select id="collaborator-role" value={role} onChange={e => setRole(e.target.value)}>
            {collaborationRoles.map(r => <option key={r.value} value={r.value}>{t(r.label)}</option>)}
          </Select>
          <p className="text-xs leading-5 text-ui-muted">{t(collaborationRoles.find(r => r.value === role)?.description || '')}</p>
        </div>
        {legacy && <label className="flex cursor-pointer items-start gap-3 rounded-ui-lg border border-ui-border px-3.5 py-3 text-[13px] leading-5"><Input type="checkbox" className="mt-0.5" checked={convert} onChange={e => setConvert(e.target.checked)} />{t('Replace the complete role set shown above with this one role')}</label>}
        {member.status !== 'active' && <label className="flex cursor-pointer items-start gap-3 rounded-ui-lg border border-ui-border px-3.5 py-3 text-[13px] leading-5"><Input type="checkbox" className="mt-0.5" checked={activate} onChange={e => setActivate(e.target.checked)} />{t('Reactivate project membership')}</label>}
      </form>
    </WorkspaceDialog>
  );
}
