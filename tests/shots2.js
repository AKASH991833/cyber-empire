const puppeteer = require('puppeteer-core');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  // phone, mid job
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(URL, { waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  const done = {}; for (let i = 1; i <= 12; i++) done[i] = 1;
  await p.evaluate((s) => localStorage.setItem('cyber-empire-save-v1', JSON.stringify(s)), { v: 1, maxLevel: 21, credits: 9140, done, choices: {}, muted: true, started: true });
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  await p.screenshot({ path: 'shots/ph-menu.png' });
  await p.tap('#m-continue');
  await p.waitForSelector('#overlay .card');
  await p.tap('#c-ok');
  await new Promise(r => setTimeout(r, 300));
  const chip = async (i) => { await p.evaluate((idx) => { const c = document.querySelectorAll('.chips-scroll .chip'); c[idx] && c[idx].click(); }, i); await new Promise(r => setTimeout(r, 80)); await p.evaluate(() => { const r = [...document.querySelectorAll('.chips-keys .chip')].find(c => c.textContent === 'RUN'); r && r.click(); }); await new Promise(r => setTimeout(r, 250)); };
  await chip(0); await chip(1);
  await p.screenshot({ path: 'shots/ph-job13.png' });
  // desktop: ending
  const d = await b.newPage();
  await d.setViewport({ width: 1440, height: 810, deviceScaleFactor: 1 });
  await d.goto(URL, { waitUntil: 'load' });
  await d.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  const done2 = {}; for (let i = 1; i <= 29; i++) done2[i] = 1;
  await d.evaluate((s) => localStorage.setItem('cyber-empire-save-v1', JSON.stringify(s)), { v: 1, maxLevel: 30, credits: 23480, done: done2, choices: { 22: 'keep', 27: 'keep' }, muted: true, started: true });
  await d.reload({ waitUntil: 'load' });
  await d.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  await d.screenshot({ path: 'shots/d-menu.png' });
  await d.click('[data-id="30"]');
  await d.waitForSelector('#overlay .card');
  await d.click('#c-ok');
  for (const c of ['rm -rf ~/.wire', 'exit']) { await d.click('#terminal'); await d.keyboard.type(c, { delay: 2 }); await d.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 250)); }
  await new Promise(r => setTimeout(r, 600));
  await d.screenshot({ path: 'shots/d-ending.png' });
  await b.close();
  console.log('ok');
})();
