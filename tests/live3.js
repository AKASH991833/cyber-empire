const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const URL = 'https://akash991833.github.io/cyber-empire/';
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.setViewport({ width: 1280, height: 760 });
  await p.goto(URL, { waitUntil: 'load', timeout: 45000 });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 25000 });
  await p.evaluate(() => localStorage.setItem('cyber-empire-save-v1', JSON.stringify({ v: 1, maxLevel: 30, credits: 0, done: {}, choices: {}, muted: true, started: true })));
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  const type = async (t) => { await p.click('#terminal'); await p.keyboard.type(t, { delay: 2 }); await p.keyboard.press('Enter'); await sleep(140); };
  const openJob = async (id) => { await p.click('[data-id="' + id + '"]'); await p.waitForSelector('#overlay .card', { timeout: 8000 }); await p.click('#c-ok'); await sleep(200); };

  // quoted glob: both csv files must come back
  await openJob(2);
  await type('find /srv/bakery -name "*.csv"');
  const findOut = await p.$eval('#scrollback', e => e.innerText);
  const bothCsv = /2028\/ledger-2028\.csv/.test(findOut) && /2029\/ledger-2029\.csv/.test(findOut);
  await p.click('#btn-menu'); await sleep(300);

  // replay: finish job 5, reopen it, it must not be complete
  await openJob(5);
  for (const c of ['sudo chown www-data:www-data /var/www/shop/index.html', 'sudo chmod 644 /var/www/shop/index.html']) await type(c);
  await p.waitForSelector('#overlay .card', { timeout: 6000 });
  const closed = /JOB CLOSED/.test(await p.$eval('#overlay', e => e.innerText));
  await p.click('#c-menu'); await sleep(300);
  await openJob(5);
  await type('ls');
  const overlayOpen = await p.$eval('#overlay', e => !e.classList.contains('hidden'));
  const doneClass = await p.$eval('#objective', e => e.classList.contains('done'));

  console.log(JSON.stringify({ bothCsv, closed, replayClean: !overlayOpen && !doneClass, errors: errs.length, errs: errs.slice(0, 3) }));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
