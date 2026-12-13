/* Shell syntax suite: operators, redirection, globs, exit codes. */
global.window = global;
global.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
global.atob = (s) => Buffer.from(s, 'base64').toString('binary');
require('../js/vfs.js'); require('../js/shell.js'); require('../js/engine.js');

const V = CE.VFS, E = CE.Engine, S = CE.Shell;
const strip = (s) => String(s).replace(/[\x01-\x08]/g, '');
let pass = 0, fail = 0;

function mkctx() {
  return E.makeCtx({
    id: 99, spec: {
      '/home/zero': V.dir(493, 'zero:zero'),
      '/home/zero/a.txt': V.file('alpha\n', 420, 'zero:zero'),
      '/home/zero/b.txt': V.file('beta\n', 420, 'zero:zero'),
      '/home/zero/data.csv': V.file('x,y\n', 420, 'zero:zero'),
      '/home/zero/sub': V.dir(493, 'zero:zero'),
      '/home/zero/sub/deep.txt': V.file('deep\n', 420, 'zero:zero'),
      '/root/secret': V.file('nope\n', 384, 'root:root')
    }, check: () => false
  });
}
function run(ctx, line) { return E.feed(ctx, line); }
function t(name, fn) {
  try { fn(); pass++; console.log('ok   ' + name); }
  catch (e) { fail++; console.log('FAIL ' + name + '  -> ' + e.message); }
}
function eq(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((msg || '') + ' expected ' + JSON.stringify(b) + ' got ' + JSON.stringify(a)); }
function has(lines, sub) { const j = Array.isArray(lines) ? lines.map(strip).join('\n') : strip(lines || ''); if (j.indexOf(sub) < 0) throw new Error('missing "' + sub + '" in: ' + j.slice(0, 200)); }

t('semicolon runs both', () => {
  const c = mkctx(); const r = run(c, 'echo one; echo two');
  eq(strip(r.out.join('|')), 'two', 'last output wins');
});
t('&& runs only on success', () => {
  const c = mkctx();
  const r1 = run(c, 'cat /nope && echo yes'); eq(r1.out.length, 0, 'no output');
  const r2 = run(c, 'cat a.txt && echo yes'); has(r2.out, 'yes');
});
t('|| runs only on failure', () => {
  const c = mkctx();
  has(run(c, 'cat /nope || echo rescued').out, 'rescued');
  eq(run(c, 'cat a.txt || echo nope').out.join(''), 'alpha');
});
t('2>/dev/null hides stderr', () => {
  const c = mkctx(); const r = run(c, 'cat /nope 2>/dev/null');
  eq(r.err, [], 'stderr hidden'); eq(r.out, []);
});
t('2>&1 merges stderr into stdout', () => {
  const c = mkctx(); const r = run(c, 'cat /nope 2>&1');
  eq(r.err.length, 0); has(r.out, 'No such file');
});
t('stderr to a file', () => {
  const c = mkctx(); run(c, 'cat /nope 2> err.log');
  has([CE.VFS.get(c.fs, '/home/zero/err.log').c], 'No such file');
});
t('glob expands', () => {
  const c = mkctx(); has(run(c, 'ls *.txt').out, 'a.txt');
  const r = run(c, 'cat *.txt'); has(r.out, 'alpha'); has(r.out, 'beta');
  if (strip(r.out.join('')).indexOf('x,y') >= 0) throw new Error('csv should not match *.txt');
});
t('glob in a subdirectory', () => {
  const c = mkctx(); has(run(c, 'cat sub/*.txt').out, 'deep');
});
t('input redirection', () => {
  const c = mkctx(); const r = run(c, 'grep alpha < a.txt');
  has(r.out, 'alpha');
});
t('trailing pipe is a syntax error', () => {
  const c = mkctx(); const r = run(c, 'ls |');
  if (r.code !== 2) throw new Error('code ' + r.code);
  has(r.err, 'syntax error');
});
t('grep -e pattern', () => {
  const c = mkctx(); has(run(c, 'grep -e alpha a.txt').out, 'alpha');
});
t('touch on a bad path errors', () => {
  const c = mkctx(); const r = run(c, 'touch /nope/dir/file');
  if (!r.err.length) throw new Error('no error');
  has(r.err, 'No such file');
});
t('echo $? shows the last exit code', () => {
  const c = mkctx();
  run(c, 'cat /nope');
  eq(strip(run(c, 'echo $?').out[0]), '1');
  run(c, 'cat a.txt');
  eq(strip(run(c, 'echo $?').out[0]), '0');
});
t('cd - goes back', () => {
  const c = mkctx();
  run(c, 'cd sub'); run(c, 'cd -');
  eq(c.cwd, '/home/zero');
});
t('mkdir -p builds the chain', () => {
  const c = mkctx(); const r = run(c, 'mkdir -p out/a/b/c');
  eq(r.err, []);
  if (!CE.VFS.get(c.fs, '/home/zero/out/a/b/c')) throw new Error('missing deep dir');
});
t('mkdir without -p still errors', () => {
  const c = mkctx(); const r = run(c, 'mkdir nope/deep');
  has(r.err, 'No such file');
});
t('permission denied names the file', () => {
  const c = mkctx(); const r = run(c, 'cat /root/secret');
  has(r.err, '/root/secret');
  has(r.err, 'Permission denied');
});
t('quoted glob is not expanded (find -name "*.txt")', () => {
  const c = mkctx();
  const r = run(c, 'find . -name "*.txt"');
  const j = strip(r.out.join('\n'));
  if (j.indexOf('a.txt') < 0 || j.indexOf('b.txt') < 0) throw new Error('quoted pattern was expanded: ' + j);
});
t('quoted glob passed to ls is literal', () => {
  const c = mkctx();
  const r = run(c, 'ls "*.txt"');
  if (!r.err.length) throw new Error('expected an error for a literal *.txt');
  has(r.err, '*.txt');
});
t('quoted redirect token is not a redirect', () => {
  const c = mkctx();
  const r = run(c, "echo '2>/dev/null'");
  eq(strip(r.out.join('')), '2>/dev/null');
  if (CE.VFS.get(c.fs, '/home/zero/dev')) throw new Error('created a file from a quoted redirect');
});
t('quoted redirect target keeps its spaces', () => {
  const c = mkctx();
  const r = run(c, 'echo hello > "out file.txt"');
  eq(r.err, []);
  const n = CE.VFS.get(c.fs, '/home/zero/out file.txt');
  if (!n || n.c.indexOf('hello') < 0) throw new Error('quoted filename not used');
});
t('cp into a directory that does not exist fails', () => {
  const c = mkctx();
  const r = run(c, 'cp a.txt ~/nope/');
  if (r.code === 0) throw new Error('exited 0');
  has(r.err, 'Not a directory');
  if (CE.VFS.get(c.fs, '/home/zero/nope')) throw new Error('created a file called nope');
});
t('mv into a directory that does not exist fails', () => {
  const c = mkctx();
  const r = run(c, 'mv a.txt ~/nope/');
  if (r.code === 0) throw new Error('exited 0');
  has(r.err, 'Not a directory');
  if (CE.VFS.get(c.fs, '/home/zero/nope')) throw new Error('created a file called nope');
});
t('cp a file onto an existing file overwrites it', () => {
  const c = mkctx();
  const r = run(c, 'cp a.txt b.txt');
  eq(r.err, []);
  eq(r.code, 0);
  const n = CE.VFS.get(c.fs, '/home/zero/b.txt');
  if (!n || n.c.indexOf('alpha') < 0) throw new Error('b.txt was not overwritten: ' + (n && n.c));
});
t('cp -r a directory onto a file fails', () => {
  const c = mkctx();
  const r = run(c, 'cp -r sub a.txt');
  if (r.code === 0) throw new Error('exited 0');
  has(r.err, 'cannot overwrite non-directory');
});
t('mv a file onto an existing file overwrites it', () => {
  const c = mkctx();
  const r = run(c, 'mv a.txt b.txt');
  eq(r.err, []);
  if (CE.VFS.get(c.fs, '/home/zero/a.txt')) throw new Error('source still there');
  const n = CE.VFS.get(c.fs, '/home/zero/b.txt');
  if (!n || n.c.indexOf('alpha') < 0) throw new Error('b.txt was not replaced');
});
t('mv a directory onto a file fails', () => {
  const c = mkctx();
  const r = run(c, 'mv sub a.txt');
  if (r.code === 0) throw new Error('exited 0');
  has(r.err, 'cannot overwrite non-directory');
});
t('help hides internals and counts', () => {
  const c = mkctx(); const r = run(c, 'help');
  const all = strip(r.out.join('\n'));
  if (/b64enc|b64dec|sha256\b/.test(all)) throw new Error('leaked internal');
  has([all], 'COMMANDS ON THIS RELAY');
});
t('exit leaves a sudo session, not the ssh message', () => {
  const c = mkctx();
  run(c, 'sudo -i');
  eq(c.user.name, 'root');
  const r = run(c, 'exit');
  eq(c.user.name, 'zero');
  if (strip(r.out.join(' ')).indexOf('Connection to') >= 0) throw new Error('ssh message on sudo exit');
});
t('su needs no password', () => {
  const c = mkctx(); const r = run(c, 'su root');
  eq(c.user.name, 'root'); eq(r.ask, undefined);
});

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
