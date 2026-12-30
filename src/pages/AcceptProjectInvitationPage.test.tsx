// @vitest-environment jsdom
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {MemoryRouter} from 'react-router-dom';
import {beforeEach,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({exchange:vi.fn(),resume:vi.fn(),reauth:vi.fn(),verify:vi.fn(),request:vi.fn(),accept:vi.fn(),cancel:vi.fn(),setUser:vi.fn(),navigate:vi.fn()}));
vi.mock('../utils/api/invitations',()=>({exchangeInvitation:state.exchange,resumeInvitation:state.resume,reauthenticateInvitationAccount:state.reauth,verifyInvitationEmail:state.verify,requestInvitationVerification:state.request,acceptProjectInvitation:state.accept,cancelInvitation:state.cancel}));
vi.mock('../context/User.context',()=>({useUserContext:()=>({setUser:state.setUser})}));
vi.mock('../utils/api/auth',()=>({useTenantLogout:()=>({tenantLogout:vi.fn()})}));
vi.mock('react-router-dom',async original=>({...await original<any>(),useNavigate:()=>state.navigate}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(s:string)=>s})}));
import AcceptProjectInvitationPage from './AcceptProjectInvitationPage';
const preview={stage:'choose_account',tenantName:'Tenant',projectName:'Inventory',role:'project_viewer',expiresAt:new Date().toISOString()};
beforeEach(()=>{localStorage.clear();vi.clearAllMocks();window.history.replaceState(null,'','/invitations/accept');state.exchange.mockResolvedValue(preview);state.resume.mockResolvedValue(preview)});
function show(){const client=new QueryClient();render(<QueryClientProvider client={client}><MemoryRouter><AcceptProjectInvitationPage/></MemoryRouter></QueryClientProvider>);return client}
it('immediately clears invitation secrets from history and never stores them or caches them',async()=>{window.history.replaceState(null,'','/invitations/accept?token=legacy#raw-secret');const client=show();expect(window.location.hash).toBe('');expect(window.location.search).toBe('');await screen.findByText('Inventory');expect(state.exchange).toHaveBeenCalledWith('raw-secret');expect(JSON.stringify(localStorage)).not.toContain('raw-secret');expect(JSON.stringify(client.getQueryCache().getAll())).not.toContain('raw-secret')});
it('resumes using the browser cookie after reload',async()=>{show();await screen.findByText('Inventory');expect(state.resume).toHaveBeenCalled();expect(state.exchange).not.toHaveBeenCalled()});
it('requires existing account credentials on the invitation page',async()=>{show();await screen.findByText('Inventory');fireEvent.click(screen.getByRole('button',{name:'Use existing account'}));fireEvent.change(screen.getByLabelText('Email'),{target:{value:'person@example.test'}});fireEvent.change(screen.getByLabelText('Password'),{target:{value:'account-password'}});state.reauth.mockResolvedValue({...preview,stage:'verify_email'});fireEvent.click(screen.getByRole('button',{name:'Verify account'}));await screen.findByRole('button',{name:'Send verification email'});expect(state.reauth).toHaveBeenCalledWith({email:'person@example.test',password:'account-password'});expect(screen.queryByLabelText('Password')).not.toBeInTheDocument()});
it('handles consumed acceptance response loss without replaying acceptance',async()=>{state.resume.mockResolvedValue({...preview,stage:'ready'});state.accept.mockRejectedValue({response:{data:{data:{code:'invitation_joined_sign_in_required'},message:'Invitation accepted. Sign in to open your project.'}}});show();fireEvent.click(await screen.findByRole('button',{name:'Join project'}));await screen.findByRole('link',{name:'Sign in'});expect(screen.queryByRole('button',{name:'Join project'})).not.toBeInTheDocument();expect(state.accept).toHaveBeenCalledTimes(1)});
it('creates only a user in the invited tenant and replaces the workspace',async()=>{const result={user:{id:'new-u',email:'new@example.test'},tenant:{id:'new-t',name:'Target tenant',slug:'target'},project:{id:'new-p',tenantId:'new-t',tenantSlug:'target',slug:'inventory',name:'Inventory'},allTenants:[],tenantRoles:['tenant_member'],roles:['project_viewer']};state.accept.mockResolvedValue(result);show();await screen.findByText('Inventory');fireEvent.click(screen.getByRole('button',{name:'Create new account'}));expect(screen.queryByLabelText(/Tenant/)).not.toBeInTheDocument();fireEvent.change(screen.getByLabelText('Name'),{target:{value:'New person'}});fireEvent.change(screen.getByLabelText('Password'),{target:{value:'new-account-password'}});fireEvent.click(screen.getByRole('button',{name:'Create account and join'}));await waitFor(()=>expect(state.navigate).toHaveBeenCalledWith('/collections',{replace:true}));expect(state.accept).toHaveBeenCalledWith({mode:'new',name:'New person',password:'new-account-password'});expect(state.setUser).toHaveBeenCalledWith(expect.objectContaining({tenantId:'new-t',projectId:'new-p',roles:['project_viewer']}));expect(localStorage.getItem('user')).not.toContain('new-account-password')});
it('requires explicit account switching for a mismatched signed-in account',async()=>{state.resume.mockResolvedValue({...preview,stage:'switch_account'});show();await screen.findByRole('button',{name:'Sign out and continue'});expect(screen.queryByRole('button',{name:'Join project'})).not.toBeInTheDocument();expect(state.accept).not.toHaveBeenCalled()});
it('shows an expired link without attempting account creation',async()=>{state.resume.mockRejectedValue({response:{data:{message:'This invitation is no longer available.'}}});show();expect(await screen.findByRole('alert')).toHaveTextContent('no longer available');expect(state.accept).not.toHaveBeenCalled()});
it('uses the independent verification code from the fragment and clears it',async()=>{window.history.replaceState(null,'','/invitations/accept#verification=independent-code');state.verify.mockResolvedValue({...preview,stage:'ready'});show();await screen.findByRole('button',{name:'Join project'});expect(state.verify).toHaveBeenCalledWith('independent-code');expect(window.location.hash).toBe('');expect(localStorage.length).toBe(0)});
it('returns an expired ownership proof to account sign-in without password recovery',async()=>{state.resume.mockResolvedValue({...preview,stage:'ready'});state.accept.mockRejectedValue({response:{data:{message:'Sign in again before joining.',data:{code:'invitation_reauthenticate'}}}});show();fireEvent.click(await screen.findByRole('button',{name:'Join project'}));await screen.findByRole('button',{name:'Verify account'});expect(screen.getByText(/Invitations cannot reset passwords/)).toBeInTheDocument()});

it('focuses a required factor above the submit button after a challenge and preserves the account credentials', async () => {
  state.reauth.mockRejectedValueOnce({response:{status:401,data:{message:'Enter your authenticator code or a recovery code.',data:{code:'mfa_required'}}}}).mockResolvedValue({...preview,stage:'verify_email'});
  show(); await screen.findByText('Inventory');
  fireEvent.click(screen.getByRole('button',{name:'Use existing account'}));
  fireEvent.change(screen.getByLabelText('Email'),{target:{value:'person@example.test'}});
  fireEvent.change(screen.getByLabelText('Password'),{target:{value:'account-password'}});
  fireEvent.click(screen.getByRole('button',{name:'Verify account'}));
  const factor = await screen.findByLabelText('Authenticator or recovery code');
  await waitFor(() => expect(factor).toHaveFocus());
  expect(factor).toBeRequired();
  expect(factor.compareDocumentPosition(screen.getByRole('button',{name:'Verify account'})) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
  expect(screen.getByLabelText('Password')).toHaveValue('account-password');
  fireEvent.change(factor,{target:{value:' 123456 '}});
  fireEvent.click(screen.getByRole('button',{name:'Verify account'}));
  await screen.findByRole('button',{name:'Send verification email'});
  expect(state.reauth).toHaveBeenLastCalledWith({email:'person@example.test',password:'account-password',mfaCode:'123456'});
});
