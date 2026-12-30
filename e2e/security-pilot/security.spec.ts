import { test as base, expect, type Page, type APIRequestContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
const fixture = () => JSON.parse(readFileSync('output/playwright/security-pilot/fixture.json', 'utf8')) as { edgePort: number; origin: string; issuer: string; controlKey: string; apiAddress: string; localPassword: string; idpPassword: string; clientSecret: string; clientId: string };
const test = base.extend({
  browser: async ({ playwright }, use) => {
    const f = fixture();
    const browser = await playwright.chromium.launch({ args: [`--host-resolver-rules=MAP panel.autotable.test 127.0.0.1:${f.edgePort}, MAP identity.autotable-idp.test 127.0.0.1:${f.edgePort}`, '--no-proxy-server'] });
    await use(browser); await browser.close();
  },
});
async function api(page: Page, path: string, payload?: unknown, method?: string) {
  return page.evaluate(async ({ path, payload, method }) => {
    const response = await fetch('/api/v1'+path, { method: method || (payload === undefined ? 'GET' : 'POST'), credentials: 'include', headers: { 'Content-Type': 'application/json' }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }) });
    return { status: response.status, data: await response.json() };
  }, { path, payload, method });
}
async function providerLogin(page: Page) {
  await expect(page).toHaveURL(/identity\.autotable-idp\.test/);
  await expect(page.locator('#password')).toBeVisible();
  if (await page.locator('#username').isVisible()) await page.locator('#username').fill('owner');
  else await expect(page.getByText('Please re-authenticate to continue')).toBeVisible();
  await page.locator('#password').fill(fixture().idpPassword);
  await page.locator('#kc-login').click();
  await expect(page).toHaveURL('https://panel.autotable.test/auth/sso/callback');
}
async function passwordLogin(page: Page, code?: string, email = 'owner@pilot.test', destination = /\/projects|\/dashboard/) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email); await page.getByPlaceholder('Enter your password').fill(fixture().localPassword);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  if (code) { await page.getByLabel('Authenticator or recovery code').fill(code); await page.getByRole('button', { name: 'Login', exact: true }).click(); }
  await expect(page).toHaveURL(destination);
}
async function setup(page: Page, request: APIRequestContext) {
  const f = fixture();
  const reset = await request.post(f.apiAddress+'/__pilot/reset', { headers: { 'X-Pilot-Key': f.controlKey } }); expect(reset.ok()).toBeTruthy();
  const ids = await reset.json() as { tenantId: string; otherTenantId: string; projectId: string };
  await passwordLogin(page);
  const enrollment = await api(page, '/tenant/auth/mfa/enroll', { password: f.localPassword }); expect(enrollment.status).toBe(200);
  const otp = await request.post(f.apiAddress+'/__pilot/otp', { headers: { 'X-Pilot-Key': f.controlKey }, data: { secret: enrollment.data.data.secret } });
  const confirmation = await api(page, '/tenant/auth/mfa/confirm', { enrollmentId: enrollment.data.data.id, code: (await otp.json()).code }); expect(confirmation.status).toBe(200);
  const codes = confirmation.data.data.recoveryCodes as string[]; expect(codes).toHaveLength(10);
  await page.goto('/settings/sso');
  await page.getByLabel('Issuer URL').fill(f.issuer); await page.getByLabel('Client ID').fill(f.clientId); await page.getByLabel('Client secret', { exact: true }).fill(f.clientSecret);
  await page.getByLabel('Allow company sign-in').check(); await page.getByRole('button', { name: 'Save company connection' }).click();
  await expect(page.getByLabel('Replace client secret (optional)')).toBeVisible();
  await page.goto('/account/security'); await page.getByRole('button', { name: 'Manage company identity' }).click();
  await page.locator('#sso-password').fill(f.localPassword); await page.locator('#sso-link-code').fill(codes[0]); await page.getByRole('button', { name: 'Link company identity', exact: true }).click();
  await providerLogin(page); await page.getByRole('button', { name: 'Finish company sign-in' }).click();
  await expect(page).toHaveURL(/\/account\/security/);
  await api(page, '/tenant/auth/logout', {}); await page.evaluate(() => localStorage.clear());
  return { ids, codes };
}
async function companyLogin(page: Page, code: string, replay?: string) {
  await page.goto('/login'); await page.getByRole('button', { name: 'Sign in with company SSO' }).click(); await page.getByLabel('Workspace slug').fill('pilot');
  await page.getByRole('button', { name: 'Continue to company sign-in' }).click(); await providerLogin(page);
  await page.getByRole('button', { name: 'Finish company sign-in' }).click();
  const input = page.getByLabel('Authenticator or recovery code'); await expect(input).toBeFocused();
  if (replay) { await input.fill(replay); await page.getByRole('button', { name: 'Finish company sign-in' }).click(); await expect(page.getByRole('alert')).toContainText('invalid or has already been used'); }
  await input.fill(code); await page.getByRole('button', { name: 'Finish company sign-in' }).click(); await expect(page).toHaveURL(/\/projects/);
  await expect(page.getByText('Pilot Inventory', { exact: true })).toBeVisible();
}
test('HTTPS SSO, local MFA, refresh, tenant boundaries and unlink work in a real browser', async ({ page, request, context }) => {
  const { ids, codes } = await setup(page, request); await companyLogin(page, codes[1], codes[0]);
  const cookies = await context.cookies('https://panel.autotable.test');
  for (const name of ['__Host-tenant_access_token','__Host-tenant_refresh_token']) {
    const cookie = cookies.find(c => c.name === name); expect(cookie).toMatchObject({ secure: true, httpOnly: true, sameSite: 'Lax', path: '/' });
    expect(await page.evaluate(() => document.cookie)).not.toContain(name);
  }
  expect(cookies.some(c => c.name.includes('management_sso'))).toBeFalsy();
  expect((await api(page,'/tenant/auth/session')).data.authenticated).toBe(true);
  expect((await api(page,'/tenant/auth/refresh',{})).status).toBe(200);
  expect((await api(page,'/tenant/auth/switch-tenant',{tenantId:ids.otherTenantId})).status).toBe(403);
  expect((await api(page,'/tenant/auth/switch-project',{projectId:ids.projectId})).status).toBe(200);
  expect((await api(page,'/pilot/inventory/tenant-auth/session')).status).toBe(200);
  await page.goto('/account/security'); await page.getByRole('button',{name:'Manage company identity'}).click();
  await page.locator('#sso-password').fill(fixture().localPassword); await page.locator('#sso-link-code').fill(codes[2]); await page.getByRole('button',{name:'Unlink company identity'}).click();
  await expect(page).toHaveURL(/\/login/);
  expect((await context.cookies('https://panel.autotable.test')).some(c=>c.name==='__Host-tenant_access_token')).toBeFalsy();
  expect((await api(page,'/tenant/auth/session')).data.authenticated).toBe(false);
});
test('membership removal and disabling the company connection reject the browser session', async ({page,request})=>{
  const { codes }=await setup(page,request); await companyLogin(page,codes[1]);
  const f=fixture();const removed=await request.post(f.apiAddress+'/__pilot/revoke-membership',{headers:{'X-Pilot-Key':f.controlKey}});expect(removed.status()).toBe(204);
  expect((await api(page,'/tenant/auth/session')).status).toBe(401);
  // Fresh disposable account state for the independent connection-revocation check.
  await page.evaluate(()=>localStorage.clear());await page.context().clearCookies();
  const fresh=await setup(page,request);await companyLogin(page,fresh.codes[1]);
  const config=await api(page,'/tenant/auth/sso/config');expect(config.status).toBe(200);
  const changed=await api(page,'/tenant/auth/sso/config',{issuer:f.issuer,clientId:f.clientId,clientSecret:'',enabled:false,version:config.data.data.connection.version},'PUT');expect(changed.status).toBe(200);
  expect((await api(page,'/tenant/auth/session')).status).toBe(401);expect((await api(page,'/tenant/auth/refresh',{})).status).toBe(401);
});

test('workspace MFA policy guides an unenrolled member through setup without a login loop',async({page,request,browser})=>{
  const {codes}=await setup(page,request);await passwordLogin(page,codes[1]);
  await page.goto('/settings/security');
  const policyMode=page.getByRole('combobox',{name:'Who must use MFA'});await policyMode.focus();await policyMode.press('ArrowDown');await page.getByRole('option',{name:'All workspace members'}).click();
  await page.locator('#policy-password').fill(fixture().localPassword);await page.locator('#policy-code').fill(codes[2]);await page.getByRole('button',{name:'Save MFA requirement'}).click();
  await expect(page.getByText('Optional for everyone → All workspace members',{exact:true})).toBeVisible();
  const memberContext=await browser.newContext({ignoreHTTPSErrors:true,baseURL:fixture().origin});const member=await memberContext.newPage();
  try{
    await passwordLogin(member,undefined,'member@pilot.test',/\/account\/security/);
    await expect(member.getByRole('status',{name:'Workspace MFA required'})).toBeVisible();
    expect((await api(member,'/tenant/projects/')).status).toBe(403);
    const enrollmentResponse=member.waitForResponse(response=>response.url().endsWith('/tenant/auth/mfa/enroll')&&response.request().method()==='POST');
    await member.locator('#security-password').fill(fixture().localPassword);await member.getByRole('button',{name:'Set up authenticator'}).click();
    const enrollment=(await (await enrollmentResponse).json()).data;
    const f=fixture();const otp=await request.post(f.apiAddress+'/__pilot/otp',{headers:{'X-Pilot-Key':f.controlKey},data:{secret:enrollment.secret}});
    await member.locator('#setup-code').fill((await otp.json()).code);
    const confirmed=member.waitForResponse(response=>response.url().endsWith('/tenant/auth/mfa/confirm')&&response.request().method()==='POST');await member.getByRole('button',{name:'Enable two-factor authentication'}).click();
    const recovery=(await (await confirmed).json()).data.recoveryCodes as string[];await expect(member.getByText(recovery[0],{exact:true})).toBeVisible();
    await member.getByRole('button',{name:'I saved my codes — continue'}).click();await expect(member).toHaveURL(/\/projects/);await expect(member.getByText('Pilot Inventory',{exact:true})).toBeVisible();
    expect((await api(member,'/tenant/projects/')).status).toBe(200);expect((await api(member,'/tenant/auth/security-policy/history')).status).toBe(403);
  }finally{await memberContext.close();}
});


test('production container startup and actual nginx proxy/log privacy checks pass', async ({ request }) => {
  test.skip(process.env.SECURITY_PILOT_CONTAINERS !== '1', 'Container-only hosting verification');
  const response = await request.post('http://127.0.0.1:4186/__container/verify-hosting', { headers: { 'X-Pilot-Key': fixture().controlKey }, timeout: 60000 });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ production: true, hosting: true });
});
