/* Cyber Empire - screens, terminal rendering, cards. */
(function () {
  var CE = (window.CE = window.CE || {});
  var U = (CE.UI = {});
  var $ = function (id) { return document.getElementById(id); };

  function esc(s) {
    return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
  }
  var OPEN = { '\x01': '<span class="hl">', '\x03': '<span class="ac">', '\x05': '<span class="dim">', '\x07': '<span class="bad">' };
  var CLOSE = { '\x02': '</span>', '\x04': '</span>', '\x06': '</span>', '\x08': '</span>' };
  function markup(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (OPEN[ch]) out += OPEN[ch];
      else if (CLOSE[ch]) out += CLOSE[ch];
      else out += esc(ch);
    }
    return out;
  }
  U.markup = markup;
  U.esc = esc;

  U.show = function (name) {
    ['boot', 'menu', 'game'].forEach(function (k) {
      $('screen-' + k).classList.toggle('hidden', k !== name);
    });
  };

  /* ---------------- terminal ---------------- */
  var sb = null;
  function scrollBottom() {
    var t = $('terminal');
    if (t) t.scrollTop = t.scrollHeight;
  }
  U.print = function (lines, cls) {
    sb = sb || $('scrollback');
    (lines || []).forEach(function (l) {
      var d = document.createElement('div');
      d.className = 'line' + (cls ? ' ' + cls : '');
      d.innerHTML = markup(l === '' ? ' ' : l);
      sb.appendChild(d);
    });
    if (!lines || !lines.length) {
      var g = document.createElement('div');
      g.className = 'line gap';
      sb.appendChild(g);
    }
    scrollBottom();
  };
  U.gap = function () { U.print(['']); };
  U.printCmd = function (prompt, text) {
    sb = sb || $('scrollback');
    var d = document.createElement('div');
    d.className = 'line cmd';
    d.innerHTML = '<span class="ac">' + esc(prompt) + '</span> ' + esc(text);
    sb.appendChild(d);
    scrollBottom();
  };
  U.clear = function () {
    sb = $('scrollback');
    sb.innerHTML = '';
  };
  U.setPrompt = function (p) { $('prompt').textContent = p; };
  U.setInput = function (text, pos) {
    var el = $('input-text');
    var cur = $('cursor');
    var p = pos === undefined ? text.length : pos;
    el.innerHTML = esc(text.slice(0, p));
    cur.style.display = 'inline-block';
    var rest = text.slice(p);
    if (rest) {
      var span = document.createElement('span');
      span.className = 'dim';
      span.textContent = rest;
      el.appendChild(span);
    }
  };
  U.setObjective = function (text, done) {
    $('objective-text').textContent = text;
    $('objective').classList.toggle('done', !!done);
  };
  U.setHud = function (o) {
    if (o.job) $('hud-job').textContent = o.job;
    if (o.title) $('hud-title').textContent = o.title;
    if (o.credits !== undefined) $('hud-credits').textContent = o.credits + ' CR';
  };
  U.setChips = function (list, handlers) {
    var bar = $('keybar');
    bar.innerHTML = '';
    var scroll = document.createElement('div');
    scroll.className = 'chips-scroll';
    (list || []).forEach(function (c) {
      var b = document.createElement('button');
      b.className = 'chip';
      // a long command gets a short label on the chip; the full command is what gets inserted
      b.textContent = c.length > 24 ? c.slice(0, 22).replace(/\s+$/, '') + '\u2026' : c;
      b.title = c;
      b.setAttribute('aria-label', c);
      b.addEventListener('click', function (e) { e.preventDefault(); handlers.insert(c); });
      scroll.appendChild(b);
    });
    bar.appendChild(scroll);
    var keys = document.createElement('div');
    keys.className = 'chips-keys';
    var touch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    var keyList = touch ? [['RUN', 'run']] : [['Tab', 'tab'], ['\u2191', 'up'], ['\u2193', 'down'], ['RUN', 'run']];
    keyList.forEach(function (pair) {
      var b = document.createElement('button');
      b.className = 'chip key' + (pair[1] === 'run' ? ' run' : '');
      b.textContent = pair[0];
      b.addEventListener('click', function (e) { e.preventDefault(); handlers[pair[1]](); });
      keys.appendChild(b);
    });
    bar.appendChild(keys);
  };

  /* A chip that appears only after the player has earned it (a password they read). */
  U.addChip = function (text, handler) {
    var scroll = document.querySelector('#keybar .chips-scroll');
    if (!scroll) return;
    var b = document.createElement('button');
    b.className = 'chip earned';
    b.textContent = text;
    b.addEventListener('click', function (e) { e.preventDefault(); handler(text); });
    scroll.appendChild(b);
  };

  /* ---------------- boot ---------------- */
  var BOOT = [
    ['relay boot 6.8.0-45-generic  x86_64', 120],
    ['[  OK  ] mounted /dev/relay0 on /', 260],
    ['[  OK  ] started sshd.service', 220],
    ['[  OK  ] started tor-proxy.service', 200],
    ['[  OK  ] loaded profile: zero', 260],
    ['[  OK  ] escrow link established  (VNT-OPS-0091)', 300],
    ['', 120],
    ['sixteen thousand operators on this relay.', 340],
    ['none of them have met the client.', 420]
  ];
  U.boot = function (done) {
    var el = $('boot-log');
    el.innerHTML = '';
    var i = 0;
    function step() {
      if (i >= BOOT.length) {
        setTimeout(done, 520);
        return;
      }
      var line = BOOT[i++];
      var d = document.createElement('div');
      d.innerHTML = line[0].indexOf('[  OK  ]') === 0
        ? line[0].replace('[  OK  ]', '<span class="ok">[  OK  ]</span>')
        : '<span class="hi">' + esc(line[0]) + '</span>';
      el.appendChild(d);
      setTimeout(step, line[1]);
    }
    step();
  };

  /* ---------------- menu ---------------- */
  U.menu = function (state) {
    var wrap = $('screen-menu');
    var levels = state.levels;
    var done = state.done || {};
    var max = state.maxLevel || 1;
    var cells = levels.map(function (l) {
      var isDone = !!done[l.id];
      var locked = l.id > max;
      return '<button class="job-cell' + (isDone ? ' done' : '') + (locked ? ' locked' : '') + '" data-id="' + l.id + '"' +
        (locked ? ' disabled' : '') + '><span class="n">' + (isDone ? 'DONE' : 'JOB ' + String(l.id).padStart(3, '0')) + '</span>' +
        '<span class="t">' + esc(l.title) + '</span></button>';
    }).join('');
    var finished = !!done[30];
    wrap.innerHTML =
      '<div class="menu-wrap">' +
      '<div class="brand"><h1>CYBER<span>//</span>EMPIRE</h1></div>' +
      '<div class="menu-tag">REAL COMMANDS. REAL SHELL. THIRTY JOBS.</div>' +
      '<p class="menu-sub">You are <b>zero</b>, a freelance operator on a relay. WIRE sends the jobs. ' +
      'Every command you type runs against a real filesystem: permissions, owners and processes all behave. ' +
      'Type <b>help</b> inside a job if you get lost.</p>' +
      '<div class="menu-actions">' +
      '<button class="btn primary" id="m-continue">' + (finished ? 'REPLAY' : state.started ? 'CONTINUE - JOB ' + String(max).padStart(3, '0') : 'START JOB 001') + '</button>' +
      '<button class="btn ghost" id="m-sound">SOUND: ' + (state.muted ? 'OFF' : 'ON') + '</button>' +
      '<button class="btn ghost" id="m-reset">RESET PROGRESS</button>' +
      '</div>' +
      '<div class="menu-stats"><span>CREDITS <b>' + (state.credits || 0) + '</b></span>' +
      '<span>JOBS CLOSED <b>' + Object.keys(done).length + '/30</b></span>' +
      '<span>STATUS <b>' + (finished ? 'OFF THE RELAY' : state.started ? 'ACTIVE' : 'UNKNOWN') + '</b></span></div>' +
      '<div class="jobs-head">JOBS</div><div class="jobs-grid">' + cells + '</div>' +
      '<div class="menu-foot">A puzzle game about typing the right thing. No installs, no account, saves on this device.<br>' +
      'Tip: on a phone, tap a command below the terminal instead of typing it.</div>' +
      '</div>';
    return wrap;
  };
})();

(function () {
  var CE = window.CE, U = CE.UI;
  var $ = function (id) { return document.getElementById(id); };

  U.overlay = function (html) {
    var o = $('overlay');
    o.innerHTML = html;
    o.classList.remove('hidden');
    return o;
  };
  U.close = function () {
    var o = $('overlay');
    o.classList.add('hidden');
    o.innerHTML = '';
  };
  U.isOpen = function () { return !$('overlay').classList.contains('hidden'); };

  U.brief = function (level, credits, onClose) {
    var o = U.overlay(
      '<div class="card"><div class="from"><span>INCOMING // WIRE</span><span class="sig">' + level.code + '</span></div>' +
      '<div class="body">' + U.esc(level.brief) + '</div>' +
      '<div class="goal-line"><b>OBJECTIVE</b> ' + U.esc(level.goal) + '</div>' +
      '<div class="actions"><button class="btn primary" id="c-ok">UNDERSTOOD</button>' +
      '<span class="dim" style="font-size:11.5px;align-self:center">escrow ' + (level.reward || 0) + ' CR</span></div></div>');
    o.querySelector('#c-ok').addEventListener('click', function () { U.close(); onClose && onClose(); });
  };

  U.complete = function (level, total, onNext, onMenu, outro) {
    var o = U.overlay(
      '<div class="card"><div class="from"><span>JOB CLOSED</span><span class="sig">' + level.code + '</span></div>' +
      '<h2>' + U.esc(level.title).toUpperCase() + '</h2>' +
      '<div class="sub">payment released from escrow</div>' +
      '<div class="body">' + U.esc(outro || level.outro || 'Job closed.') + '</div>' +
      '<p class="pay">+' + (level.reward || 0) + ' CR &nbsp; <span class="dim">balance ' + total + ' CR</span></p>' +
      '<div class="actions"><button class="btn primary" id="c-next">NEXT JOB</button>' +
      '<button class="btn ghost" id="c-menu">MENU</button></div></div>');
    o.querySelector('#c-next').addEventListener('click', function () { U.close(); onNext && onNext(); });
    o.querySelector('#c-menu').addEventListener('click', function () { U.close(); onMenu && onMenu(); });
  };

  U.choice = function (level, onPick) {
    var opts = level.choice.options.map(function (o) {
      return '<button class="choice-opt" data-id="' + o.id + '">' + U.esc(o.label) +
        '<span class="note">' + U.esc(o.note || '') + '</span></button>';
    }).join('');
    var el = U.overlay(
      '<div class="card"><div class="from"><span>DECISION</span><span class="sig">' + level.code + '</span></div>' +
      '<div class="body">' + U.esc(level.choice.prompt) + '</div>' +
      '<div class="actions" style="display:block;margin-top:16px">' + opts + '</div></div>');
    Array.prototype.forEach.call(el.querySelectorAll('.choice-opt'), function (b) {
      b.addEventListener('click', function () { U.close(); onPick(b.getAttribute('data-id')); });
    });
  };

  U.ending = function (end, stats, onMenu, onRestart) {
    var o = U.overlay(
      '<div class="card"><div class="from"><span>END OF THE RELAY</span><span class="sig">30 / 30</span></div>' +
      '<h2 class="end-title">' + U.esc(end.title) + '</h2>' +
      (end.path ? '<div class="end-path">' + U.esc(end.path) + '</div>' : '') +
      '<div class="end-body">' + end.lines.map(function (l) { return '<p>' + U.esc(l) + '</p>'; }).join('') + '</div>' +
      '<p class="pay">' + stats.credits + ' CR earned &nbsp; <span class="dim">' + stats.jobs + ' jobs closed</span></p>' +
      '<div class="actions"><button class="btn primary" id="c-menu">BACK TO MENU</button>' +
      '<button class="btn ghost" id="c-again">PLAY AGAIN</button></div></div>');
    o.querySelector('#c-menu').addEventListener('click', function () { U.close(); onMenu && onMenu(); });
    o.querySelector('#c-again').addEventListener('click', function () { U.close(); onRestart && onRestart(); });
  };

  U.confirm = function (title, body, yes, onYes) {
    var o = U.overlay(
      '<div class="card"><div class="from"><span>' + U.esc(title) + '</span></div>' +
      '<div class="body">' + U.esc(body) + '</div>' +
      '<div class="actions"><button class="btn" id="c-yes">' + U.esc(yes) + '</button>' +
      '<button class="btn ghost" id="c-no">CANCEL</button></div></div>');
    o.querySelector('#c-yes').addEventListener('click', function () { U.close(); onYes && onYes(); });
    o.querySelector('#c-no').addEventListener('click', function () { U.close(); });
  };
})();
