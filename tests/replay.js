/* Replay safety, derived from every job rather than a hand-written list.

   A player can finish every job and then reopen any of them. So: run every
   job's own solution, collect every file those runs leave in ~ (the home
   directory persists between jobs), then start each job with that home already
   populated and assert it does NOT judge itself complete before a single
   command is typed. Any job whose check can be satisfied by leftover state
   fails here, whatever path it reads. */
global.window = global;
global.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
global.atob = (s) => Buffer.from(s, 'base64').toString('binary');
require('../js/vfs.js'); require('../js/shell.js'); require('../js/engine.js');
require('../js/levels-a.js'); require('../js/levels-b.js');

const CE_ = global.CE, E = CE_.Engine, V = CE_.VFS;
const levels = CE_.Levels.list;
let fails = 0;

/* 1. Everything a completed playthrough leaves behind in the home directory. */
const merged = { t: 'd', mode: 493, owner: 'zero:zero', kids: {} };
function mergeInto(dest, src) {
  Object.keys(src.kids || {}).forEach((k) => {
    if (!dest.kids[k]) { dest.kids[k] = JSON.parse(JSON.stringify(src.kids[k])); return; }
    if (dest.kids[k].t === 'd' && src.kids[k].t === 'd') mergeInto(dest.kids[k], src.kids[k]);
  });
}
levels.forEach((lv) => {
  const ctx = E.makeCtx(lv);
  (lv.solution || []).forEach((line) => E.feed(ctx, line));
  const home = E.snapshotHome(ctx);
  if (home) mergeInto(merged, home);
});
const left = [];
(function count(n, prefix) {
  Object.keys(n.kids || {}).forEach((k) => {
    const p = prefix + '/' + k;
    if (n.kids[k].t === 'f') left.push(p);
    else count(n.kids[k], p);
  });
})(merged, '/home/zero');

/* 2. Each job, started with all of that already there. */
levels.forEach((lv) => {
  const ctx = E.makeCtx(lv);
  E.restoreHome(ctx, JSON.parse(JSON.stringify(merged)));
  const before = E.judge(ctx);
  E.feed(ctx, 'ls');
  const after = E.judge(ctx);
  const ok = !before && !after;
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + String(lv.id).padStart(2) + ' ' + lv.title.padEnd(22) +
    ' complete on open: ' + (before ? 'yes' : 'no') + (after ? ', after ls: yes' : ''));
});

console.log('\n' + levels.length + ' jobs checked against ' + left.length + ' leftover files');
console.log((levels.length - fails) + '/' + levels.length + ' jobs start clean');
process.exit(fails ? 1 : 0);
