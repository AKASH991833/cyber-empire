const puppeteer = require('puppeteer-core');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../index.html');

const seed = async (page, save) => {
  await page.evaluate((s) => localStorage.setItem('cyber-empire-save-v1', JSON.stringify(s)), save);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  await new Promise(r => setTimeout(r, 400));
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 810, deviceScaleFactor: 1 });
  await page.goto(URL, { waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  const done = {}; for (let i = 1; i <= 12; i++) done[i] = 1;
  await seed(page, { v: 1, maxLevel: 21, credits: 9140, done, choices: { 22: 'keep' }, muted: true, started: true });
  await page.screenshot({ path: 'shots/s1-menu.png' });

  await page.click('[data-id="13"]');
  await page.waitForSelector('#overlay .card');
  await page.click('#c-ok');
  const type = async (t) => { await page.click('#terminal'); await page.keyboard.type(t, { delay: 2 }); await page.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 150)); };
  await type('head -4 /var/log/access.log');
  await type('cut -d" " -f1 /var/log/access.log | sort | uniq -c | sort -rn | head -3');
  await new Promise(r => setTimeout(r, 300));
  await page.screenshot({ path: 'shots/s2-terminal.png' });

  await page.click('#btn-brief');
  await page.waitForSelector('#overlay .card');
  await new Promise(r => setTimeout(r, 300));
  await page.screenshot({ path: 'shots/s3-brief.png' });

  const done2 = {}; for (let i = 1; i <= 29; i++) done2[i] = 1;
  await seed(page, { v: 1, maxLevel: 30, credits: 23480, done: done2, choices: { 22: 'keep', 27: 'keep' }, muted: true, started: true });
  await page.click('[data-id="30"]');
  await page.waitForSelector('#overlay .card');
  await page.click('#c-ok');
  for (const c of ['ls -a ~', 'cat ~/.wire', 'rm -rf ~/.wire', 'exit']) await type(c);
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: 'shots/s4-ending.png' });
  await browser.close();
  console.log('shots done');
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
