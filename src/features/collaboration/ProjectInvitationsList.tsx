import { useTranslation } from 'react-i18next';
import { FiMail } from 'react-icons/fi';
import { EmptyState } from '../../components/ui';
import { GenericButton } from '../../components/panelComponents/FormElements/GenericButton';
import type { InvitationSummary } from '../../types/collaboration';
export function ProjectInvitationsList({
  items,
  busy,
  onResend,
  onCancel
}: {
  items: InvitationSummary[];
  busy: boolean;
  onResend: (item: InvitationSummary) => void;
  onCancel: (item: InvitationSummary) => void;
}) {
  const {
    t
  } = useTranslation();
  return (
    <div className="space-y-3">
      <p className="text-[13px] leading-5 text-ui-muted">{t('Sent means the mail server accepted the message. Inbox delivery is not guaranteed.')}</p>
      {!items.length && (
        <div className="rounded-ui-xl border border-dashed border-ui-border bg-ui-surface">
          <EmptyState icon={<FiMail />} title={t('No invitations yet.')} />
        </div>
      )}
      {items.length > 0 && (
        <div className="divide-y divide-ui-border overflow-hidden rounded-ui-xl border border-ui-border bg-ui-surface">
          {items.map(item => (
            <article className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between" key={item.id}>
              <div className="min-w-0">
                <h3 className="truncate text-sm font-medium">{item.email}</h3>
                <p className="mt-0.5 text-xs leading-5 text-ui-muted">{item.role} · {t(item.status)} · {t(item.deliveryState)}</p>
                <p className="text-xs leading-5 text-ui-muted">{t('Expires')}: {new Date(item.expiresAt).toLocaleString()}</p>
              </div>
              {(item.status === 'pending' || item.status === 'expired') && (
                <div className="flex shrink-0 gap-2">
                  <GenericButton size="sm" variant="outline" disabled={busy} onClick={() => onResend(item)}>{t('Resend')}</GenericButton>
                  {item.status === 'pending' && <GenericButton size="sm" variant="ghost" disabled={busy} onClick={() => onCancel(item)}>{t('Cancel invitation')}</GenericButton>}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
