/* Replays completed jobs in the same page session: none of them may start
   already complete, and their files must be back to their starting state. */
const puppeteer = require('puppeteer-core');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const TARGETS = [5, 10, 11, 13, 14, 16, 19, 23, 24];

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 760 });
  await page.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  await page.evaluate(() => localStorage.setItem('cyber-empire-save-v1', JSON.stringify({ v: 1, maxLevel: 30, credits: 0, done: {}, choices: {}, muted: true, started: true })));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  const levels = await page.evaluate(() => CE.Levels.list.map(l => ({ id: l.id, solution: l.solution })));
  const type = async (t) => { await page.click('#terminal'); await page.keyboard.type(t, { delay: 2 }); await page.keyboard.press('Enter'); await sleep(90); };
  const openJob = async (id) => {
    await page.click('[data-id="' + id + '"]');
    await page.waitForSelector('#overlay .card', { timeout: 6000 });
    await page.click('#c-ok');
    await sleep(150);
  };
  let fails = 0;

  for (const id of TARGETS) {
    const lv = levels.find(l => l.id === id);
    await openJob(id);
    for (const c of lv.solution) await type(c);
    await page.waitForSelector('#overlay .card', { timeout: 6000 });
    const closed = /JOB CLOSED/.test(await page.$eval('#overlay', e => e.innerText));
    await page.click('#c-menu');
    await sleep(300);
    await openJob(id);
    await type('ls');
    await sleep(300);
    const overlayOpen = await page.$eval('#overlay', e => !e.classList.contains('hidden'));
    const objectiveDone = await page.$eval('#objective', e => e.classList.contains('done'));
    const ok = closed && !overlayOpen && !objectiveDone;
    if (!ok) fails++;
    console.log((ok ? 'PASS ' : 'FAIL ') + String(id).padStart(2) + '  closed first time: ' + closed +
      '  complete on replay: ' + (overlayOpen || objectiveDone));
    // back to the menu for the next one
    await page.click('#btn-menu');
    await sleep(300);
  }
  console.log('\n' + (TARGETS.length - fails) + '/' + TARGETS.length + ' replays start clean, errors ' + errors.length);
  await browser.close();
  process.exit(fails || errors.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
