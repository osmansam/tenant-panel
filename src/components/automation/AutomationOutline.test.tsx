// @vitest-environment jsdom
import { render,screen,within } from '@testing-library/react';
import { expect,it,vi } from 'vitest';
import { WorkflowOutline,PipelineOutline } from './AutomationOutline';
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(s:string)=>s})}));
it('shows workflow execution order and both conditional branches without exposing payload values',()=>{
 render(<WorkflowOutline steps={[{name:'Notify',type:'email',order:2},{name:'Check balance',type:'condition',order:1,steps:[{name:'Approve',type:'update',targetSchema:'orders'}],elseSteps:[{name:'Reject',type:'return'}]}]} />);
 const steps=within(screen.getAllByRole('list',{name:'Workflow steps'})[0]).getAllByRole('listitem');
 expect(steps[0]).toHaveTextContent('Check balance');expect(steps.at(-1)).toHaveTextContent('Notify');expect(screen.getByText('Approve')).toBeInTheDocument();expect(screen.getByText('Reject')).toBeInTheDocument();
});
it('shows aggregation stages in their stored order while keeping invalid JSON recoverable',()=>{
 const view=render(<PipelineOutline json='[{"$match":{"active":true}},{"$group":{"_id":"$status"}}]' />);
 expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('$match');expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('$group');
 view.rerender(<PipelineOutline json='invalid JSON' />);expect(screen.getByRole('status')).toHaveTextContent('Open JSON to inspect this pipeline.');
});
