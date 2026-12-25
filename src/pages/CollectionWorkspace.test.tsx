// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';
import CollectionWorkspace from './CollectionWorkspace';
const state = vi.hoisted(() => ({ allowed: true, error: false, loading: false, refetch: vi.fn() }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../hooks/useCurrentProject', () => ({ useCurrentProject: () => ({ isInProject: true, currentProject: { id:'p1', name:'Inventory', slug:'inventory' } }) }));
vi.mock('../context/User.context', () => ({ useUserContext: () => ({ user:{ projectId:'p1', roles:state.allowed ? ['project_developer'] : [] } }) }));
vi.mock('../utils/api/container', () => ({ useContainersQuery: () => ({ data:[{ id:'c1', schemaName:'Orders', fields:[] },{ id:'c2', schemaName:'Customers', fields:[] }], error:state.error ? new Error('Offline') : null, isLoading:state.loading, refetch:state.refetch }) }));
vi.mock('../components/panelComponents/Modals/ContainerDetailsModal', () => ({ ContainerDetailsModal: ({ container, initialSection }: { container:{schemaName:string}; initialSection:string }) => <div>{container.schemaName} editor: {initialSection}</div> }));
const Location = () => <output aria-label="Current URL">{useLocation().pathname}{useLocation().search}</output>;
function mount(path='/collections/c1?section=workflows') { return render(<MemoryRouter initialEntries={[path]}><Location /><Routes><Route path="/collections/:collectionId" element={<CollectionWorkspace />} /></Routes></MemoryRouter>); }
beforeEach(() => { state.allowed=true; state.error=false; state.loading=false; state.refetch.mockClear(); });
it('opens a deep-linked editor and switches resources without losing the selected section', async () => {
  mount();
  expect(screen.getByText('Orders editor: workflows')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('link',{name:'Customers'}));
  expect(screen.getByText('Customers editor: workflows')).toBeInTheDocument();
  expect(screen.getByLabelText('Current URL')).toHaveTextContent('/collections/c2?section=workflows');
});
it('filters the collection switcher without hiding the active editor', async () => {
  mount(); await userEvent.type(screen.getByRole('searchbox',{name:'Find a collection'}),'Customer');
  expect(screen.queryByRole('link',{name:'Orders'})).not.toBeInTheDocument();
  expect(screen.getByText('Orders editor: workflows')).toBeInTheDocument();
});
it('handles deleted resources and offers a route back instead of an empty editor', () => {
  mount('/collections/missing'); expect(screen.getByRole('status',{name:'Collection not found'})).toHaveTextContent('Collection not found');
  expect(screen.getByRole('link',{name:'All collections'})).toHaveAttribute('href','/collections');
});
it('keeps configuration hidden when the identity has no project read permission', () => {
  state.allowed=false; mount(); expect(screen.getByRole('alert')).toHaveTextContent('Collection access required');
  expect(screen.queryByText(/editor:/)).not.toBeInTheDocument();
});
it('offers retry on a failed refresh rather than rendering a stale editor', async () => {
  state.error=true; mount(); expect(screen.queryByText(/editor:/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button',{name:'Try again'})); expect(state.refetch).toHaveBeenCalledOnce();
});
