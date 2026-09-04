import { chromium } from 'playwright';

const BASE = 'https://dsh.romiltec.it';
const shot = async (page, name) => page.screenshot({ path: `/tmp/claude-0/e2e-${name}.png`, fullPage: false });
const log = (...a) => console.log('[e2e]', ...a);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('response', r => { if (r.status() === 403) errors.push('HTTP 403: ' + r.url()); });

try {
  // 1. La UI carica via catena completa
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);
  const title = await page.title();
  log('title:', JSON.stringify(title));
  let body = await page.locator('body').innerText().catch(() => '');
  if (/transport failure|HTTP 403/i.test(body)) throw new Error('UI mostra errori di trasporto: ' + body.match(/.{0,80}(transport failure|HTTP 403).{0,40}/i)[0]);
  log('nessun errore di trasporto visibile');
  await shot(page, '1-load');

  // 1b. Chiudi il modal "Internal Testing Notice" se presente
  const notice = page.getByText('Internal Testing Notice');
  if (await notice.isVisible().catch(() => false)) {
    const ack = page.getByRole('button', { name: /understand|confirm|ok|got it|continue|agree|accept|start/i }).last();
    if (await ack.isVisible().catch(() => false)) { await ack.click(); log('notice: confermato'); }
    else { await page.keyboard.press('Escape'); log('notice: escape'); }
    await page.waitForTimeout(1500);
  }

  // 2. Flusso workspace: apri il picker, seleziona Home, conferma
  const choose = page.getByText('Choose workspace', { exact: false }).first();
  if (await choose.isVisible().catch(() => false)) { await choose.click(); await page.waitForTimeout(1500); log('cliccato Choose workspace'); }
  const dlg = page.getByText('Select Workspace Directory');
  if (await dlg.isVisible().catch(() => false)) {
    await page.waitForTimeout(1500);
    await shot(page, '2-workspace');
    const home = page.getByText(/^Home$/).first();
    if (await home.isVisible().catch(() => false)) { await home.click().catch(() => {}); await page.waitForTimeout(800); }
    await page.getByRole('button', { name: /^Open$/i }).click({ timeout: 5000 }).catch(() => log('Open non cliccabile'));
    await page.waitForTimeout(2500);
    log('workspace selezionato');
  } else { log('nessun dialog workspace'); }
  await shot(page, '3-post-workspace');

  // 3. Manda un messaggio al modello (catena fino a starbuck)
  const input = page.locator('textarea, [contenteditable="true"]').last();
  await input.waitFor({ timeout: 15000 });
  await input.click();
  await input.fill('Rispondi esattamente con la sola parola: PONG');
  await page.keyboard.press('Enter');
  log('messaggio inviato, attendo la risposta del modello...');
  await page.waitForFunction(() => (document.body.innerText.match(/PONG/g) || []).length >= 2 || /turn failed/i.test(document.body.innerText), null, { timeout: 180000 });
  if (await page.getByText(/turn failed/i).isVisible().catch(() => false)) throw new Error('il turno è fallito lato modello');
  // aspetta che finisca di generare
  await page.waitForTimeout(4000);
  await shot(page, '4-response');
  body = await page.locator('body').innerText().catch(() => '');
  const pong = (body.match(/PONG/g) || []).length;
  log(`risposta ricevuta: "PONG" presente ${pong} volte nel transcript`);

  log('RISULTATO: E2E PASS');
} catch (e) {
  await shot(page, 'FAIL');
  const body = await page.locator('body').innerText().catch(() => '(no body)');
  log('RISULTATO: E2E FAIL —', e.message);
  log('testo pagina (primi 500):', body.slice(0, 500).replace(/\n+/g, ' | '));
} finally {
  if (errors.length) log('errori browser:', errors.slice(0, 5));
  await browser.close();
}
