import { mkdirSync } from 'fs';
import { resolve } from 'path';
const browserTest = process.env.IPA_ADMIN_WEB_URL ? it : it.skip;
jest.setTimeout(120000);
describe('Practice Admin: English editors, shared media UX and management navigation fixtures', () => {
  const open = async (path: string, narrow = false) => {
    const { chromium } = require(process.env.IPA_PLAYWRIGHT_MODULE || 'playwright');
    const browser = await chromium.launch({ executablePath: process.env.IPA_BROWSER_EXECUTABLE, headless: true });
    const context = await browser.newContext({ viewport: narrow ? { width: 430, height: 900 } : { width: 1440, height: 1000 } });
    await context.addInitScript(() => { localStorage.setItem('lingosphere_access_token', 'ux-test'); localStorage.setItem('i18nextLng', 'en'); });
    const page = await context.newPage(), errors: string[] = []; page.setDefaultTimeout(15000); page.on('pageerror', error => errors.push(error.message));
    let failLibrary = false, libraryQueries: URL[] = [];
    await page.route('**/*', async route => {
      const req = route.request(); if (!['xhr', 'fetch'].includes(req.resourceType())) return route.continue();
      const url = new URL(req.url()), p = url.pathname;
      const json = (body: unknown, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (p.endsWith('/auth/me') || p.includes('/profile')) return json({ user_id: 'admin-test', email: 'admin@test.local', full_name: 'Admin', role: 'ADMIN' });
      if (p.endsWith('/practice/contexts')) return json([{ _id: '507f1f77bcf86cd799439011', name_en: 'Travel', name_vi: 'Du lịch', code: 'TRAVEL', level: 0 }]);
      if (p.endsWith('/media/admin/library')) { libraryQueries.push(url); if (failLibrary) return json({ message: 'Library temporarily offline' }, 503); return json({ items: [], pagination: { total: 0, page: 1, totalPages: 0 } }); }
      if (p.includes('/target-options/')) return json({ items: [] });
      if (p.endsWith('/tree') || p.endsWith('/grammar-options') || (p.endsWith('/topics') && !p.includes('/admin/')) || p.endsWith('/phonetics')) return json([]);
      if (p.includes('/admin/') || p.includes('/courses') || p.includes('/users') || p.includes('/vocabulary')) return json({ items: [], pagination: { total: 0, totalPages: 0, page: 1, limit: 10 }, total: 0 });
      return json([]);
    });
    await page.goto(process.env.IPA_ADMIN_WEB_URL + path);
    return { page, browser, errors, libraryQueries, failLibrary: (value: boolean) => { failLibrary = value; } };
  };
  for (const module of ['listening', 'speaking', 'writing', 'reading', 'ipa', 'grammar']) browserTest(`${module}: English form labels, actions and dirty-close confirmation`, async () => {
    const test = await open('/practice/' + module);
    try {
      const { page } = test;
      if (module === 'grammar') await page.getByRole('button', { name: /Practice Question Bank/ }).click();
      if (module === 'ipa') await page.getByRole('tab', { name: 'IPA Exercises', exact: true }).click();
      const button = page.getByRole('button', { name: module === 'grammar' ? '+ Add Topic' : 'Add Exercise', exact: true }); await button.click();
      const drawer = page.locator('.ant-drawer'); await drawer.locator('.ant-drawer-footer').getByRole('button', { name: 'Close', exact: true }).waitFor();
      const label = module === 'grammar' ? 'English name' : 'Title'; await drawer.getByLabel(label, { exact: true }).fill('English draft');
      expect(await drawer.getByRole('button', { name: module === 'grammar' ? 'Save and activate' : 'Save and publish', exact: true }).count()).toBe(1);
      if (module === 'speaking') await drawer.getByLabel('Grammar targets', { exact: true }).waitFor();
      await drawer.locator('.ant-drawer-footer').getByRole('button', { name: 'Close', exact: true }).click(); await page.locator('.ant-modal-confirm-title').filter({ hasText: 'Discard unsaved changes?' }).waitFor();
      await page.locator('.ant-modal-confirm').getByRole('button', { name: 'Continue editing', exact: true }).click(); expect(await drawer.getByLabel(label, { exact: true }).inputValue()).toBe('English draft'); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  browserTest('English column filter and media library error/retry/search work at a narrow viewport', async () => {
    const test = await open('/practice/listening', true);
    try {
      const { page } = test;
      await page.getByRole('columnheader', { name: /Title/ }).first().locator('.ant-table-filter-trigger').click(); await page.getByLabel('Column filter', { exact: true }).waitFor(); await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Add Exercise', exact: true }).click(); expect(await page.locator('.ant-drawer').getByLabel('Transcript (English)', { exact: true }).count()).toBe(1); test.failLibrary(true);
      await page.locator('.ant-drawer').getByRole('button', { name: 'Choose from library', exact: true }).first().click(); await page.locator('.ant-modal').getByText('Could not load library', { exact: true }).waitFor();
      test.failLibrary(false); await page.locator('.ant-modal').getByRole('button', { name: 'Retry', exact: true }).click(); await page.locator('.ant-modal').getByText('No matching data found', { exact: true }).waitFor();
      await page.getByPlaceholder('Search filename or description…', { exact: true }).fill('lesson'); await page.waitForTimeout(450); expect(test.libraryQueries.at(-1).searchParams.get('search')).toBe('lesson'); expect(test.libraryQueries.at(-1).searchParams.get('kind')).toBe('AUDIO');
      const box = await page.locator('.ant-modal').boundingBox(); expect(box.width).toBeLessThanOrEqual(430);
      mkdirSync(resolve('../.tmp/remaining-practice'), { recursive: true }); await page.screenshot({ path: resolve('../.tmp/remaining-practice/english-library-narrow.png'), fullPage: true }); expect(test.errors).toEqual([]);
    } finally { await test.browser.close(); }
  });
  for (const path of ['/courses', '/vocabulary', '/users']) browserTest(`management smoke fixture: ${path} loads without a runtime exception`, async () => {
    const test = await open(path); try { await test.page.locator('main').waitFor(); await test.page.waitForTimeout(500); expect(test.errors).toEqual([]); } finally { await test.browser.close(); }
  });
});
