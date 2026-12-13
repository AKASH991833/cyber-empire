const puppeteer = require('puppeteer-core');
const path = require('path');
(async () => {
  const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('console', m => console.log('CONSOLE', m.type(), m.text()));
  p.on('pageerror', e => console.log('PAGEERROR', e.message, e.stack && e.stack.split('\n').slice(0,3).join(' | ')));
  await p.goto('file://' + path.resolve('/downloads/cyber-empire/index.html'), { waitUntil: 'load' });
  await new Promise(r => setTimeout(r, 2500));
  console.log('BOOT TEXT:', (await p.$eval('#screen-boot', e => e.innerText)).slice(0, 300));
  console.log('menu hidden?', await p.$eval('#screen-menu', e => e.className));
  await b.close();
})();
