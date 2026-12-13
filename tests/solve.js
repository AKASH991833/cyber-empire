/* Runs every job's intended solution against the real shell and asserts the
   level check passes. node tests/solve.js */
global.window = global;
global.btoa = function (s) { return Buffer.from(s, 'binary').toString('base64'); };
global.atob = function (s) { return Buffer.from(s, 'base64').toString('binary'); };
require('../js/vfs.js');
require('../js/shell.js');
require('../js/engine.js');
require('../js/levels-a.js');
require('../js/levels-b.js');

var CE = global.CE, E = CE.Engine;
var only = process.argv[2] ? parseInt(process.argv[2], 10) : null;
var fails = 0, rows = [];
var strip = function (s) { return String(s).replace(/[\x01-\x08]/g, ''); };

CE.Levels.list.forEach(function (level) {
  if (only && level.id !== only) return;
  var ctx = E.makeCtx(level);
  var solvedAt = 0, errs = [];
  (level.solution || []).forEach(function (line, i) {
    var res = E.feed(ctx, line);
    (res.err || []).forEach(function (e) { errs.push('  [' + line + '] ' + strip(e)); });
    if (!solvedAt && E.judge(ctx)) solvedAt = i + 1;
    if (only) {
      (res.out || []).forEach(function (o) { console.log('    ' + strip(o)); });
      (res.err || []).forEach(function (e) { console.log('  ! ' + strip(e)); });
    }
  });
  var pass = E.judge(ctx);
  if (!pass) fails++;
  rows.push((pass ? 'PASS ' : 'FAIL ') + String(level.id).padStart(2) + ' ' + level.title.padEnd(22) +
    ' steps=' + level.solution.length + ' solvedAt=' + (solvedAt || '-') + (errs.length ? ' stderr=' + errs.length : ''));
  if (!pass || (errs.length && only)) {
    errs.slice(0, 4).forEach(function (e) { rows.push(e); });
  }
});

console.log(rows.join('\n'));
// every decision combination must reach its own ending
var combos = [['keep', 'keep'], ['hand', 'keep'], ['keep', 'delete'], ['hand', 'delete']];
var titles = combos.map(function (c) { return CE.Levels.ending({ choices: { 22: c[0], 27: c[1] } }).title; });
var unique = titles.filter(function (t, i) { return titles.indexOf(t) === i; }).length;
if (unique !== 4) { fails++; console.log('FAIL endings are not distinct: ' + titles.join(' / ')); }
else console.log('PASS four distinct endings: ' + titles.join(' / '));

console.log('\n' + (CE.Levels.list.length - fails) + '/' + CE.Levels.list.length + ' levels solvable');
process.exit(fails ? 1 : 0);
