import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { WorkspaceDialog, Input, Label, ResponsiveActionBar, Select } from '../../components/ui';
import { GenericButton } from '../../components/panelComponents/FormElements/GenericButton';
import { collaborationRoles } from '../../types/collaboration';
export function InviteCollaboratorDialog({
  onClose,
  onSave,
  busy,
  error
}: {
  onClose: () => void;
  onSave: (input: {
    email: string;
    role: string;
    key: string;
  }) => void;
  busy: boolean;
  error?: string;
}) {
  const {
    t
  } = useTranslation();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('project_viewer');
  const intent = useRef({
    digest: '',
    key: ''
  });
  const save = () => {
    const digest = JSON.stringify([email.trim().toLowerCase(), role]);
    if (intent.current.digest !== digest) intent.current = {
      digest,
      key: crypto.randomUUID()
    };
    onSave({
      email,
      role,
      key: intent.current.key
    });
  };
  return (
    <WorkspaceDialog
      open
      className="max-w-md"
      title={t('Invite collaborator')}
      onClose={() => {
        if (!busy) onClose();
      }}
      footer={
        <ResponsiveActionBar>
          <GenericButton variant="outline" onClick={onClose} disabled={busy}>{t('Cancel')}</GenericButton>
          <GenericButton type="submit" form="invite-collaborator-form" disabled={busy}>{t('Queue invitation')}</GenericButton>
        </ResponsiveActionBar>
      }
    >
      <form id="invite-collaborator-form" className="space-y-5" onSubmit={e => {
        e.preventDefault();
        save();
      }}>
        {error && <p role="alert" className="rounded-ui-md border border-ui-danger/20 bg-ui-danger-subtle px-3 py-2.5 text-[13px] leading-5 text-ui-danger">{t(error)}</p>}
        <div className="space-y-2">
          <Label htmlFor="invite-email">{t('Email')}</Label>
          <Input id="invite-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="invite-role">{t('Role')}</Label>
          <Select id="invite-role" value={role} onChange={e => setRole(e.target.value)}>
            {collaborationRoles.map(r => <option key={r.value} value={r.value}>{t(r.label)}</option>)}
          </Select>
          <p className="text-xs leading-5 text-ui-muted">{t(collaborationRoles.find(r => r.value === role)?.description || '')}</p>
        </div>
        <p className="border-t border-ui-border pt-4 text-xs leading-5 text-ui-muted">
          {t('The invitation expires in seven days. Existing accounts must sign in and verify their email before joining.')}
        </p>
      </form>
    </WorkspaceDialog>
  );
}
