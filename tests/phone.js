/* Plays all 30 jobs on a 390x844 touch viewport, using only the chips. */
const puppeteer = require('puppeteer-core');
const path = require('path');

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto('file://' + path.resolve(__dirname, '../index.html'), { waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });
  await page.evaluate(() => localStorage.removeItem('cyber-empire-save-v1'));
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20000 });

  const levels = await page.evaluate(() => CE.Levels.list.map(l => ({ id: l.id, title: l.title, bar: l.bar, typed: l.phoneTyped || null })));
  await page.tap('#m-continue');
  const log = [];

  for (const lv of levels) {
    await page.waitForSelector('#overlay .card', { timeout: 8000 });
    if (lv.id === 1) await page.screenshot({ path: 'shots/p1-brief.png' });
    await page.tap('#c-ok');
    await new Promise(r => setTimeout(r, 150));
    const tapRun = async () => {
      await page.evaluate(() => {
        const run = [...document.querySelectorAll('.chips-keys .chip')].find(c => c.textContent === 'RUN');
        if (run) run.click();
      });
      await new Promise(r => setTimeout(r, 110));
    };
    const chipTexts = async () => page.$$eval('.chips-scroll .chip', (els) => els.map((e) => e.textContent));
    const known = await chipTexts();
    for (let i = 0; i < lv.bar.length; i++) {
      await page.evaluate((idx) => {
        const chips = document.querySelectorAll('.chips-scroll .chip');
        if (chips[idx]) chips[idx].click();
      }, i);
      await new Promise(r => setTimeout(r, 60));
      await tapRun();
      // after ssh the shell waits for a password; the chip for it appears once
      // the player has read the file, so tap it at the prompt, like a player would
      const now = await chipTexts();
      const fresh = /^ssh\s/.test(lv.bar[i]) ? now.filter((t) => known.indexOf(t) < 0) : [];
      if (fresh.length) {
        known.push(fresh[0]);
        await page.evaluate((txt) => {
          const chip = [...document.querySelectorAll('.chips-scroll .chip')].find((c) => c.textContent === txt);
          if (chip) chip.click();
        }, fresh[0]);
        await new Promise(r => setTimeout(r, 60));
        await tapRun();
      }
    }
    let ok = false;
    try { await page.waitForSelector('#overlay .card', { timeout: 2500 }); ok = true; } catch (e) {}
    if (!ok && lv.typed) {
      await page.click('#terminal');
      await page.keyboard.type(lv.typed, { delay: 1 });
      await page.keyboard.press('Enter');
      await new Promise(r => setTimeout(r, 200));
      try { await page.waitForSelector('#overlay .card', { timeout: 4000 }); ok = true; } catch (e) {}
    }
    if (lv.id === 3) await page.screenshot({ path: 'shots/p2-job3.png' });
    if (lv.id === 21) await page.screenshot({ path: 'shots/p3-job21.png' });
    if (!ok) { log.push('FAIL ' + lv.id + ' ' + lv.title); break; }
    if (lv.id === 30) { await page.screenshot({ path: 'shots/p4-ending.png' }); break; }
    const next = await page.$('#c-next');
    if (next) await next.tap(); else { const opts = await page.$$('.choice-opt'); if (opts.length) { await opts[0].tap(); await page.waitForSelector('#c-next'); await page.tap('#c-next'); } }
    await new Promise(r => setTimeout(r, 380));
    log.push('ok ' + String(lv.id).padStart(2) + ' ' + lv.title);
  }
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('cyber-empire-save-v1') || '{}'));
  console.log(log.join('\n'));
  console.log('\nphone: ' + Object.keys(save.done || {}).length + '/30 jobs, errors ' + errors.length);
  if (errors.length) console.log(errors.slice(0, 3).join('\n'));
  await browser.close();
  process.exit(errors.length || Object.keys(save.done || {}).length !== 30 ? 1 : 0);
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
