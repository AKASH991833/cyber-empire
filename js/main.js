/* Cyber Empire - game flow, input, save. */
(function () {
  var CE = window.CE, UI = CE.UI, E = CE.Engine, A = CE.Audio, S = CE.Shell, V = CE.VFS;
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'cyber-empire-save-v1';
  var LEVELS = CE.Levels.list;

  var save = { v: 1, maxLevel: 1, credits: 0, done: {}, choices: {}, muted: false, started: false };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) save = Object.assign(save, JSON.parse(raw));
  } catch (e) {}

  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {}
  }

  var st = { level: null, ctx: null, input: '', pos: 0, hist: -1, hint: 0, over: false, asking: false, chipsAdded: {} };
  var inputEl;

  /* ---------------- terminal input ---------------- */
  function render() {
    UI.setInput(st.input, st.pos);
  }
  function setInput(text, pos) {
    st.input = text;
    st.pos = pos === undefined ? text.length : pos;
    if (inputEl) { inputEl.value = text; try { inputEl.setSelectionRange(st.pos, st.pos); } catch (e) {} }
    render();
  }
  function insert(text) {
    var before = st.input.slice(0, st.pos), after = st.input.slice(st.pos);
    var joined = before + text;
    setInput(joined + after, joined.length);
  }
  function focusInput() { if (inputEl && !UI.isOpen()) inputEl.focus({ preventScroll: true }); }

  function completion() {
    var line = st.input;
    var parts = line.split(' ');
    var last = parts[parts.length - 1];
    var cands = [];
    if (parts.length === 1) {
      cands = Object.keys(S.C).filter(function (n) { return n.indexOf(last) === 0; }).sort();
    } else {
      var slash = last.lastIndexOf('/');
      var dir = slash >= 0 ? last.slice(0, slash + 1) : '';
      var base = last.slice(dir.length);
      var node = V.get(st.ctx.fs, S.abs(st.ctx, dir || '.'));
      if (node && node.t === 'd') {
        cands = Object.keys(node.kids).filter(function (n) { return n.indexOf(base) === 0; })
          .map(function (n) { return dir + n + (node.kids[n].t === 'd' ? '/' : ''); }).sort();
      }
    }
    if (!cands.length) { A.denied(); return; }
    if (cands.length === 1) {
      parts[parts.length - 1] = cands[0] + (cands[0].slice(-1) === '/' ? '' : ' ');
      setInput(parts.join(' '));
      A.chime();
      return;
    }
    var common = cands[0];
    cands.forEach(function (c) {
      var i = 0;
      while (i < common.length && i < c.length && common[i] === c[i]) i++;
      common = common.slice(0, i);
    });
    if (common.length > base.length) {
      parts[parts.length - 1] = dir + common;
      setInput(parts.join(' '));
    }
    UI.print(['  ' + cands.join('   ')], 'dim');
  }

  /* ---------------- level lifecycle ---------------- */
  function startLevel(id, opts) {
    var level = LEVELS.filter(function (l) { return l.id === id; })[0];
    if (!level) return;
    st.level = level;
    st.ctx = E.makeCtx(level);
    E.restoreHome(st.ctx, save.home);
    st.hint = 0;
    st.over = false;
    st.asking = false;
    st.hist = -1;
    st.chipsAdded = {};
    setInput('');
    UI.show('game');
    UI.clear();
    UI.setHud({ job: level.code, title: level.title, credits: save.credits });
    UI.setObjective(level.goal, false);
    UI.setPrompt(E.prompt(st.ctx));
    UI.setChips(level.bar, { insert: insert, tab: completion, up: historyPrev, down: historyNext, run: function () { submit(); } });
    UI.print(['\x05relay://\x06' + level.code + '\x05  \x06' + '\x03' + level.title + '\x04', ''], 'sys');
    String(level.brief).split('\n').forEach(function (l) {
      if (l.trim()) UI.print(['\x05' + l + '\x06'], 'dim');
    });
    UI.print(['', '\x05--- ' + level.goal + ' ---\x06', ''], 'dim');
    UI.print(['\x05\x03help\x04\x05 lists every command on this box, \x03man CMD\x04\x05 explains one.\x06', ''], 'dim');
    CE.Portal.gameplayStart();
    focusInput();
    if (!opts || !opts.silent) {
      UI.brief(level, save.credits, function () { focusInput(); });
    }
  }

  function historyPrev() {
    if (!st.ctx.history.length) return;
    if (st.hist < 0) st.hist = st.ctx.history.length;
    st.hist = Math.max(0, st.hist - 1);
    setInput(st.ctx.history[st.hist] || '');
  }
  function historyNext() {
    if (!st.ctx.history.length) return;
    if (st.hist < 0) return;
    st.hist = Math.min(st.ctx.history.length, st.hist + 1);
    setInput(st.hist >= st.ctx.history.length ? '' : st.ctx.history[st.hist]);
  }

  function submit() {
    if (st.over) return;
    var line = st.input;
    var prompt = E.prompt(st.ctx);
    if (st.asking) {
      UI.printCmd(prompt, '*'.repeat(Math.max(0, line.length)));
      st.asking = false;
    } else {
      UI.printCmd(prompt, line);
    }
    setInput('');
    if (!line.trim()) { return; }
    A.enter();
    var res;
    try {
      res = E.feed(st.ctx, line);
    } catch (err) {
      UI.print(['\x07internal fault: ' + (err && err.message) + '\x08'], 'bad');
      return;
    }
    if (res.clear) UI.clear();
    if (res.out && res.out.length) UI.print(res.out);
    if (res.err && res.err.length) { UI.print(res.err, 'bad'); A.denied(); }
    UI.setPrompt(E.prompt(st.ctx));
    if (res.ask) {
      st.asking = true;
      UI.print(['\x05' + (res.ask.label || 'password: ') + '\x06'], 'dim');
    }
    if (res.reset) { startLevel(st.level.id); return; }
    if (st.level.chipOnRead) {
      st.level.chipOnRead.forEach(function (c) {
        if (st.ctx.seen(c.path) && !st.chipsAdded[c.chip]) {
          st.chipsAdded[c.chip] = 1;
          UI.addChip(c.chip, insert);
        }
      });
    }
    save.home = E.snapshotHome(st.ctx);
    persist();
    if (E.judge(st.ctx)) { finish(); return; }
    if (res.code === 127) A.error();
    focusInput();
  }

  function finish() {
    st.over = true;
    var level = st.level;
    UI.setObjective(level.goal, true);
    CE.Portal.gameplayStop();
    A.success();
    if (!save.done[level.id]) save.credits += level.reward || 0;
    save.done[level.id] = 1;
    save.maxLevel = Math.max(save.maxLevel, Math.min(30, level.id + 1));
    save.started = true;
    var outro = level.outro;
    if (level.resolveChoice) {
      var picked = level.resolveChoice(st.ctx);
      save.choices[level.id] = picked;
      if (level.outroFor && level.outroFor[picked]) outro = level.outroFor[picked];
    }
    save.home = E.snapshotHome(st.ctx);
    persist();
    UI.setHud({ credits: save.credits });
    var after = function () {
      if (level.id >= 30) return ending();
      UI.complete(level, save.credits, function () {
        CE.Portal.commercialBreak().then(function () { startLevel(level.id + 1); });
      }, toMenu, outro);
    };
    if (level.choice) {
      UI.choice(level, function (pick) {
        save.choices[level.id] = pick;
        if (pick === 'keep' && level.id === 22) {
          var src = E.node(st.ctx, '/srv/drop/dossier.txt');
          if (src) {
            var outDir = E.node(st.ctx, '/home/zero/out');
            if (!outDir) { V.mkdir(st.ctx.fs, '/home/zero/out', 493, 'zero:zero'); }
            V.write(st.ctx.fs, '/home/zero/out/dossier.txt', src.c);
          }
        }
        save.home = E.snapshotHome(st.ctx);
        persist();
        after();
      });
    } else {
      after();
    }
  }

  function ending() {
    var end = CE.Levels.ending(save);
    var kept = save.choices['22'] === 'keep';
    var witness = save.choices['27'] === 'keep';
    end.path = (kept ? 'You kept a copy of the dossier' : 'You handed the dossier over') + ', and ' +
      (witness ? 'you kept her contact.' : 'you deleted her contact.');
    UI.ending(end, { credits: save.credits, jobs: Object.keys(save.done).length }, toMenu, function () {
      UI.confirm('RESTART', 'Play the thirty jobs again from job 001? Your credits and choices start over.', 'RESTART', function () {
        var muted = save.muted;
        save = { v: 1, maxLevel: 1, credits: 0, done: {}, choices: {}, muted: muted, started: false };
        persist();
        startLevel(1);
      });
    });
    save.finished = true;
    persist();
  }

  /* ---------------- menu ---------------- */
  function toMenu() {
    CE.Portal.gameplayStop();
    if (st.ctx) save.home = E.snapshotHome(st.ctx);
    persist();
    UI.close();
    UI.show('menu');
    var wrap = UI.menu({
      levels: LEVELS, done: save.done, maxLevel: save.maxLevel,
      credits: save.credits, muted: save.muted, started: save.started
    });
    $('m-continue').addEventListener('click', function () {
      startLevel(save.finished ? 1 : Math.min(save.maxLevel, 30));
    });
    $('m-sound').addEventListener('click', function () {
      save.muted = !save.muted; persist(); A.setMuted(save.muted); toMenu();
    });
    $('m-reset').addEventListener('click', function () {
      UI.confirm('RESET', 'Wipe saved progress on this device and start again from job 001?', 'RESET', function () {
        save = { v: 1, maxLevel: 1, credits: 0, done: {}, choices: {}, muted: save.muted, started: false };
        persist(); toMenu();
      });
    });
    Array.prototype.forEach.call(wrap.querySelectorAll('.job-cell'), function (b) {
      b.addEventListener('click', function () {
        var id = parseInt(b.getAttribute('data-id'), 10);
        if (id <= save.maxLevel) startLevel(id);
      });
    });
  }

  /* ---------------- wiring ---------------- */
  function boot() {
    inputEl = $('hidden-input');
    A.setMuted(save.muted);
    $('btn-menu').addEventListener('click', toMenu);
    $('btn-brief').addEventListener('click', function () {
      if (st.level && !st.over) UI.brief(st.level, save.credits, focusInput);
    });
    $('btn-hint').addEventListener('click', function () {
      if (!st.level) return;
      var h = st.level.hints[Math.min(st.hint, st.level.hints.length - 1)];
      st.hint++;
      UI.print(['\x05HINT \x06' + h + '\x05', ''], 'hint-line');
      A.chime();
      focusInput();
    });
    $('btn-sound').addEventListener('click', function () {
      save.muted = !save.muted; persist(); A.setMuted(save.muted);
      $('btn-sound').classList.toggle('off', save.muted);
    });
    $('btn-sound').classList.toggle('off', save.muted);

    inputEl.addEventListener('input', function () {
      st.input = inputEl.value;
      st.pos = inputEl.selectionStart === null ? st.input.length : inputEl.selectionStart;
      render();
      A.type();
    });
    inputEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter') { ev.preventDefault(); submit(); return; }
      if (ev.key === 'Tab') { ev.preventDefault(); completion(); return; }
      if (ev.key === 'ArrowUp') { ev.preventDefault(); historyPrev(); return; }
      if (ev.key === 'ArrowDown') { ev.preventDefault(); historyNext(); return; }
      if (ev.key === 'Escape') { if (UI.isOpen()) UI.close(); return; }
      if (ev.key === 'c' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); UI.printCmd(E.prompt(st.ctx), st.input + '^C'); setInput(''); return; }
      if (ev.key === 'l' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); UI.clear(); return; }
    });
    $('terminal').addEventListener('click', function (e) {
      if (e.target.tagName !== 'BUTTON') focusInput();
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && UI.isOpen()) UI.close();
      if (!UI.isOpen() && document.activeElement !== inputEl && ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey) focusInput();
    });
    document.addEventListener('touchstart', function () { A.unlock(); }, { passive: true });
    document.addEventListener('mousedown', function () { A.unlock(); });

    UI.boot(function () {
      CE.Portal.loadingFinished();
      toMenu();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
