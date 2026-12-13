/* Phone test: solves every job using only the chips the phone shows (plus the
   one value a player types where the level declares phoneTyped). */
global.window = global;
global.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
global.atob = (s) => Buffer.from(s, 'base64').toString('binary');
require('../js/vfs.js'); require('../js/shell.js'); require('../js/engine.js');
require('../js/levels-a.js'); require('../js/levels-b.js');

const CE_ = global.CE, E = CE_.Engine;
const strip = (s) => String(s).replace(/[\x01-\x08]/g, '');
let fails = 0;

function attempt(level, withTyped) {
  const ctx = E.makeCtx(level);
  let seq = [];
  (level.bar || []).forEach((entry) => {
    if (withTyped && level.phoneTyped && /^(cat\s+~\/out|cat\s+\/home)/.test(entry)) seq.push(level.phoneTyped);
    seq.push(entry);
    if (/^ssh\s/.test(entry) && level.chipOnRead) seq.push(level.chipOnRead[0].chip);
  });
  if (withTyped && level.phoneTyped && seq.indexOf(level.phoneTyped) < 0) seq.push(level.phoneTyped);
  const problems = [];
  for (const line of seq) {
    const r = E.feed(ctx, line);
    (r.err || []).forEach((e) => {
      const t = strip(e);
      if (/command not found|No such file|syntax error|invalid|not permitted|cannot/.test(t)) problems.push(line + ' -> ' + t);
    });
    if (E.judge(ctx)) return { ok: true, problems, steps: seq.length };
  }
  return { ok: E.judge(ctx), problems, steps: seq.length };
}

CE_.Levels.list.forEach((level) => {
  let r = attempt(level, false);
  if (!r.ok && level.phoneTyped) r = attempt(level, true);
  if (!r.ok) fails++;
  console.log((r.ok ? 'PASS ' : 'FAIL ') + String(level.id).padStart(2) + ' ' + level.title.padEnd(22) +
    ' chips=' + (level.bar || []).length + (r.problems.length ? '  noise: ' + r.problems[0].slice(0, 90) : ''));
});
console.log('\n' + (CE_.Levels.list.length - fails) + '/' + CE_.Levels.list.length + ' jobs solvable from the phone chips');
process.exit(fails ? 1 : 0);
