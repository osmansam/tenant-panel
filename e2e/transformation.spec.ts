import { test, expect } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
const api='http://127.0.0.1:4174';
const screenshots='output/playwright/transformation';
test('collection workspace preserves sections, edits real schemas, and adapts across viewports',async({page,request})=>{
  const key=JSON.parse(readFileSync('output/playwright/fixture.json','utf8')).key;
  expect((await request.post(`${api}/__e2e/reset`,{headers:{'X-E2E-Key':key}})).ok()).toBeTruthy();
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('/login'); await page.getByLabel(/^Email/).fill('owner@example.test');await page.getByLabel(/^Password/).fill('Smoke-password-123!');await page.getByRole('button',{name:'Login',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Smoke Tenant',exact:true})).toBeVisible();
  mkdirSync(screenshots,{recursive:true});await page.screenshot({path:`${screenshots}/after-overview-1440.png`,fullPage:true});
  await page.goto('/projects');await page.getByRole('button',{name:'Switch to Inventory',exact:true}).click();await expect(page).toHaveURL(/collections$/);
  for(const schemaName of ['orders','customers']) {const created=await page.request.post(`${api}/api/v1/smoke/inventory/container/`,{headers:{Origin:'http://127.0.0.1:4173'},data:{schemaName,fields:[{name:'reference',type:'string'},{name:'total',type:'number'}],routes:{}}});expect(created.status(),await created.text()).toBe(201);}
  await page.reload();await page.getByRole('button',{name:'orders',exact:true}).click();await expect(page).toHaveURL(/collections\/.+section=structured/);await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('tab',{name:'Workflows',exact:true}).click();await expect(page).toHaveURL(/section=workflows/);await page.reload();await expect(page.getByRole('tab',{name:'Workflows',exact:true})).toHaveAttribute('aria-selected','true');
  await page.getByRole('link',{name:'customers',exact:true}).click();await expect(page.getByRole('heading',{name:'customers',exact:true})).toBeVisible();await expect(page.getByRole('tab',{name:'Workflows',exact:true})).toHaveAttribute('aria-selected','true');
  await page.goBack();await expect(page.getByRole('heading',{name:'orders',exact:true})).toBeVisible();
  await page.getByRole('tab',{name:'Structured',exact:true}).click();await page.getByRole('tab',{name:'Structured',exact:true}).focus();await page.keyboard.press('ArrowRight');await expect(page.getByRole('tab',{name:'Endpoints',exact:true})).toBeFocused();
  await page.getByRole('tab',{name:'Structured',exact:true}).click();
  for(const width of [1280,1440,1920,768,390]) {await page.setViewportSize({width,height:1000});await expect(page.getByRole('heading',{name:'orders',exact:true})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`${screenshots}/after-collection-${width}.png`,fullPage:true});}
  await page.setViewportSize({width:1440,height:1000});
  const accessibility=await new AxeBuilder({page}).include('#main-content').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(accessibility.violations).toEqual([]);
  await page.getByRole('button',{name:'Add Field',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();
  // Existing child field editor stays connected to the real backend.
  const dialog=page.getByRole('dialog'); await dialog.getByLabel(/^Field Name/).fill('notes');await dialog.getByRole('button',{name:'Add Field',exact:true}).click();await expect(page.getByRole('dialog')).toHaveCount(0);await page.reload();await expect(page.getByText('notes',{exact:true}).first()).toBeVisible();
  await page.goto('/dashboard');await expect(page.getByRole('button',{name:'Open orders',exact:true})).toBeVisible();await page.screenshot({path:`${screenshots}/after-project-overview-1440.png`,fullPage:true});
});

test('visual editor stays bounded by the workspace and retains real preview controls',async({page,request})=>{
 const key=JSON.parse(readFileSync('output/playwright/fixture.json','utf8')).key;await request.post(`${api}/__e2e/reset`,{headers:{'X-E2E-Key':key}});
 await page.setViewportSize({width:1440,height:1000});await page.goto('/login');await page.getByLabel(/^Email/).fill('owner@example.test');await page.getByLabel(/^Password/).fill('Smoke-password-123!');await page.getByRole('button',{name:'Login',exact:true}).click();await expect(page.getByRole('heading',{name:'Smoke Tenant',exact:true})).toBeVisible();
 await page.goto('/projects');await page.getByRole('button',{name:'Switch to Inventory',exact:true}).click();await expect(page).toHaveURL(/collections$/);await expect(page.getByRole('heading',{name:'Inventory',exact:true})).toBeVisible();await page.goto('/pages/visual-builder');await page.getByRole('button',{name:'New design',exact:true}).click();await expect(page.getByRole('heading',{name:'Untitled design',exact:true})).toBeVisible();
 const canvas=await page.locator('.vb-host__editor').boundingBox();expect(canvas).not.toBeNull();expect(canvas!.y+canvas!.height).toBeLessThanOrEqual(1000);await page.screenshot({path:`${screenshots}/after-builder-1440.png`,fullPage:true});
 await page.getByRole('button',{name:'Preview',exact:true}).click();await expect(page.getByRole('button',{name:'Close preview',exact:true})).toBeVisible();await page.getByRole('button',{name:'Close preview',exact:true}).click();
});

test('admin workspaces retain context and fit desktop and mobile', async ({ page, request }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(10_000);
  const key = JSON.parse(readFileSync('output/playwright/fixture.json', 'utf8')).key;
  const reset = await request.post(`${api}/__e2e/reset`, { headers: { 'X-E2E-Key': key } });
  const seed = await reset.json();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/login');
  await page.getByLabel(/^Email/).fill('owner@example.test');
  await page.getByLabel(/^Password/).fill('Smoke-password-123!');
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Smoke Tenant', exact: true })).toBeVisible();
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Switch to Inventory', exact: true }).click();
  await expect(page).toHaveURL(/collections$/);
  await expect(page.getByRole('heading', { name: 'Inventory', exact: true })).toBeVisible();

  // Read-only display fixtures cover integrations unavailable in the isolated stack.
  // Every mutation and the authenticated project/session context stays on the real backend.
  const cors = { 'Access-Control-Allow-Origin': 'http://127.0.0.1:4173', 'Access-Control-Allow-Credentials': 'true' };
  const observe = { status: 'verified', checkedAt: '2026-12-15T12:00:00Z' };
  const domain = { id: 'domain-fixture', tenantId: seed.tenantId, projectId: seed.projectId, hostname: 'portal.example.test', status: 'active', operationState: 'idle', isPrimary: true, version: 1, ownershipStatus: observe, providerOwnershipStatus: observe, dnsStatus: observe, tlsStatus: observe, routingStatus: observe, dnsRecords: [{ type: 'CNAME', name: 'portal.example.test', value: 'inventory.platform.test' }], autoCheckCount: 0 };
  const outbound = { id: 'outbound-fixture', tenantId: seed.tenantId, projectId: seed.projectId, scope: 'project', name: 'Warehouse service', authType: 'bearer', allowedDomains: ['api.warehouse.example.test'], createdAt: '2026-12-15T12:00:00Z', updatedAt: '2026-12-15T12:00:00Z' };
  await page.route('**/api/v1/smoke/inventory/domains?*', route => route.request().method() === 'GET' ? route.fulfill({ headers: cors, json: { data: { items: [domain], total: 1, page: 1, limit: 100, allowance: { projectLimit: 10, tenantLimit: 100 }, platformHostname: 'inventory.platform.test' } } }) : route.continue());
  await page.route('**/api/v1/smoke/inventory/integrations/external-api-credentials', route => route.request().method() === 'GET' ? route.fulfill({ headers: cors, json: { data: { credentials: [outbound] } } }) : route.continue());
  await page.route('**/api/v1/tenant/integrations/external-api-credentials', route => route.request().method() === 'GET' ? route.fulfill({ headers: cors, json: { data: { credentials: [{ ...outbound, scope: 'tenant', name: 'Shared warehouse service', grantedProjectIds: [seed.projectId] }] } } }) : route.continue());
  await page.route('**/translations?*', route => route.request().method() === 'GET' ? route.fulfill({ headers: cors, json: { data: [{ translationKey: 'page.inventory.title', resourceType: 'page', sourceText: 'Inventory overview', translatedText: 'Bestandsübersicht', origin: 'manual', status: 'current' }, { translationKey: 'page.inventory.action', resourceType: 'page', sourceText: 'Add stock', translatedText: '', origin: 'untranslated', status: 'missing' }] } }) : route.continue());

  const capture = async (name: string) => {
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} fits ${width}px`).toBe(true);
      if (name === 'members' && width === 390) {
        expect((await page.getByRole('heading', { name: 'Smoke Owner', exact: true }).boundingBox())!.height).toBeLessThanOrEqual(24);
        expect((await page.locator('#main-content').getByText('owner@example.test', { exact: true }).boundingBox())!.height).toBeLessThanOrEqual(20);
      }
      await page.screenshot({ path: `${screenshots}/after-${name}-${width}.png`, fullPage: true, animations: 'disabled' });
      const result = await new AxeBuilder({ page }).include('#main-content').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(result.violations, `${name} accessibility at ${width}px`).toEqual([]);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
  };
  await page.goto('/members');
  await expect(page.getByRole('searchbox', { name: 'Search members' })).toBeVisible();
  await capture('members');
  await page.goto('/domains');
  await expect(page.getByRole('heading', { name: domain.hostname, exact: true })).toBeVisible();
  await capture('domains');
  await page.goto('/integrations');
  await expect(page.getByText(outbound.name, { exact: true })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search credentials', exact: true }).fill('missing-key');
  await expect(page.getByText('No matching credentials', { exact: true }).first()).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search credentials', exact: true }).clear();
  await capture('integrations');
  await page.goto('/settings');
  await expect(page.getByLabel('Display name', { exact: true })).toBeVisible();
  await page.getByLabel('Display name', { exact: true }).fill('Inventory workspace');
  await page.getByRole('tab', { name: 'Brand assets', exact: true }).click();
  await page.getByRole('tab', { name: 'Identity', exact: true }).click();
  await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('Inventory workspace');
  await capture('branding');
  await page.getByRole('button', { name: 'Discard changes', exact: true }).click();
  await page.goto('/localization');
  await page.getByRole('tab', { name: 'Languages', exact: true }).click();
  await page.getByRole('checkbox', { name: /Deutsch/ }).check();
  await page.getByRole('switch', { name: 'Generate missing translations with AI', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Save language settings', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Language settings saved' })).toBeVisible();
  await expect(page.locator('#main-content').getByText('2 locales', { exact: true })).toBeVisible();
  await page.getByRole('tab', { name: 'Translations', exact: true }).click();
  await expect(page.getByText('Inventory overview', { exact: true })).toBeVisible();
  await capture('localization');
  await page.getByRole('button', { name: 'Back to Tenant', exact: true }).first().click();
  await expect(page).toHaveURL(/\/projects$/);
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await page.goto('/external-apis');
  await expect(page.getByRole('heading', { name: 'Shared warehouse service', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Manage access for Shared warehouse service', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Disconnect Inventory from Shared warehouse service', exact: true })).toBeVisible();
  await capture('external-apis');
});
