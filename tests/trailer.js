const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await p.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  const done = {}; for (let i = 1; i <= 6; i++) done[i] = 1;
  await p.evaluate((s) => localStorage.setItem('cyber-empire-save-v1', JSON.stringify(s)),
    { v: 1, maxLevel: 7, credits: 1100, done, choices: {}, muted: true, started: true });
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  let n = 0, rec = true;
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  (async () => {
    while (rec) {
      try { await p.screenshot({ path: 'frames/f' + String(n++).padStart(4, '0') + '.png' }); } catch (e) {}
      await sleep(45);
    }
  })();

  await p.click('[data-id="7"]');
  await p.waitForSelector('#overlay .card');
  await sleep(1600);
  await p.click('#c-ok');
  await sleep(500);
  const type = async (t) => {
    await p.click('#terminal');
    await p.keyboard.type(t, { delay: 45 });
    await sleep(200);
    await p.keyboard.press('Enter');
    await sleep(700);
  };
  await type('mv ~/staging/nightly.db ~/out/');
  await type('ps aux | grep rsync');
  await type('kill -9 4411');
  await type('mv ~/staging/nightly.db ~/out/');
  await sleep(1600);
  rec = false;
  await sleep(200);
  await b.close();
  console.log('frames:', n);
})();
