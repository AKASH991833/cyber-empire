#!/usr/bin/env node
/* Builds the single-file index.html from template.html + css + js modules.
   Plain Node, no dependencies:  node build.js  */
const fs = require('fs');
const path = require('path');
const root = __dirname;
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

const JS = [
  'js/vfs.js', 'js/shell.js', 'js/engine.js', 'js/levels-a.js', 'js/levels-b.js',
  'js/audio.js', 'js/sdk.js', 'js/ui.js', 'js/main.js'
];

const css = read('css/style.css');
const js = JS.map((f) => '/* ===== ' + f + ' ===== */\n' + read(f)).join('\n');
let html = read('template.html')
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => js);
fs.writeFileSync(path.join(root, 'index.html'), html);
const kb = (n) => (n / 1024).toFixed(1) + ' KB';
console.log('index.html written: ' + kb(html.length) + ' (css ' + kb(css.length) + ', js ' + kb(js.length) + ')');
