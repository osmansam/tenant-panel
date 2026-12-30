import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Input, Label } from '../../components/ui';
import { GenericButton } from '../../components/panelComponents/FormElements/GenericButton';
export function InvitationAccountForm({
  mode,
  busy,
  mfaRequired = false,
  onIdentityChange,
  onSubmit
}: {
  mode: 'new' | 'existing';
  busy: boolean;
  mfaRequired?: boolean;
  onIdentityChange?: () => void;
  onSubmit: (input: {
    email: string;
    name: string;
    password: string;
    mfaCode?: string;
  }) => void;
}) {
  const {
    t
  } = useTranslation();
  const [email, setEmail] = useState(''),
    [name, setName] = useState(''),
    [password, setPassword] = useState(''),
    [mfaCode, setMFACode] = useState('');
  const mfaInput = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => { if (mfaRequired && !busy) mfaInput.current?.focus(); }, [mfaRequired, busy]);
  return <form className="space-y-4 border-t border-ui-border pt-5" onSubmit={e => {
    e.preventDefault();
    onSubmit({
      email,
      name,
      password,
      ...(mode === 'existing' && mfaCode.trim() ? { mfaCode: mfaCode.trim() } : {})
    });
  }}>
    {mode === 'existing' ? (
      <div className="space-y-2">
        <Label htmlFor="join-email">{t('Email')}</Label>
        <Input id="join-email" type="email" autoComplete="username" required value={email} onChange={e => { setEmail(e.target.value); setMFACode(''); onIdentityChange?.(); }} />
      </div>
    ) : (
      <div className="space-y-2">
        <Label htmlFor="join-name">{t('Name')}</Label>
        <Input id="join-name" required maxLength={120} autoComplete="name" value={name} onChange={e => setName(e.target.value)} />
      </div>
    )}
    <div className="space-y-2">
      <Label htmlFor="join-password">{t('Password')}</Label>
      <Input id="join-password" type="password" required minLength={mode === 'new' ? 8 : undefined} maxLength={72} autoComplete={mode === 'new' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} />
    </div>
    {mode === 'existing' && <div className="space-y-2"><Label htmlFor="join-mfa">{t(mfaRequired ? 'Authenticator or recovery code' : 'Authenticator or recovery code (if enabled)')}</Label><Input ref={mfaInput} id="join-mfa" autoComplete="one-time-code" required={mfaRequired} maxLength={128} value={mfaCode} onChange={e => setMFACode(e.target.value)} disabled={busy} /></div>}
    <GenericButton type="submit" fullWidth disabled={busy}>{t(mode === 'new' ? 'Create account and join' : 'Verify account')}</GenericButton>
    {mode === 'existing' && <p className="text-xs leading-5 text-ui-muted">{t('Use your existing password. Invitations cannot reset passwords or recover accounts. If your account has no password, contact support through your normal account recovery process.')}</p>}
  </form>;
}
