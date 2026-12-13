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
  const open = async (id) => { await p.click('[data-id="' + id + '"]'); await p.waitForSelector('#overlay .card', { timeout: 8000 }); await p.click('#c-ok'); await sleep(200); };
  const levels = await p.evaluate(() => CE.Levels.list.map(l => ({ id: l.id, solution: l.solution })));
  const results = {};

  for (const id of [17, 18]) {
    const lv = levels.find(l => l.id === id);
    await open(id);
    for (const c of lv.solution) await type(c);
    await p.waitForSelector('#overlay .card', { timeout: 6000 });
    const closed = /JOB CLOSED/.test(await p.$eval('#overlay', e => e.innerText));
    await p.click('#c-menu'); await sleep(300);
    await open(id);
    await type('ls');
    await sleep(300);
    const open2 = await p.$eval('#overlay', e => !e.classList.contains('hidden'));
    const done = await p.$eval('#objective', e => e.classList.contains('done'));
    results['job' + id] = { closed, replayClean: !open2 && !done };
    await p.click('#btn-menu'); await sleep(300);
  }

  // cp into a directory that does not exist
  await open(1);
  await type('cp notes.txt ~/nope/');
  const sb = await p.$eval('#scrollback', e => e.innerText);
  results.cpMissingDir = /Not a directory/.test(sb);
  await type('ls');
  const sb2 = await p.$eval('#scrollback', e => e.innerText);
  results.noStrayFile = !/\bnope\b/.test(sb2.split('$ ls').pop() || '');

  console.log(JSON.stringify(Object.assign(results, { errors: errs.length })));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
