import { useTranslation } from 'react-i18next';
import type { WorkflowStep } from '../../utils/api/container';
import './automation-outline.css';
export function WorkflowOutline({ steps }: { steps: WorkflowStep[] }) {
  const { t } = useTranslation();
  if (!steps.length) return <p className="automation-outline__empty">{t('No steps configured')}</p>;
  return <ol className="automation-outline" aria-label={t('Workflow steps')}>
    {[...steps].sort((a, b) => (a.order || 0) - (b.order || 0)).map((step, index) =>
      <li key={`${step.name}/${index}`}>
        <div className="automation-outline__step">
          <span className="automation-outline__number" aria-hidden="true">{index + 1}</span>
          <span>
            <strong>{step.name || step.type}</strong>
            <span className="automation-outline__detail">{step.type}{step.targetSchema ? ` · ${step.targetSchema}` : ''}{step.isActive === false ? ` · ${t('Disabled')}` : ''}</span>
          </span>
        </div>
        {Boolean(step.steps?.length) && <div className="automation-outline__branch">
          <p>{t('Steps')}</p>
          <WorkflowOutline steps={step.steps!} />
        </div>}
        {Boolean(step.elseSteps?.length) && <div className="automation-outline__branch">
          <p>{t('Otherwise')}</p>
          <WorkflowOutline steps={step.elseSteps!} />
        </div>}
        {step.branches?.map((branch, i) =>
          <div key={i} className="automation-outline__branch">
            <p>{branch.name || `${t('Branch')} ${i + 1}`}</p>
            <WorkflowOutline steps={branch.steps || []} />
          </div>)}
      </li>)}
  </ol>;
}
export function PipelineOutline({ json }: { json: string }) {
  const { t } = useTranslation();
  let stages: unknown;
  try { stages = JSON.parse(json); } catch { /* Keep authored JSON intact and available in its existing disclosure. */ }
  if (!Array.isArray(stages) || stages.some(stage => !stage || typeof stage !== 'object' || Array.isArray(stage))) return <p role="status" className="automation-outline__empty">{t('Open JSON to inspect this pipeline.')}</p>;
  return <ol className="automation-outline automation-outline--pipeline" aria-label={t('Pipeline stages')}>{stages.map((stage, i) =>
    <li key={i}>
      <div className="automation-outline__step">
        <span className="automation-outline__number" aria-hidden="true">{i + 1}</span>
        <code>{Object.keys(stage).join(', ') || t('Empty stage')}</code>
      </div>
    </li>)}</ol>;
}
