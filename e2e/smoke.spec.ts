import { test as base, expect, type Page, type APIRequestContext } from '@playwright/test';
import { readFileSync, writeFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';

type Seed = { tenantId: string; projectId: string; secondProjectId: string; inactiveProjectId: string; pageId: string; memberId: string };
const api = 'http://127.0.0.1:4174';
const password = 'Smoke-password-123!';
const fixtureHeaders = () => ({ 'X-E2E-Key': JSON.parse(readFileSync('output/playwright/fixture.json', 'utf8')).key });
const test = base.extend<{ seed: Seed }>({
  seed: async ({ request }, use) => {
    const response = await request.post(`${api}/__e2e/reset`, { headers: fixtureHeaders() });
    expect(response.ok(), await response.text()).toBeTruthy();
    await use(await response.json());
  },
});
// Every journey gets an empty browser context and a newly seeded disposable DB.
test.beforeEach(async ({ seed }) => { expect(seed.projectId).toMatch(/^[a-f0-9]{24}$/); });
async function login(page: Page, email = 'owner@example.test') {
  await page.goto('/login');
  await page.getByLabel(/^Email/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole('button', { name: 'Login', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByRole('button', { name: 'Logout', exact: true }).first()).toBeVisible();
}
async function openProject(page: Page, name = 'Inventory') {
  await page.goto('/projects');
  await page.getByRole('button', { name: `Switch to ${name}`, exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
}
async function createInvitation(request: APIRequestContext, projectId: string, email: string) {
  const login = await request.post(`${api}/api/v1/tenant/auth/login`, { data: { email: 'owner@example.test', password } });
  expect(login.ok(), await login.text()).toBeTruthy();
  const response = await request.post(`${api}/api/v1/tenant/projects/${projectId}/invitations`, { headers: { 'Idempotency-Key': crypto.randomUUID(), Origin: 'http://127.0.0.1:4173' }, data: { email, role: 'project_viewer' } });
  expect(response.status(), await response.text()).toBe(202);
  return invitationPath(request, email);
}
async function invitationPath(request: APIRequestContext, email: string) {
  const response = await request.get(`${api}/__e2e/mail`, { headers: fixtureHeaders(), params: { email } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const mail = await response.json() as { textBody: string };
  const link = mail.textBody.split('\n').find(line => line.startsWith('https://'));
  expect(link, 'Production delivery worker must produce an invitation email').toBeTruthy();
  const url = new URL(link!);
  return `${url.pathname}${url.hash}`;
}
async function selectRole(page: Page, label: string) {
  await page.getByRole('combobox', { name: 'Role', exact: true }).click();
  await page.getByRole('option', { name: label, exact: true }).click();
}

test('01 login and logout clear both tenant and project sessions', async ({ page, seed }) => {
  await login(page); await openProject(page);
  const secondTab = await page.context().newPage();
  await secondTab.goto('/members');
  await expect(secondTab.getByRole('heading', { name: 'Project members', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Logout', exact: true }).first().click();
  await expect(page).toHaveURL(/\/login$/);
  expect(await page.evaluate(() => localStorage.getItem('user'))).toBeNull();
  for (const path of ['/tenant/auth/session', '/smoke/inventory/tenant-auth/session']) {
    const response = await page.request.get(`${api}/api/v1${path}`);
    if (path === '/tenant/auth/session') { expect(response.status()).toBe(200); expect((await response.json()).authenticated).toBe(false); }
    else expect(response.status()).toBe(401);
  }
  await secondTab.reload();
  await expect(secondTab).toHaveURL(/\/login$/);
  await secondTab.close();
  expect(seed.projectId).toBeTruthy();
});

test('02 temporary 503 preserves workspace; expired session returns to login', async ({ page }) => {
  await login(page); await openProject(page);
  const stored = await page.evaluate(() => localStorage.getItem('currentProject'));
  await page.route('**/tenant-auth/session', route => route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': 'http://127.0.0.1:4173', 'Access-Control-Allow-Credentials': 'true' }, json: { message: 'Injected dependency outage' } }));
  await page.reload();
  await expect(page.getByRole('alert').filter({ hasText: 'Unable to verify workspace access' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('currentProject'))).toBe(stored);
  await page.unroute('**/tenant-auth/session'); await page.reload();
  await expect(page.getByRole('button', { name: 'Logout', exact: true }).first()).toBeVisible();
  // Removing real HttpOnly credentials simulates a fully expired browser session.
  await page.context().clearCookies(); await page.reload();
  await expect(page).toHaveURL(/\/login$/);
});

test('03 new account accepts emailed invitation and receives project scope', async ({ browser, request, seed }) => {
  const path = await createInvitation(request, seed.projectId, 'new@example.test');
  const context = await browser.newContext(); const page = await context.newPage();
  try {
    await page.goto(`http://127.0.0.1:4173${path}`);
    await page.getByRole('button', { name: 'Create new account', exact: true }).click();
    await page.getByLabel('Name', { exact: true }).fill('New Collaborator');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Create account and join', exact: true }).click();
    await expect(page).toHaveURL(/\/collections$/);
    const session = await page.request.get(`${api}/api/v1/smoke/inventory/tenant-auth/session`);
    expect(session.ok(), await session.text()).toBeTruthy();
    expect(JSON.stringify(await session.json())).toContain('project_viewer');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('currentProject') || '{}').id)).toBe(seed.projectId);
  } finally { await context.close(); }
});

test('04 existing verified account reauthenticates and joins emailed invitation', async ({ browser, request, seed }) => {
  const path = await createInvitation(request, seed.projectId, 'existing@example.test');
  const context = await browser.newContext(); const page = await context.newPage();
  try {
    await page.goto(`http://127.0.0.1:4173${path}`);
    await page.getByRole('button', { name: 'Use existing account', exact: true }).click();
    await page.getByLabel('Email', { exact: true }).fill('existing@example.test');
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Verify account', exact: true }).click();
    await page.getByRole('button', { name: 'Join project', exact: true }).click();
    await expect(page).toHaveURL(/\/collections$/);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('user') || '{}').email)).toBe('existing@example.test');
    const response = await page.request.get(`${api}/api/v1/smoke/inventory/tenant-auth/session`);
    expect(response.ok(), await response.text()).toBeTruthy();
  } finally { await context.close(); }
});

test('05 wrong account must sign out before invited account can join', async ({ page, request, seed }) => {
  const path = await createInvitation(request, seed.projectId, 'existing@example.test');
  await login(page); await openProject(page); await page.goto(path);
  await expect(page.getByText('A different account is signed in.', { exact: false })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Join project', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Sign out and continue', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('existing@example.test');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Verify account', exact: true }).click();
  await page.getByRole('button', { name: 'Join project', exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('user') || '{}').email)).toBe('existing@example.test');
});

test('06 invite collaborator, change a member role and remove project access', async ({ page, request, seed }) => {
  await login(page); await page.goto(`/projects/${seed.projectId}/members`);
  await page.getByRole('button', { name: 'Invite collaborator', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('queued@example.test');
  await page.getByRole('button', { name: 'Queue invitation', exact: true }).click();
  await expect(page.getByText('queued@example.test', { exact: true })).toBeVisible();
  expect(await invitationPath(request, 'queued@example.test')).toContain('/invitations/accept#');
  await page.getByRole('tab', { name: /^Members/ }).click();
  const member = page.locator('article').filter({ hasText: 'member@example.test' });
  await member.getByRole('button', { name: 'Change role', exact: true }).click();
  await selectRole(page, 'Editor');
  await page.getByRole('button', { name: 'Save role', exact: true }).click();
  await expect(member).toContainText('Project editor');
  await member.getByRole('button', { name: 'Remove access', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(member).toContainText('disabled');
  await page.reload();
  await expect(page.locator('article').filter({ hasText: 'member@example.test' })).toContainText('disabled');
});

test('07 project switch changes live scope and inactive project stays disabled', async ({ page, seed }) => {
  await login(page); await page.goto('/projects');
  await expect(page.getByRole('button', { name: 'Archived', exact: true })).toBeDisabled();
  const denied = await page.request.post(`${api}/api/v1/tenant/auth/switch-project`, { headers: { Origin: 'http://127.0.0.1:4173' }, data: { projectId: seed.inactiveProjectId } });
  expect(denied.status()).toBe(403);
  await page.getByRole('button', { name: 'Switch to Inventory', exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  await page.getByRole('button', { name: 'Back to Tenant', exact: true }).first().click();
  await expect(page).toHaveURL(/\/projects$/);
  await page.getByRole('button', { name: 'Switch to Catalog', exact: true }).click();
  await expect(page).toHaveURL(/\/collections$/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('currentProject') || '{}').id)).toBe(seed.secondProjectId);
  const session = await page.request.get(`${api}/api/v1/smoke/catalog/tenant-auth/session`);
  expect(session.ok(), await session.text()).toBeTruthy();
});

test('08 designer edit and save survives backend reload', async ({ page, seed }) => {
  await login(page); await openProject(page); await page.goto('/pages');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('tab', { name: 'Page settings', exact: true }).click();
  await page.getByLabel('Page Name', { exact: true }).fill('Smoke Page Saved');
  const saved = page.waitForResponse(response => response.url().endsWith(`/admin/page/${seed.pageId}`) && response.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Save Page', exact: true }).click();
  expect((await saved).ok()).toBeTruthy();
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'View page details: Smoke Page Saved', exact: true })).toBeVisible();
  const response = await page.request.get(`${api}/api/v1/smoke/inventory/admin/page/${seed.pageId}`);
  expect(response.ok()).toBeTruthy(); expect(JSON.stringify(await response.json())).toContain('Smoke Page Saved');
});

test('12 creating a table persists enabled bulk actions without opening bulk settings', async ({ page, seed }) => {
  await login(page); await openProject(page);
  const created = await page.request.post(`${api}/api/v1/smoke/inventory/container/`, {
    headers: { Origin: 'http://127.0.0.1:4173' },
    data: { schemaName: 'bulk_products', fields: [{ name: 'title', type: 'string' }], routes: {} },
  });
  expect(created.status(), await created.text()).toBe(201);
  await page.reload();
  await page.goto('/pages');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  await page.getByRole('button', { name: /^Section 1\s*,/ }).click();
  await page.getByTitle('Add component', { exact: true }).click();
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Bulk action regression');
  await page.getByRole('tab', { name: 'Data source', exact: true }).click();
  await page.getByRole('combobox', { name: 'Schema Name', exact: true }).click();
  await page.getByRole('option', { name: 'bulk_products', exact: true }).click();
  const saved = page.waitForResponse(response => response.url().endsWith(`/admin/page/${seed.pageId}`) && response.request().method() === 'PATCH');
  await page.getByRole('button', { name: 'Add Component', exact: true }).click();
  expect((await saved).ok()).toBeTruthy();
  await expect(page.getByText('All changes saved', { exact: true })).toBeVisible();
  await page.reload();
  const response = await page.request.get(`${api}/api/v1/smoke/inventory/admin/page/${seed.pageId}`);
  expect(response.ok()).toBeTruthy();
  const stored = (await response.json()).data.data;
  const table = stored.sections.flatMap((section: { grid?: { cells: Array<{ components: Array<{ title: string; table: unknown }> }> }; cells?: Array<{ components: Array<{ title: string; table: unknown }> }> }) =>
    (section.grid?.cells || section.cells || []).flatMap(cell => cell.components),
  ).find((component: { title: string }) => component.title === 'Bulk action regression').table;
  expect(table.bulkActions.edit).toMatchObject({ enabled: true, kind: 'update' });
  expect(table.bulkActions.edit.formFields).toEqual(expect.arrayContaining([expect.objectContaining({ formKey: 'title' })]));
  expect(table.bulkActions.delete).toMatchObject({ enabled: true, kind: 'delete' });
});

test('09 hard reload of project-id members URL restores verified permissions', async ({ page, seed }) => {
  await login(page); await page.goto(`/projects/${seed.projectId}/members`);
  await expect(page.getByRole('heading', { name: 'Project members', exact: true })).toBeVisible();
  await expect(page.getByText('member@example.test', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/projects/${seed.projectId}/members$`));
  await expect(page.getByRole('heading', { name: 'Project members', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Invite collaborator', exact: true })).toBeEnabled();
  await expect(page.getByText('member@example.test', { exact: true })).toBeVisible();
});

test('10 visual builder placed-component deep link and reload load the saved document', async ({ page, seed }) => {
  await login(page); await openProject(page);
  const deepLink = `/pages/visual-builder?page=${seed.pageId}&component=smoke-visual`;
  const loaded = page.waitForResponse(response => response.url().endsWith(`/admin/page/${seed.pageId}`) && response.request().method() === 'GET');
  await page.goto(deepLink);
  expect((await loaded).ok()).toBeTruthy();
  await expect(page.getByText('Edit placed visual section', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save copy to library', exact: true })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Save copy to library', exact: true })).toBeEnabled();
  await expect(page).toHaveURL(new RegExp(`/pages/visual-builder\\?page=${seed.pageId}&component=smoke-visual$`));
});

test('11 login, projects, pages, designer and members pass accessibility scans', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  async function scan(name: string) {
    // Measure settled colors, including focus/hover transitions and modal entrances.
    await page.evaluate(async () => {
      await Promise.all(document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().iterations)).map(animation => animation.finished.catch(() => undefined)));
    });
    const results = await new AxeBuilder({ page }).analyze();
    const reportPath = testInfo.outputPath(`axe-${name}.json`);
    writeFileSync(reportPath, JSON.stringify(results, null, 2));
    await testInfo.attach(`axe-${name}`, { path: reportPath, contentType: 'application/json' });
    expect.soft(results.violations, `Accessibility violations in ${name}`).toEqual([]);
  }

  await page.goto('/login');
  await expect(page.getByRole('button', { name: 'Login', exact: true })).toBeVisible();
  await scan('login');
  await login(page);
  await page.goto('/projects');
  await expect(page.getByRole('button', { name: 'Switch to Inventory', exact: true })).toBeVisible();
  await scan('projects');
  await openProject(page);
  await page.goto('/pages');
  await expect(page.getByRole('button', { name: 'View page details: Smoke Page', exact: true })).toBeVisible();
  await scan('pages');
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const section = page.getByRole('button', { name: /^Section 1\s*,/ });
  await section.focus();
  await page.keyboard.press('Enter');
  const selectCell = page.getByRole('button', { name: 'Select cell 1,1', exact: true });
  await selectCell.focus();
  await page.keyboard.press('Space');
  await expect(selectCell).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('spinbutton', { name: 'Row', exact: true })).toBeVisible();
  await scan('designer');
  const add = page.getByTitle('Add component', { exact: true });
  await add.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add Component', exact: true })).toBeVisible();
  await scan('component-editor');
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  await page.goto('/members');
  await expect(page.getByRole('heading', { name: 'Project members', exact: true })).toBeVisible();
  await scan('members');
  await page.getByRole('button', { name: 'Invite collaborator', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Queue invitation', exact: true })).toBeVisible();
  await scan('member-invitation');
});

test('plan and usage shows measured totals to workspace managers', async ({ page }, testInfo) => {
  await login(page);
  await page.getByRole('button', { name: 'Plan & usage', exact: true }).click();
  await expect(page).toHaveURL(/\/settings\/plan$/);
  await expect(page.getByRole('heading', { name: 'Plan & usage', exact: true })).toBeVisible();
  const projects = page.getByRole('progressbar', { name: 'Projects', exact: true });
  await expect(projects).toHaveAttribute('aria-valuemax', '3');
  await expect(page.getByRole('progressbar', { name: 'Records', exact: true })).toHaveAttribute('aria-valuemax', '20000');
  await page.screenshot({ path: testInfo.outputPath('plan-desktop.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(projects).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('plan-mobile.png') });
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations).toEqual([]);
});
