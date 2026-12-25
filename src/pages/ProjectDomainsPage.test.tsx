// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import ProjectDomainsPage from './ProjectDomainsPage';
const state = vi.hoisted(() => ({ user: { id: 'u', email: 'u@example.test', tenantId: 't', projectId: 'p', tenantSlug: 'tenant', projectSlug: 'project', roleScope: 'project', roles: ['project_admin'] }, get: vi.fn(), post: vi.fn(), remove: vi.fn() }));
const initialUser = { ...state.user };
vi.mock('../context/User.context', () => ({ useUserContext: () => ({ user: state.user }) }));
vi.mock('../hooks/useCurrentProject', () => ({ useCurrentProject: () => ({ isInProject: true, currentProject: { id: state.user.projectId, slug: state.user.projectSlug, name: 'My project' } }) }));
vi.mock('../utils/api/axiosClient', () => ({ axiosClient: { get: state.get, post: state.post, delete: state.remove } }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (s: string) => s }) }));
const observation = (status = 'pending') => ({ status, checkedAt: '2026-11-26T12:00:00Z' });
const domain = { id: 'd', tenantId: 't', projectId: 'p', hostname: 'example.com', status: 'pending', operationState: 'queued', isPrimary: false, version: 1, ownershipStatus: observation(), providerOwnershipStatus: observation(), dnsStatus: observation(), tlsStatus: observation(), routingStatus: observation(), challenge: { type: 'TXT', name: '_autotable-verification.example.com', value: 'fresh-proof' }, dnsRecords: [{ type: 'A', name: 'example.com', value: '192.0.2.1' }], autoCheckCount: 1, autoCheckDeadline: '2026-11-29T12:00:00Z', reservationExpiresAt: '2026-11-29T12:00:00Z', nextCheckAt: '2026-11-26T12:01:00Z' };
let currentDomain = domain;
beforeEach(() => {
  state.user = { ...initialUser, roles: [...initialUser.roles] };
  localStorage.clear(); localStorage.setItem('user', JSON.stringify(state.user));
  currentDomain = domain;
  state.get.mockReset().mockImplementation(async () => ({ data: { data: { items: [currentDomain], total: 1, page: 1, limit: 100, allowance: { projectLimit: 10, tenantLimit: 100 }, platformHostname: 'project.platform.com' } } }));
  state.post.mockReset().mockResolvedValue({ status: 202, data: { data: domain } });
  state.remove.mockReset().mockResolvedValue({ status: 202, data: { data: domain } });
});
function view(path = '/domains') { return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><MemoryRouter initialEntries={[path]}><ProjectDomainsPage /></MemoryRouter></QueryClientProvider>; }
it.each(['project_developer', 'project_editor', 'project_viewer', 'project_support'])('shows DNS and readiness read-only for %s', async role => {
  state.user.roles = [role]; localStorage.setItem('user', JSON.stringify(state.user));
  render(view());
  expect(await screen.findByRole('heading', { name: 'example.com' })).toBeInTheDocument();
  expect(screen.getByText('fresh-proof')).toBeInTheDocument();
  expect(screen.getByText('TLS')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add domain' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Check DNS/ })).not.toBeInTheDocument();
});
it('shows allowance, automatic checking and keeps accepted requests queued until polling confirms readiness', async () => {
  render(view()); await screen.findByRole('heading', { name: 'example.com' });
  expect(screen.getByText(/1 of 10/)).toBeInTheDocument();
  expect(screen.getByText(/Automatic checks continue/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'Add custom domain'}));
  fireEvent.change(screen.getByLabelText('Domain hostname'), { target: { value: 'other.example.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
  expect(await screen.findByRole('status')).toHaveTextContent(/queued/i);
  expect(screen.queryByText('Active')).not.toBeInTheDocument();
});
it('explains quarantine and paused verification separately from TLS readiness', async () => {
  currentDomain = { ...domain, operationState: 'quarantined' }; render(view());
  expect(await screen.findByText(/support reconciliation/i)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Check DNS/ })).not.toBeInTheDocument();
});
it('shows Retry-After without submitting another operation', async () => {
  state.post.mockRejectedValue({ response: { status: 429, headers: { 'retry-after': '60' }, data: { message: 'Please wait' } } });
  render(view()); await screen.findByRole('heading', { name: 'example.com' });
  fireEvent.click(screen.getByRole('button', { name: /Check DNS/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/60 seconds/);
  await waitFor(() => expect(state.post).toHaveBeenCalledTimes(1));
});
it('requires selecting the linked project before displaying another project’s domains', () => {
  render(view('/domains?tenantId=t&projectId=other'));
  expect(screen.getByRole('alert')).toHaveTextContent(/Select the linked project/);
  expect(state.get).not.toHaveBeenCalled();
});
it('shows the original reservation deadline when automatic verification is paused', async () => {
  currentDomain = { ...domain, operationState: 'idle', nextCheckAt: '' };
  render(view());
  expect(await screen.findByText(/Automatic verification is paused/)).toBeInTheDocument();
  expect(screen.getByText(/Reservation expires/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Check DNS/ })).toBeEnabled();
});
it('never displays a delayed old-project response in a new project', async () => {
  let finish!: (result: unknown) => void;
  state.get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => <QueryClientProvider client={client}><MemoryRouter><ProjectDomainsPage /></MemoryRouter></QueryClientProvider>;
  const mounted = render(tree());
  await waitFor(() => expect(state.get).toHaveBeenCalledTimes(1));
  state.user = { ...state.user, projectId: 'other-p' };
  localStorage.setItem('user', JSON.stringify(state.user));
  window.dispatchEvent(new Event('management-context-updated'));
  currentDomain = { ...domain, projectId: 'other-p', hostname: 'other.example.com' };
  mounted.rerender(tree());
  await screen.findByRole('heading', { name: 'other.example.com' });
  finish({ data: { data: { items: [domain], total: 1, page: 1, limit: 100, allowance: { projectLimit: 10, tenantLimit: 100 } } } });
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'example.com' })).not.toBeInTheDocument());
});

it('returns to the remaining page when completed removal empties the final page',async()=>{
 let removed=false;
 const first={...domain,id:'first',hostname:'first.example.com',status:'active',operationState:'idle'};
 const last={...domain,id:'last',hostname:'last.example.com',status:'active',operationState:'idle'};
 state.get.mockImplementation(async(_url,config)=>({data:{data:{items:config.params.page===1?[first]:removed?[]:[last],total:removed?100:101,page:config.params.page,limit:100,allowance:{projectLimit:200,tenantLimit:1000}}}}));
 state.remove.mockImplementation(async()=>{removed=true;return {status:202,data:{data:{...last,status:'removing',operationState:'queued'}}};});
 render(view());await screen.findByRole('heading',{name:first.hostname});fireEvent.click(screen.getByRole('button',{name:'Next'}));
 await screen.findByRole('heading',{name:last.hostname});fireEvent.click(screen.getByRole('button',{name:'Remove'}));fireEvent.click(await screen.findByRole('button',{name:'Confirm removal'}));
 expect(await screen.findByRole('heading',{name:first.hostname})).toBeInTheDocument();expect(screen.queryByText('No custom domains yet')).not.toBeInTheDocument();
});

it('refreshes domains after an external change', async () => {
  render(view()); await screen.findByRole('heading', { name: 'example.com' });
  currentDomain = { ...domain, hostname: 'changed.example.com' };
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
  expect(await screen.findByRole('heading', { name: 'changed.example.com' })).toBeInTheDocument();
});

it('makes an active alias primary and reports the accepted update', async () => {
  currentDomain = { ...domain, status: 'active', operationState: 'idle' };
  render(view()); await screen.findByRole('heading', { name: 'example.com' });
  fireEvent.click(screen.getByRole('button', { name: 'Make primary' }));
  expect(await screen.findByRole('status')).toHaveTextContent('Primary address updated.');
  expect(state.post.mock.calls[0][0]).toBe('/tenant/project/domains/d/primary');
});

it.each(['cancel', 'escape'])('does not remove a domain when its dialog closes through %s', async method => {
  const user = userEvent.setup();
  render(view()); await screen.findByRole('heading', { name: 'example.com' });
  await user.click(screen.getByRole('button', { name: 'Remove' }));
  await screen.findByRole('dialog', { name: 'Remove domain' });
  if (method === 'cancel') await user.click(screen.getByRole('button', { name: 'Cancel' }));
  else await user.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(state.remove).not.toHaveBeenCalled();
});

it('returns to the previous page without losing the selected project', async () => {
  state.get.mockImplementation(async (_url, config) => ({ data: { data: { items: [{ ...domain, hostname: `page${config.params.page}.example.com` }], total: 101, page: config.params.page, limit: 100, allowance: { projectLimit: 200, tenantLimit: 1000 } } } }));
  render(view()); await screen.findByRole('heading', { name: 'page1.example.com' });
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByRole('heading', { name: 'page2.example.com' });
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
  expect(await screen.findByRole('heading', { name: 'page1.example.com' })).toBeInTheDocument();
});

it('shows load failures as actionable errors', async () => {
  state.get.mockRejectedValue({ response: { status: 404 } });
  render(view());
  expect(await screen.findByRole('alert')).toHaveTextContent('Domains are not enabled');
});

it.each([{ tenantId: '' }, { projectId: '' }, { tenantSlug: '' }, { projectSlug: '' }, { roleScope: 'tenant' }, { roles: [] }])('requires a complete authorized project context: %j', invalid => {
  state.user = { ...state.user, ...invalid };
  render(view());
  expect(screen.getByRole('alert')).toHaveTextContent('Open a project with domain read access');
  expect(state.get).not.toHaveBeenCalled();
});

it('does not read domain data for a link belonging to another tenant', () => {
  render(view('/domains?tenantId=another-tenant'));
  expect(screen.getByRole('alert')).toHaveTextContent('Select the linked project');
  expect(state.get).not.toHaveBeenCalled();
});

it('switches domain inspection without repeating every readiness panel and filters the loaded page', async () => {
 const second={...domain,id:'second',hostname:'api.example.com',status:'active',operationState:'idle',isPrimary:true};
 state.get.mockResolvedValue({data:{data:{items:[domain,second],total:2,page:1,limit:100,allowance:{projectLimit:10,tenantLimit:100},platformHostname:'project.platform.com'}}});
 render(view());await screen.findByRole('heading',{name:'example.com'});
 expect(screen.queryByRole('heading',{name:'api.example.com'})).not.toBeInTheDocument();
 await userEvent.click(screen.getByRole('button',{name:/api\.example\.com/}));expect(screen.getByRole('heading',{name:'api.example.com'})).toBeInTheDocument();
 await userEvent.type(screen.getByRole('searchbox',{name:'Filter domains on this page'}),'missing');
 expect(screen.getByText('No domains match these filters.')).toBeInTheDocument();
 expect(screen.getByRole('heading',{name:'api.example.com'})).toBeInTheDocument();
});
it('offers retry without losing domain context when the domain list cannot load',async()=>{
 state.get.mockRejectedValueOnce({response:{status:503,data:{message:'Unavailable'}}});render(view());
 await userEvent.click(await screen.findByRole('button',{name:'Try again'}));
 expect(await screen.findByRole('heading',{name:'example.com'})).toBeInTheDocument();
});
