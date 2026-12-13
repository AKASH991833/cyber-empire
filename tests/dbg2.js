const puppeteer = require('puppeteer-core');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('console', m => { if (m.type() !== 'info') console.log('CONSOLE', m.type(), m.text().slice(0,200)); });
  p.on('pageerror', e => console.log('PAGEERROR', e.message, (e.stack||'').split('\n').slice(0,3).join(' | ')));
  await p.goto('file://' + path.resolve('/downloads/cyber-empire/index.html'), { waitUntil: 'load' });
  await p.waitForSelector('#screen-menu:not(.hidden)', { timeout: 15000 });
  console.log('menu ok');
  await p.click('#m-continue');
  await new Promise(r => setTimeout(r, 800));
  console.log('game class', await p.$eval('#screen-game', e => e.className));
  console.log('overlay class', await p.$eval('#overlay', e => e.className));
  console.log('overlay html', (await p.$eval('#overlay', e => e.innerHTML)).slice(0, 200));
  console.log('scrollback', (await p.$eval('#scrollback', e => e.innerText)).slice(0, 300));
  await b.close();
})();
