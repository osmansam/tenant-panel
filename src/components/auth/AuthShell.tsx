import type { ReactNode } from 'react';
import { FiDatabase, FiGrid, FiZap } from 'react-icons/fi';
import { useTranslation } from 'react-i18next';
import { Logo } from '../Logo';
import '../../styles/auth.css';
interface AuthShellProps { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }
export function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  const { t } = useTranslation();
  return <main className="ui-auth font-ui">
    <aside className="ui-auth__context" aria-label={t('About AutoTable')}>
      <div className="ui-auth__brand">
        <Logo size={34} />
        <strong>AutoTable</strong>
        <span className="ui-auth__console">{t('Console')}</span>
      </div>
      <div className="ui-auth__intro">
        <p>{t('FROM DATA TO APPLICATION')}</p>
        <h2>{t('The workspace behind your business.')}</h2>
        <div className="ui-auth__capabilities">{[{ icon: FiDatabase, title: t('Model your data'), description: t('Define collections, relationships and access rules.') }, { icon: FiZap, title: t('Connect your operations'), description: t('Configure endpoints, workflows and pipelines.') }, { icon: FiGrid, title: t('Build your applications'), description: t('Create pages and reusable visual components.') }].map(item =>
          <div key={item.title}>
            <item.icon aria-hidden="true" />
            <span>
              <strong>{item.title}</strong>
              <small>{item.description}</small>
            </span>
          </div>)}</div>
      </div>
      <p className="ui-auth__footnote">{t('Your tenants, projects and applications. One connected workspace.')}</p>
    </aside>
    <section className="ui-auth__panel" aria-labelledby="auth-title">
      <div className="ui-auth__body">
        <p className="ui-auth__eyebrow">AutoTable Console</p>
        <h1 id="auth-title">{title}</h1>{subtitle && <p className="ui-auth__subtitle">{subtitle}</p>}<div className="ui-auth__form">{children}</div>{footer && <div className="ui-auth__legal">{footer}</div>}</div>
    </section>
  </main>;
}
