const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.setViewport({ width: 1280, height: 760 });
  await p.goto('https://akash991833.github.io/cyber-empire/', { waitUntil: 'load', timeout: 45000 });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 25000 });
  const done = {}; for (let i = 1; i <= 22; i++) done[i] = 1;
  await p.evaluate((s) => localStorage.setItem('cyber-empire-save-v1', JSON.stringify(s)), { v: 1, maxLevel: 23, credits: 9000, done, choices: {}, muted: true, started: true });
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  const type = async (t) => { await p.click('#terminal'); await p.keyboard.type(t, { delay: 2 }); await p.keyboard.press('Enter'); await sleep(140); };

  // job 7: a plain kill must NOT free the lock
  await p.click('[data-id="7"]');
  await p.waitForSelector('#overlay .card'); await p.click('#c-ok'); await sleep(200);
  await type('kill 4411');
  await type('mv ~/staging/nightly.db ~/out/');
  let text = await p.$eval('#scrollback', e => e.innerText);
  const plainKillKeepsLock = /busy/.test(text) && /ignores SIGTERM/.test(text);
  console.log('--- scrollback ---\n' + text.slice(-700));
  await type('kill -9 4411');
  await type('mv ~/staging/nightly.db ~/out/');
  await sleep(300);
  const job7 = /JOB CLOSED/.test(await p.$eval('#overlay', e => e.innerText).catch(() => ''));
  await p.click('#c-menu').catch(() => {}); await sleep(300);

  // job 23: the chip's absolute path must work after sudo -i
  await p.click('[data-id="23"]').catch(async () => { await p.evaluate(() => document.querySelector('#btn-menu').click()); await sleep(300); });
  await p.waitForSelector('#overlay .card', { timeout: 6000 }); await p.click('#c-ok'); await sleep(200);
  await type('sudo -i');
  await type('cp /root/.local/ledger.enc /home/zero/out/');
  await sleep(300);
  const job23 = /JOB CLOSED/.test(await p.$eval('#overlay', e => e.innerText).catch(() => ''));

  console.log(JSON.stringify({ plainKillKeepsLock, job7, job23, errors: errs.length, errs: errs.slice(0, 3) }));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
