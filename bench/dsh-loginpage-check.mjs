import { chromium, devices } from 'playwright';
const log = (...a) => console.log('[login]', ...a);
const iphone = devices['iPhone 14'];
const browser = await chromium.launch();
const ctx = await browser.newContext({ ...iphone });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' -> ' + (r.failure()?.errorText || '?')));
try {
  const resp = await page.goto('https://dsh.romiltec.it/', { waitUntil: 'networkidle', timeout: 30000 });
  log('final URL:', page.url());
  log('status ultima risposta nav:', resp?.status());
  await page.waitForTimeout(2000);
  const title = await page.title();
  log('title:', JSON.stringify(title));
  const bodyText = (await page.locator('body').innerText().catch(() => '')).trim();
  log('body text length:', bodyText.length, JSON.stringify(bodyText.slice(0, 200)));
  const inputs = await page.locator('input').count();
  const buttons = await page.locator('button').count();
  log('input fields:', inputs, '| buttons:', buttons);
  await page.screenshot({ path: '/tmp/claude-0/login-mobile-check.png' });
  log('screenshot salvato');
} catch (e) {
  log('ERRORE nav:', e.message.slice(0, 300));
  await page.screenshot({ path: '/tmp/claude-0/login-mobile-FAIL.png' }).catch(() => {});
} finally {
  if (errors.length) log('errori browser (' + errors.length + '):', errors.slice(0, 8));
  else log('nessun errore browser');
  await browser.close();
}
