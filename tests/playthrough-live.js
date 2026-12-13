/* Plays all 30 jobs through the real UI, typing each solution into the terminal. */
const puppeteer = require('puppeteer-core');
const path = require('path');
const URL = 'https://akash991833.github.io/cyber-empire/';

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome', headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 1280, height: 760, deviceScaleFactor: 1.5 });
  await page.goto(URL, { waitUntil: 'load', timeout: 45000 });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  await page.evaluate(() => localStorage.removeItem('cyber-empire-save-v1'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  const levels = await page.evaluate(() => CE.Levels.list.map(l => ({ id: l.id, title: l.title, solution: l.solution, choice: !!l.choice })));
  await page.click('#m-continue');
  const log = [];

  for (const lv of levels) {
    await page.waitForSelector('#overlay .card', { timeout: 8000 });
    if (lv.id === 1) await page.screenshot({ path: 'shots/10-job-001-brief.png' });
    await page.click('#c-ok');
    await new Promise(r => setTimeout(r, 120));
    for (const line of lv.solution) {
      await page.click('#terminal');
      await page.keyboard.type(line, { delay: 2 });
      await page.keyboard.press('Enter');
      await new Promise(r => setTimeout(r, 90));
    }
    let ok = false;
    try {
      await page.waitForSelector('#overlay .card', { timeout: 5000 });
      ok = true;
    } catch (e) {}
    const overlayText = await page.$eval('#overlay', el => el.innerText).catch(() => '');
    if (lv.id === 9) await page.screenshot({ path: 'shots/11-job-009-ssh.png' });
    if (lv.choice) {
      if (lv.id === 22) await page.screenshot({ path: 'shots/12-job-022-choice.png' });
      const opts = await page.$$('.choice-opt');
      if (opts.length) await opts[0].click();
      await new Promise(r => setTimeout(r, 200));
      await page.waitForSelector('#overlay .card', { timeout: 5000 });
    }
    if (lv.id === 30) {
      await page.screenshot({ path: 'shots/13-ending.png' });
      break;
    }
    await page.click('#c-next');
    await new Promise(r => setTimeout(r, 350));
    log.push((ok ? 'ok  ' : 'FAIL') + ' ' + String(lv.id).padStart(2) + ' ' + lv.title + (ok ? '' : ' | ' + overlayText.slice(0, 60)));
  }

  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('cyber-empire-save-v1') || '{}'));
  const endText = await page.$eval('#overlay', el => el.innerText).catch(() => '');
  console.log(log.join('\n'));
  console.log('\nlevels done: ' + Object.keys(save.done || {}).length + '  credits: ' + save.credits + '  errors: ' + errors.length);
  console.log('ending card: ' + /END OF THE RELAY/.test(endText));
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  await browser.close();
  process.exit(errors.length || Object.keys(save.done || {}).length !== 30 ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
