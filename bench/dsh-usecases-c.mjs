import { chromium } from 'playwright';

const BASE = 'https://dsh.romiltec.it';
const BATCH = process.argv[2] || 'A';
const log = (...a) => console.log('[uc]', ...a);
const shot = (page, n) => page.screenshot({ path: `/tmp/claude-0/uc-${n}.png` });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const turns = async () => {
  const t = await page.locator('body').innerText().catch(() => '');
  const m = t.match(/(\d+)\s+turns/); return m ? parseInt(m[1]) : 0;
};

async function sendAndWait(text, timeoutMs = 240000) {
  const before = await turns();
  const input = page.locator('textarea, [contenteditable="true"]').last();
  await input.click(); await input.fill(text);
  await page.keyboard.press('Enter');
  await page.waitForFunction((n) => {
    const t = document.body.innerText;
    const m = t.match(/(\d+)\s+turns/);
    return (m && parseInt(m[1]) >= n + 1) || /turn failed/i.test(t);
  }, before, { timeout: timeoutMs });
  await page.waitForTimeout(3000);
  const body = await page.locator('body').innerText().catch(() => '');
  const failed = /turn failed/i.test(body);
  return { failed, body };
}

try {
  await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(4000);
  const notice = page.getByText('Internal Testing Notice');
  if (await notice.isVisible().catch(() => false)) {
    await page.getByRole('button', { name: /understand|confirm|ok|got it|continue|agree|accept|start/i }).last().click().catch(() => page.keyboard.press('Escape'));
    await page.waitForTimeout(1500);
  }
  // nuova sessione nel workspace già noto
  await page.getByText('New Session').first().click().catch(() => {});
  await page.waitForTimeout(1500);
  const choose = page.getByText('Choose workspace', { exact: false }).first();
  if (await choose.isVisible().catch(() => false)) {
    await choose.click(); await page.waitForTimeout(1500);
    await page.getByText(/^Home$/).first().click().catch(() => {});
    await page.getByRole('button', { name: /^Open$/i }).click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(2000);
  }

  if (BATCH === "NONE") {
    log('== CASO 1: scrittura creativa ==');
    let r = await sendAndWait('Scrivi una poesia di quattro versi in italiano sul mare d\'inverno. Rispondi solo con la poesia, senza usare alcun tool.');
    log(r.failed ? 'FAIL turno' : 'ok'); await shot(page, 'A1-creative');

    log('== CASO 2: codice + tool (write+bash) ==');
    r = await sendAndWait('Crea nel workspace un file chiamato fizzbuzz.py che stampa il FizzBuzz da 1 a 15 (uno per riga), poi eseguilo con bash e riporta l\'output completo.', 300000);
    log(r.failed ? 'FAIL turno' : 'ok');
    log('FizzBuzz nel transcript:', /Fizz/.test(r.body) ? 'sì' : 'NO');
    await shot(page, 'A2-code');
  } else if (BATCH === "C") {
    log("== CASO 2b: codice + bash DOPO bubblewrap ==");
    let r = await sendAndWait("Crea un file hello.sh nel workspace che stampa \"CIAO-DSH\", rendilo eseguibile ed eseguilo con bash riportando l'output.", 300000);
    log(r.failed ? "FAIL turno" : "ok"); log("output atteso presente:", /CIAO-DSH/.test(r.body) ? "SI" : "NO"); await shot(page, "C1-bash");
    log("== CASO 5: web_fetch (HTTP puro, no API key) ==");
    r = await sendAndWait("Usa web_fetch per scaricare https://example.com e dimmi qual e il titolo H1 della pagina.", 300000);
    log(r.failed ? "FAIL turno" : "ok"); log("Example Domain trovato:", /Example Domain/i.test(r.body) ? "SI" : "NO"); await shot(page, "C2-webfetch");
  } else {
    log('== CASO 3: image recognition (read_image) ==');
    let r = await sendAndWait('Nel workspace c\'è un file test-vision.png: aprilo con i tuoi tool e descrivi esattamente quali forme geometriche vedi e di che colore sono, incluso il colore dello sfondo.', 300000);
    log(r.failed ? 'FAIL turno' : 'ok');
    const hits = ['cerchio|ellisse|ovale', 'bianc', 'ross', 'quadrat|rettangol', 'blu'].map(p => new RegExp(p, 'i').test(r.body) ? '✓' : '✗');
    log('riconoscimento [cerchio,bianco,rosso,quadrato,blu]:', hits.join(' '));
    await shot(page, 'B1-vision');

    log('== CASO 4: ricerca web ==');
    r = await sendAndWait('Cerca sul web chi ha vinto il premio Nobel per la Fisica nel 2025 e dammi nome e fonte. Se non hai strumenti di ricerca web dillo esplicitamente.', 300000);
    log(r.failed ? 'FAIL turno' : 'ok');
    await shot(page, 'B2-websearch');
    const tail = r.body.split('\n').filter(l => l.trim()).slice(-14).join(' | ');
    log('coda transcript:', tail.slice(0, 700));
  }
  log('BATCH', BATCH, 'COMPLETO');
} catch (e) {
  await shot(page, `FAIL-${BATCH}`);
  log('ERRORE:', e.message.slice(0, 200));
} finally { await browser.close(); }
