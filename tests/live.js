const puppeteer = require('puppeteer-core');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.setViewport({ width: 1280, height: 760 });
  await p.goto('https://akash991833.github.io/cyber-empire/', { waitUntil: 'load', timeout: 45000 });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 25000 });
  await p.click('#m-continue');
  await p.waitForSelector('#overlay .card', { timeout: 8000 });
  await p.click('#c-ok');
  for (const c of ['ls', 'cd contracts', 'cat job-001.txt']) {
    await p.click('#terminal');
    await p.keyboard.type(c, { delay: 3 });
    await p.keyboard.press('Enter');
    await new Promise(r => setTimeout(r, 120));
  }
  await p.waitForSelector('#overlay .card', { timeout: 6000 });
  const card = await p.$eval('#overlay', e => e.innerText);
  await p.screenshot({ path: 'shots/20-live.png' });
  console.log(JSON.stringify({ live: 'https://akash991833.github.io/cyber-empire/', completed: /JOB CLOSED/.test(card), errors: errs.length, errs: errs.slice(0, 3) }));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
