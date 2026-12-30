// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import TenantSecurityPage from "./TenantSecurityPage";
import * as api from "../utils/api/tenantSecurity";
const state=vi.hoisted(()=>({scope:"tenant",roles:["tenant_owner"]}));
vi.mock('../context/User.context',()=>({useUserContext:()=>({user:{id:'owner',tenantId:'tenant',roleScope:state.scope,roles:state.roles}})}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(s:string)=>s})}));
vi.mock('../utils/api/tenantSecurity',async original=>({...await original<typeof import('../utils/api/tenantSecurity')>(),fetchTenantSecurity:vi.fn(),fetchTenantSecurityHistory:vi.fn(),saveTenantSecurity:vi.fn()}));
beforeEach(()=>{vi.clearAllMocks();state.scope='tenant';state.roles=['tenant_owner'];vi.mocked(api.fetchTenantSecurity).mockResolvedValue({policy:{version:0,mfaMode:'off'},actorMfaEnabled:true,enrollmentAvailable:true,plan:{key:'pro',name:'Pro',mfa:true,historyDays:30}});vi.mocked(api.fetchTenantSecurityHistory).mockResolvedValue({items:[]});});
function mount(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><MemoryRouter><TenantSecurityPage/></MemoryRouter></QueryClientProvider>);return client;}
async function fillAndSave(){
 const user=userEvent.setup();await user.click(await screen.findByRole('combobox',{name:'Who must use MFA'}));await user.click(screen.getByRole('option',{name:'All workspace members'}));
 await user.type(screen.getByLabelText('Current password'),'PRIVATE-PASSWORD');await user.type(screen.getByLabelText('Fresh authenticator or recovery code'),'RECOVERY-CODE');await user.click(screen.getByRole('button',{name:'Save MFA requirement'}));
 return user;
}
it.each(['member','project'])('does not fetch security configuration for a %s workspace',scope=>{
 if(scope==='member')state.roles=['tenant_member'];else state.scope='project';mount();expect(screen.getByRole('alert')).toHaveTextContent('owner or administrator');expect(api.fetchTenantSecurity).not.toHaveBeenCalled();
});
it('requires the administrator to enroll before enabling a policy',async()=>{
 vi.mocked(api.fetchTenantSecurity).mockResolvedValue({policy:{version:0,mfaMode:'off'},actorMfaEnabled:false,enrollmentAvailable:true,plan:{key:'pro',name:'Pro',mfa:true,historyDays:30}});mount();expect(await screen.findByText(/Set up your own two-factor/)).toBeInTheDocument();expect(screen.getByRole('button',{name:'Save MFA requirement'})).toBeDisabled();expect(screen.getByRole('link',{name:'Open account security'})).toHaveAttribute('href','/account/security');
});
it('saves a versioned policy without caching reauthentication secrets',async()=>{
 vi.mocked(api.saveTenantSecurity).mockResolvedValue({version:1,mfaMode:'all'});const client=mount();await fillAndSave();
 await waitFor(()=>expect(screen.getByLabelText('Current password')).toHaveValue(''));
 expect(api.saveTenantSecurity).toHaveBeenCalledWith('all',0,'PRIVATE-PASSWORD','RECOVERY-CODE');
 expect(client.getMutationCache().getAll()).toHaveLength(0);expect(JSON.stringify(client.getQueryCache().getAll().map(q=>q.state.data))).not.toContain('PRIVATE');expect(JSON.stringify(client.getQueryCache().getAll().map(q=>q.state.data))).not.toContain('RECOVERY');
});
it('shows stale edits and reloads the current version without replaying a code',async()=>{
 vi.mocked(api.saveTenantSecurity).mockRejectedValue({response:{status:409,data:{data:{code:'security_policy_changed'}}}});mount();const user=await fillAndSave();
 expect(await screen.findByRole('alert')).toHaveTextContent('Reload the settings');vi.mocked(api.fetchTenantSecurity).mockResolvedValue({policy:{version:2,mfaMode:'admins'},actorMfaEnabled:true,enrollmentAvailable:true,plan:{key:'pro',name:'Pro',mfa:true,historyDays:30}});await user.click(screen.getByRole('button',{name:'Reload policy'}));await waitFor(()=>expect(screen.getByLabelText('Current password')).toHaveValue(''));expect(api.saveTenantSecurity).toHaveBeenCalledTimes(1);
});
it('clears entered factors when the management session expires',async()=>{
 vi.mocked(api.saveTenantSecurity).mockRejectedValue({response:{status:401}});mount();await fillAndSave();expect(await screen.findByRole('link',{name:'Sign in again'})).toBeInTheDocument();expect(screen.getByLabelText('Current password')).toHaveValue('');expect(screen.getByLabelText('Fresh authenticator or recovery code')).toHaveValue('');
});
it('blocks a new requirement on Starter but lets an existing one be turned off',async()=>{
 vi.mocked(api.fetchTenantSecurity).mockResolvedValue({policy:{version:1,mfaMode:'all'},actorMfaEnabled:true,enrollmentAvailable:true,plan:{key:'starter',name:'Starter',mfa:false,historyDays:0}});
 vi.mocked(api.saveTenantSecurity).mockResolvedValue({version:2,mfaMode:'off'});mount();const user=userEvent.setup();
 expect(await screen.findByRole('status',{name:'Plan upgrade required'})).toBeInTheDocument();
 await user.type(screen.getByLabelText('Current password'),'password');await user.type(screen.getByLabelText('Fresh authenticator or recovery code'),'code');
 await user.click(screen.getByRole('combobox',{name:'Who must use MFA'}));await user.click(screen.getByRole('option',{name:'Workspace owners and admins'}));
 expect(screen.getByRole('button',{name:'Save MFA requirement'})).toBeDisabled();
 await user.click(screen.getByRole('combobox',{name:'Who must use MFA'}));await user.click(screen.getByRole('option',{name:'Optional for everyone'}));
 await user.click(screen.getByRole('button',{name:'Save MFA requirement'}));expect(api.saveTenantSecurity).toHaveBeenCalledWith('off',1,'password','code');
});
