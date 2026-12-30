// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { UserContextProvider } from "../context/User.context";
import { PrivateRoutes } from "./PrivateRoutes";
const state=vi.hoisted(()=>({get:vi.fn()}));
vi.mock('../utils/api/axiosClient',()=>({axiosClient:{get:state.get}}));
vi.mock('react-i18next',()=>({useTranslation:()=>({t:(s:string)=>s})}));
beforeEach(()=>{vi.clearAllMocks();localStorage.clear();state.get.mockImplementation((path:string)=>{
 if(path.startsWith('/company/'))return Promise.reject({response:{status:403,data:{data:{code:'mfa_enrollment_required'}}}});
 return Promise.resolve({data:path.endsWith('/session')?{authenticated:true,user:{id:'user'},tenantId:'tenant',roles:['tenant_member'],mfaEnrollmentRequired:true}:{data:{user:{id:'user',email:'user@example.test'}}}});
});});
function mount(project=false){
 localStorage.setItem('user',JSON.stringify({id:'user',email:'user@example.test',tenantId:'tenant',tenantSlug:'company',roleScope:project?'project':'tenant',...(project?{projectId:'project',projectSlug:'inventory'}:{})}));
 localStorage.setItem('currentTenant',JSON.stringify({id:'tenant',name:'Company',slug:'company'}));
 if(project)localStorage.setItem('currentProject',JSON.stringify({id:'project',name:'Inventory',slug:'inventory',tenantSlug:'company'}));
 const client=new QueryClient();client.setQueryData(['protected-project-data'],{sensitive:true});
 render(<QueryClientProvider client={client}><UserContextProvider><MemoryRouter initialEntries={['/projects']}><Routes><Route element={<PrivateRoutes/>}><Route path='/projects' element={<h1>Business workspace</h1>}/><Route path='/account/security' element={<h1>Enroll MFA</h1>}/></Route><Route path='/login' element={<h1>Password login</h1>}/></Routes></MemoryRouter></UserContextProvider></QueryClientProvider>);
 return client;
}
it('guides a restricted tenant member to enrollment and clears protected cached data',async()=>{
 const client=mount();expect(await screen.findByRole('heading',{name:'Enroll MFA'})).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Business workspace'})).not.toBeInTheDocument();expect(client.getQueryData(['protected-project-data'])).toBeUndefined();
});
it('moves an existing project workspace to its matching tenant enrollment page',async()=>{
 mount(true);expect(await screen.findByRole('heading',{name:'Enroll MFA'})).toBeInTheDocument();expect(screen.queryByRole('heading',{name:'Password login'})).not.toBeInTheDocument();expect(localStorage.getItem('currentProject')).toBeNull();expect(JSON.parse(localStorage.getItem('user')!).roleScope).toBe('tenant');
});
