/* Drives the built game in headless Chrome: boots, plays job 1 to completion,
   checks the phone layout. node tests/browser.js */
const puppeteer = require('puppeteer-core');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/google-chrome',
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none']
  });
  const page = await browser.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 2 });
  await page.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 15000 });
  await new Promise(r => setTimeout(r, 600));
  await page.screenshot({ path: 'shots/01-menu.png' });

  await page.click('#m-continue');
  await page.waitForSelector('#overlay .card', { timeout: 5000 });
  await new Promise(r => setTimeout(r, 400));
  await page.screenshot({ path: 'shots/02-brief.png' });

  await page.click('#c-ok');
  const type = async (text) => {
    await page.click('#terminal');
    await page.keyboard.type(text, { delay: 12 });
    await page.keyboard.press('Enter');
    await new Promise(r => setTimeout(r, 120));
  };
  await type('ls');
  await type('cd contracts');
  await page.screenshot({ path: 'shots/03-terminal.png' });
  await type('cat job-001.txt');
  await new Promise(r => setTimeout(r, 400));
  await page.waitForSelector('#overlay .card', { timeout: 5000 });
  await page.screenshot({ path: 'shots/04-complete.png' });

  const scrollback = await page.$eval('#scrollback', (el) => el.innerText);
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('cyber-empire-save-v1') || '{}'));

  // phone
  const p2 = await browser.newPage();
  p2.on('pageerror', (e) => errors.push('PHONE PAGEERROR ' + e.message));
  await p2.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p2.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'load' });
  await p2.waitForSelector('#screen-menu:not(.hidden)', { timeout: 15000 });
  await new Promise(r => setTimeout(r, 500));
  await p2.screenshot({ path: 'shots/05-menu-phone.png' });
  await p2.click('#m-continue');
  await new Promise(r => setTimeout(r, 500));
  await p2.click('#c-ok');
  await new Promise(r => setTimeout(r, 300));
  await p2.screenshot({ path: 'shots/06-game-phone.png' });
  const chips = await p2.$$eval('.chip', (els) => els.map((e) => e.textContent));
  // tap a chip then run
  await p2.evaluate(() => { document.querySelectorAll('.chip')[0].click(); });
  await p2.evaluate(() => { const b = [...document.querySelectorAll('.chip')].find(c => c.textContent === 'RUN'); b && b.click(); });
  await new Promise(r => setTimeout(r, 300));
  const phoneScroll = await p2.$eval('#scrollback', (el) => el.innerText);
  await p2.screenshot({ path: 'shots/07-phone-after-tap.png' });

  console.log(JSON.stringify({
    errors,
    menuShot: true,
    completed: !!state.done && !!state.done['1'],
    credits: state.credits,
    scrollbackHasListing: /contracts/.test(scrollback),
    completeCardShown: /JOB CLOSED/.test(await page.$eval('#overlay', e => e.innerText).catch(() => '')),
    chips,
    phoneScrollHasListing: /contracts/.test(phoneScroll)
  }, null, 2));
  await browser.close();
})().catch((e) => { console.error('FAIL', e.message); process.exit(1); });
