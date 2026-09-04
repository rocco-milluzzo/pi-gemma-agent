import { chromium } from 'playwright';
const BASE = 'https://dsh.romiltec.it';
const log = (...a) => console.log('[ws]', ...a);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const turns = async () => { const t = await page.locator('body').innerText().catch(()=>''); const m=t.match(/(\d+)\s+turns/); return m?parseInt(m[1]):0; };
async function send(text, ms=300000){ const b=await turns(); const i=page.locator('textarea,[contenteditable="true"]').last(); await i.click(); await i.fill(text); await page.keyboard.press('Enter');
  await page.waitForFunction((n)=>{const t=document.body.innerText;const m=t.match(/(\d+)\s+turns/);return (m&&parseInt(m[1])>=n+1)||/turn failed/i.test(t);},b,{timeout:ms}); await page.waitForTimeout(3000);
  return await page.locator('body').innerText().catch(()=>''); }
try {
  await page.goto(BASE,{waitUntil:'domcontentloaded',timeout:30000}); await page.waitForTimeout(4000);
  const n=page.getByText('Internal Testing Notice'); if(await n.isVisible().catch(()=>false)){await page.getByRole('button',{name:/understand|confirm|ok|got it|continue|agree|accept|start/i}).last().click().catch(()=>page.keyboard.press('Escape')); await page.waitForTimeout(1500);}
  await page.getByText('New Session').first().click().catch(()=>{}); await page.waitForTimeout(1500);
  const c=page.getByText('Choose workspace',{exact:false}).first();
  if(await c.isVisible().catch(()=>false)){await c.click();await page.waitForTimeout(1500);await page.getByText(/^Home$/).first().click().catch(()=>{});await page.getByRole('button',{name:/^Open$/i}).click({timeout:5000}).catch(()=>{});await page.waitForTimeout(2000);}
  log('== web_search via SearXNG ==');
  const body = await send('Usa web_search per cercare "chi ha vinto il campionato di Formula 1 2024" e dimmi il nome del pilota e da quale fonte/URL l\'hai preso.');
  const failed=/turn failed/i.test(body);
  log(failed?'TURNO FALLITO':'turno ok');
  log('Verstappen citato:', /verstappen/i.test(body)?'SI':'no');
  log('URL fonte presente:', /https?:\/\//.test(body)?'SI':'no');
  const tail=body.split('\n').filter(l=>l.trim()).slice(-12).join(' | ');
  log('coda:', tail.slice(0,600));
  await page.screenshot({path:'/tmp/claude-0/ws-result.png'});
} catch(e){ log('ERRORE:',e.message.slice(0,200)); await page.screenshot({path:'/tmp/claude-0/ws-FAIL.png'}); }
finally{ await browser.close(); }
