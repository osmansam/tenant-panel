import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { axiosClient } from './axiosClient';
import type { DomainScope, ProjectDomain, ProjectDomainPage } from '../../types/domains';
import { assertScopedManagementWrite, watchScopedManagementWrite } from '../managementWriteGuard';
import { managementWorkspaceKey } from '../managementSession';
import { apiErrorMessage } from './errorMessage';
const pinnedScope = (scope: DomainScope) => ({ tenant: scope.tenantSlug, project: scope.projectSlug, tenantId: scope.tenantId, projectId: scope.projectId });
const scopeHeaders = (scope: DomainScope) => ({ 'X-AutoTable-Expected-Tenant-ID': scope.tenantId, 'X-AutoTable-Expected-Project-ID': scope.projectId });
function path(scope: DomainScope) { return `/${encodeURIComponent(scope.tenantSlug)}/${encodeURIComponent(scope.projectSlug)}/domains`; }
export const domainQueryKey = (scope: DomainScope, session = managementWorkspaceKey()) => ['project-domains', scope.tenantId, scope.projectId, scope.tenantSlug, scope.projectSlug, session] as const;
function assertCurrent(scope: DomainScope, session: string, write = false) {
  assertScopedManagementWrite(pinnedScope(scope), write ? 'project.domains.manage' : 'project.domains.read');
  if (session !== managementWorkspaceKey()) throw new Error('Management workspace changed. Reopen Domains.');
}
export function domainQueryOptions(scope: DomainScope, page = 1) {
  const session = managementWorkspaceKey();
  return {
    queryKey: [...domainQueryKey(scope, session), page],
    queryFn: async ({ signal }: { signal: AbortSignal }): Promise<ProjectDomainPage> => {
      assertCurrent(scope, session);
      const pending = watchScopedManagementWrite(pinnedScope(scope), 'project.domains.read', signal);
      try {
        const response = await axiosClient.get(path(scope), { params: { page, limit: 100 }, headers: scopeHeaders(scope), signal: pending.signal });
        assertCurrent(scope, session);
        if (pending.signal.aborted) throw new Error('Management workspace changed. Reopen Domains.');
        const result = response.data.data as ProjectDomainPage;
        if (!result || !Array.isArray(result.items) || result.items.some(d => d.tenantId !== scope.tenantId || d.projectId !== scope.projectId)) throw new Error('Domains belong to another workspace. Reload the project.');
        return result;
      } finally { pending.dispose(); }
    },
    refetchInterval: (query: { state: { data?: Pick<ProjectDomainPage, 'items'> } }) => query.state.data?.items.some(d => ['queued', 'in_flight', 'reconciling'].includes(d.operationState)) ? 3000 : false,
  };
}
export function useProjectDomains(scope: DomainScope, page = 1) { return useQuery(domainQueryOptions(scope, page)); }
async function mutateDomain(scope: DomainScope, action: 'add' | 'verify' | 'primary' | 'remove', value: string): Promise<ProjectDomain> {
  const session = managementWorkspaceKey();
  assertCurrent(scope, session, true);
  const pending = watchScopedManagementWrite(pinnedScope(scope), 'project.domains.manage');
  try {
    const config = { headers: scopeHeaders(scope), signal: pending.signal };
    const url = action === 'add' ? path(scope) : `${path(scope)}/${encodeURIComponent(value)}${action === 'remove' ? '' : `/${action}`}`;
    const response = action === 'remove' ? await axiosClient.delete(url, config) : await axiosClient.post(url, action === 'add' ? { hostname: value } : {}, config);
    assertCurrent(scope, session, true);
    if (pending.signal.aborted) throw new Error('Management workspace changed. Reopen Domains.');
    const result = response.data.data as ProjectDomain;
    if (!result || result.tenantId !== scope.tenantId || result.projectId !== scope.projectId) throw new Error('Domain scope changed. Reload the project.');
    return result;
  } finally { pending.dispose(); }
}
export const addProjectDomain = (s: DomainScope, hostname: string) => mutateDomain(s, 'add', hostname);
export const verifyProjectDomain = (s: DomainScope, id: string) => mutateDomain(s, 'verify', id);
export const makePrimaryProjectDomain = (s: DomainScope, id: string) => mutateDomain(s, 'primary', id);
export const removeProjectDomain = (s: DomainScope, id: string) => mutateDomain(s, 'remove', id);
function useDomainMutation(scope: DomainScope, operation: (scope: DomainScope, input: string) => Promise<ProjectDomain>) {
  const client = useQueryClient();
  const key = domainQueryKey(scope);
  return useMutation({ mutationFn: (input: string) => operation(scope, input), onSuccess: () => client.invalidateQueries({ queryKey: key }) });
}
export const useAddProjectDomain = (s: DomainScope) => useDomainMutation(s, addProjectDomain);
export const useVerifyProjectDomain = (s: DomainScope) => useDomainMutation(s, verifyProjectDomain);
export const useMakePrimaryProjectDomain = (s: DomainScope) => useDomainMutation(s, makePrimaryProjectDomain);
export const useRemoveProjectDomain = (s: DomainScope) => useDomainMutation(s, removeProjectDomain);
export function domainErrorMessage(error: unknown): string {
  const response = (error as { response?: { status?: number; headers?: Record<string, string> } })?.response;
  if (response?.status === 404) return 'Domains are not enabled or this domain is no longer available. Refresh to check.';
  const message = apiErrorMessage(error, 'Domain request failed. Try again.');
  const delay = response?.headers?.['retry-after'];
  return response?.status === 429 && delay && /^\d+$/.test(delay) ? `${message}. Try again in ${delay} seconds.` : message;
}
