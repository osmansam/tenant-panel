// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { domainQueryOptions, addProjectDomain, verifyProjectDomain, makePrimaryProjectDomain, removeProjectDomain } from './domains';
import { validateManagementWriteURL } from '../managementWriteGuard';
import type { ProjectDomain } from '../../types/domains';
const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('./axiosClient', () => ({ axiosClient: api }));
const scope = { tenantId: 't', projectId: 'p', tenantSlug: 'tenant', projectSlug: 'project' };
const observation = { status: 'pending' as const, checkedAt: '2026-11-26T12:00:00Z' };
const domain: ProjectDomain = { id: 'd', tenantId: 't', projectId: 'p', hostname: 'example.com', status: 'pending', operationState: 'queued', version: 1, isPrimary: false, ownershipStatus: observation, providerOwnershipStatus: observation, dnsStatus: observation, tlsStatus: observation, routingStatus: observation, challenge: { type: 'TXT', name: '_proof.example.com', value: 'proof' }, dnsRecords: [], autoCheckCount: 0, autoCheckDeadline: '2026-11-29T12:00:00Z', reservationExpiresAt: '2026-11-29T12:00:00Z', createdAt: '2026-11-26T12:00:00Z', updatedAt: '2026-11-26T12:00:00Z' };
function user(role = 'project_admin') { return { id: 'u', email: 'u@example.test', ...scope, roleScope: 'project', roles: [role] }; }
beforeEach(() => { localStorage.clear(); localStorage.setItem('user', JSON.stringify(user())); api.get.mockReset(); api.post.mockReset().mockResolvedValue({ status: 202, data: { data: domain } }); api.delete.mockReset().mockResolvedValue({ status: 202, data: { data: { ...domain, status: 'removing' } } }); });
it('uses scoped native endpoints and sends only allowed request bodies', async () => {
  await addProjectDomain(scope, 'example.com'); await verifyProjectDomain(scope, 'd'); await makePrimaryProjectDomain(scope, 'd'); await removeProjectDomain(scope, 'd');
  expect(api.post.mock.calls.map(call => call.slice(0, 2))).toEqual([['/tenant/project/domains', { hostname: 'example.com' }], ['/tenant/project/domains/d/verify', {}], ['/tenant/project/domains/d/primary', {}]]);
  expect(api.delete.mock.calls[0][0]).toBe('/tenant/project/domains/d');
  expect(api.post.mock.calls[0][2].headers['X-AutoTable-Expected-Project-ID']).toBe('p');
});
it.each(['project_developer', 'project_editor', 'project_viewer', 'project_support', 'tenant_owner'])('guards native domain writes for %s before dispatch', async role => {
  localStorage.setItem('user', JSON.stringify(user(role)));
  await expect(addProjectDomain(scope, 'example.com')).rejects.toThrow(/access|permission/i);
  expect(() => validateManagementWriteURL('/tenant/project/domains/d/verify', 'post')).toThrow();
  expect(api.post).not.toHaveBeenCalled();
});
it('separates query caches by stable ownership and management account', () => {
  const one = domainQueryOptions(scope).queryKey;
  expect(domainQueryOptions({ ...scope, projectId: 'replacement' }).queryKey).not.toEqual(one);
  localStorage.setItem('user', JSON.stringify({ ...user(), id: 'other-user' }));
  expect(domainQueryOptions(scope).queryKey).not.toEqual(one);
});
it('aborts and rejects a delayed response after the workspace changes', async () => {
  let finish!: (result: unknown) => void;
  api.get.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = domainQueryOptions(scope).queryFn({ signal: new AbortController().signal });
  const signal = api.get.mock.calls[0][1].signal as AbortSignal;
  localStorage.setItem('user', JSON.stringify({ ...user(), projectId: 'replacement' }));
  window.dispatchEvent(new Event('management-context-updated'));
  expect(signal.aborted).toBe(true);
  finish({ data: { data: { items: [domain], total: 1, page: 1, limit: 100, allowance: { projectLimit: 10, tenantLimit: 100 } } } });
  await expect(pending).rejects.toThrow(/changed|access/i);
});
it('polls queued work but stops for active, paused and quarantined claims', () => {
  const poll = domainQueryOptions(scope).refetchInterval;
  expect(poll({ state: { data: { items: [domain] } } })).toBe(3000);
  for (const operationState of ['idle', 'paused', 'quarantined', 'failed']) expect(poll({ state: { data: { items: [{ ...domain, status: 'active', operationState }] } } })).toBe(false);
});
it('aborts an accepted write response when the project or role changes during dispatch', async () => {
  let finish!: (result: unknown) => void;
  api.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = addProjectDomain(scope, 'example.com');
  const signal = api.post.mock.calls[0][2].signal as AbortSignal;
  localStorage.setItem('user', JSON.stringify(user('project_viewer')));
  window.dispatchEvent(new Event('management-context-updated'));
  expect(signal.aborted).toBe(true);
  finish({ status: 202, data: { data: domain } });
  await expect(pending).rejects.toThrow(/access|changed/i);
});
