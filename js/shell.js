/* Cyber Empire - the shell.
   Parses a line, runs real commands against the virtual filesystem, returns output.
   Markup inside output lines: \x01..\x02 highlight, \x03..\x04 accent,
   \x05..\x06 dim, \x07..\x08 bad. The terminal renders them. */
(function () {
  var CE = (window.CE = window.CE || {});
  var V = CE.VFS;
  var S = (CE.Shell = {});
  var HL = function (s) { return '\x01' + s + '\x02'; };
  var AC = function (s) { return '\x03' + s + '\x04'; };
  var DM = function (s) { return '\x05' + s + '\x06'; };
  var BAD = function (s) { return '\x07' + s + '\x08'; };
  S.HL = HL; S.AC = AC; S.DM = DM; S.BAD = BAD;

  /* ---------------- tokenizer ---------------- */
  S.splitPipeline = function (line) {
    var segs = [], cur = '', q = null;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (q) { cur += ch; if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === '|') { segs.push(cur); cur = ''; continue; }
      cur += ch;
    }
    segs.push(cur);
    return segs;
  };

  /* Returns [{v: text, q: was any of it quoted}]. Quoting matters: a quoted
     word is never globbed and a quoted "2>" is not a redirect. */
  S.tokenize = function (seg) {
    var out = [], cur = '', q = null, esc = false, quoted = false;
    function flush() {
      if (cur !== '' || quoted) { out.push({ v: cur, q: quoted }); cur = ''; quoted = false; }
    }
    for (var i = 0; i < seg.length; i++) {
      var ch = seg.charAt(i);
      if (esc) { cur += ch; esc = false; continue; }
      if (ch === '\\') { esc = true; continue; }
      if (q) { if (ch === q) q = null; else { cur += ch; quoted = true; } continue; }
      if (ch === '"' || ch === "'") { q = ch; quoted = true; continue; }
      if (ch === ' ' || ch === '\t') { flush(); continue; }
      cur += ch;
    }
    flush();
    return out;
  };

  /* Plain strings, for callers that do not care about quoting. */
  S.words = function (seg) { return S.tokenize(seg).map(function (t) { return t.v; }); };

  /* ---------------- helpers ---------------- */
  function home(ctx) { return (ctx.user && ctx.user.home) || '/home/' + (ctx.user ? ctx.user.name : 'zero'); }
  function abs(ctx, p) {
    if (!p) return ctx.cwd;
    if (p === '~') return home(ctx);
    if (p.indexOf('~/') === 0) return V.normalize(home(ctx) + p.slice(1));
    return V.join(ctx.cwd, p);
  }
  S.home = home;
  S.abs = abs;

  function ok(out) { return { out: out || [], err: [], code: 0 }; }
  function bad(msg, code) { return { out: [], err: Array.isArray(msg) ? msg : [msg], code: code === undefined ? 1 : code }; }

  function need(node, ctx, what, label) {
    if (!V.can(node, ctx.user, what)) {
      return BAD(label + ': Permission denied');
    }
    return null;
  }

  function readFile(ctx, path, cmd) {
    var node = V.get(ctx.fs, path);
    var who = cmd || 'cat';
    if (!node) return { err: 'No such file or directory' };
    if (node.t === 'd') return { err: 'Is a directory' };
    if (!V.can(node, ctx.user, 'r')) return { err: null, denied: who + ': ' + path + ': Permission denied' };
    return { text: node.c };
  }

  function lineCount(t) { return t === '' ? 0 : t.split('\n').length - (/\n$/.test(t) ? 1 : 0); }
  function lines(t) {
    if (t === '') return [];
    var a = t.split('\n');
    if (a.length && a[a.length - 1] === '') a.pop();
    return a;
  }
  S.lines = lines;

  function fmtDate(ts) {
    var d = new Date(ts || Date.now());
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()];
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return mon + ' ' + (d.getDate() < 10 ? ' ' + d.getDate() : d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function parseFlags(argv, withValue) {
    var flags = {}, rest = [];
    withValue = withValue || [];
    for (var i = 0; i < argv.length; i++) {
      var a = argv[i];
      if (a.length > 1 && a.charAt(0) === '-' && a !== '--' && !/^-\d+$/.test(a)) {
        if (a.slice(0, 2) === '--') { flags[a.slice(2)] = true; continue; }
        var letters = a.slice(1);
        var consumed = false;
        for (var j = 0; j < letters.length; j++) {
          var L = letters[j];
          if (withValue.indexOf(L) >= 0 && j === letters.length - 1) {
            flags[L] = argv[++i]; consumed = true;
          } else if (withValue.indexOf(L) >= 0) {
            flags[L] = letters.slice(j + 1); consumed = true; break;
          } else flags[L] = true;
        }
        if (consumed) continue;
        continue;
      }
      rest.push(a);
    }
    return { f: flags, a: rest };
  }

  /* ---------------- command table ---------------- */
  var C = {};

  C.pwd = function (ctx) { return ok([ctx.cwd]); };

  C.cd = function (ctx, argv) {
    var arg = argv[0];
    var target;
    if (!arg) target = home(ctx);
    else if (arg === '-') {
      target = ctx.oldpwd || home(ctx);
      var back = ctx.cwd;
      var node2 = V.get(ctx.fs, target);
      if (!node2 || node2.t !== 'd' || !V.can(node2, ctx.user, 'x')) return bad('cd: ' + target + ': No such file or directory');
      ctx.oldpwd = back;
      ctx.cwd = target;
      return ok([target]);
    } else target = abs(ctx, arg);
    var node = V.get(ctx.fs, target);
    if (!node) return bad('cd: ' + arg + ': No such file or directory');
    if (node.t !== 'd') return bad('cd: ' + arg + ': Not a directory');
    if (!V.can(node, ctx.user, 'x')) return bad('cd: ' + arg + ': Permission denied');
    ctx.oldpwd = ctx.cwd;
    ctx.cwd = target;
    return ok();
  };

  C.ls = function (ctx, argv) {
    var p = parseFlags(argv, ['w']);
    var f = p.f;
    var targets = p.a.length ? p.a : ['.'];
    var out = [];
    targets.forEach(function (t, ti) {
      var path = abs(ctx, t);
      var node = V.getRaw(ctx.fs, path);
      if (!node) { out.push(BAD('ls: cannot access ' + t + ': No such file or directory')); return; }
      if (node.t !== 'd') { out.push(lsLine(ctx, node, V.basename(path), f)); return; }
      var denied = need(node, ctx, 'r', 'ls: ' + t);
      if (denied) { out.push(denied); return; }
      if (targets.length > 1) out.push(V.normalize(path) + ':');
      var names = Object.keys(node.kids).sort();
      if (!f.a) names = names.filter(function (n) { return n.charAt(0) !== '.'; });
      if (f.l) {
        out.push(DM('total ' + names.length));
        names.forEach(function (n) { out.push(lsLine(ctx, node.kids[n], n, f)); });
      } else if (names.length) {
        out.push(names.map(function (n) {
          var k = node.kids[n];
          return k.t === 'd' ? AC(n + '/') : n;
        }).join('  '));
      }
      if (f.R) {
        names.forEach(function (n) {
          var k = node.kids[n];
          if (k.t !== 'd') return;
          out.push('');
          out.push(V.normalize(path + '/' + n) + ':');
          var sub = C.ls.call(C, Object.assign({}, ctx, { cwd: V.normalize(path + '/' + n) }), f.l ? ['-l'] : []);
          sub.out.forEach(function (l) { out.push(l); });
        });
      }
    });
    return ok(out);
  };

  function lsLine(ctx, node, name, f) {
    if (!f.l) return node.t === 'd' ? AC(name) : name;
    var mode = V.modeString(node);
    var modeC = mode.charAt(0) === 'd' ? AC(mode) : mode;
    var owner = V.ownerName(node), group = V.groupName(node);
    var size = String(V.size(node));
    var line = modeC + ' 1 ' + owner + ' ' + group + ' ' +
      '     '.slice(0, Math.max(0, 6 - size.length)) + size + ' ' +
      fmtDate(node.mtime) + ' ' + (node.t === 'd' ? AC(name) : name);
    if (node.t === 'l') line += DM(' -> ' + node.to);
    return line;
  }

  C.cat = function (ctx, argv, stdin) {
    var p = parseFlags(argv);
    var files = p.a;
    var out = [];
    if (!files.length) return ok(stdin === undefined ? [] : lines(stdin));
    files.forEach(function (f) {
      var path = abs(ctx, f);
      var node = V.get(ctx.fs, path);
      if (!node) { out.push(BAD('cat: ' + f + ': No such file or directory')); return; }
      if (node.t === 'd') { out.push(BAD('cat: ' + f + ': Is a directory')); return; }
      var denied = need(node, ctx, 'r', 'cat: ' + f);
      if (denied) { out.push(denied); return; }
      ctx.markRead(path, node.c);
      var ls = lines(node.c);
      if (p.f.n) {
        var w = String(ls.length).length;
        ls = lines(node.c).map(function (l, i) {
          var n = String(i + 1);
          while (n.length < w) n = ' ' + n;
          return DM(n) + '  ' + l;
        });
      }
      ls.forEach(function (l) { out.push(l); });
    });
    return ok(out);
  };

  C.head = function (ctx, argv, stdin) { return S.headTail(ctx, argv, stdin, 'head'); };
  C.tail = function (ctx, argv, stdin) { return S.headTail(ctx, argv, stdin, 'tail'); };

  S.headTail = function (ctx, argv, stdin, which) {
    var p = parseFlags(argv, ['n']);
    var inline = p.a.length && /^-(\d+)$/.test(p.a[0]) ? p.a.shift().slice(1) : null;
    var n = parseInt(p.f.n || inline || '10', 10);
    if (isNaN(n)) n = 10;
    var src;
    if (p.a.length) {
      var r = readFile(ctx, abs(ctx, p.a[0]));
      if (r.err) return bad(which + ': ' + p.a[0] + ': ' + r.err);
      if (r.denied) return bad(r.denied);
      ctx.markRead(abs(ctx, p.a[0]), r.text);
      src = lines(r.text);
    } else src = lines(stdin || '');
    return ok(which === 'head' ? src.slice(0, n) : src.slice(Math.max(0, src.length - n)));
  };

  function regexFrom(pat, icase) {
    var src = pat;
    try { new RegExp(src); } catch (e) { src = pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    try { return new RegExp(src, icase ? 'i' : ''); } catch (e) { return new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), icase ? 'i' : ''); }
  }
  S.regexFrom = regexFrom;

  C.grep = function (ctx, argv, stdin) {
    var p = parseFlags(argv, ['e', 'm']);
    var f = p.f;
    if (p.f.e) p.a.unshift(p.f.e);
    if (!p.a.length) return bad('Usage: grep [-rinv] pattern [file...]');
    var pat = p.a.shift();
    var re = regexFrom(pat, f.i);
    var out = [], matches = 0;
    function scan(text, label, path) {
      var ls = lines(text);
      var hits = 0;
      ls.forEach(function (l, i) {
        var hit = re.test(l);
        if (f.v) hit = !hit;
        if (!hit) return;
        hits++;
        if (f.l) return;
        if (f.c) return;
        var shown = l;
        if (!f.v) {
          try { shown = l.replace(new RegExp(re.source, re.flags + 'g'), function (m) { return HL(m); }); } catch (e) {}
        }
        out.push((f.n ? DM(String(i + 1) + ':') : '') + (label ? AC(label + ':') : '') + shown);
      });
      if (f.c) out.push(String(hits));
      if (f.l && hits) out.push(label || path);
      matches += hits;
    }
    if (f.r) {
      var roots = p.a.length ? p.a : ['.'];
      roots.forEach(function (r) {
        var start = abs(ctx, r);
        V.walk(ctx.fs, start).forEach(function (it) {
          if (it.node.t !== 'f') return;
          if (!V.can(it.node, ctx.user, 'r')) return;
          ctx.markRead(it.path, it.node.c);
          scan(it.node.c, it.path.replace(/^\.\//, ''), it.path);
        });
      });
    } else if (p.a.length) {
      p.a.forEach(function (file) {
        var path = abs(ctx, file);
        var r = readFile(ctx, path);
        if (r.err) { out.push(BAD('grep: ' + file + ': ' + r.err)); return; }
        if (r.denied) { out.push(r.denied); return; }
        ctx.markRead(path, r.text);
        scan(r.text, p.a.length > 1 ? file : '', path);
      });
    } else {
      scan(stdin || '', '', 'stdin');
    }
    return { out: out, err: [], code: matches ? 0 : 1 };
  };

  C.find = function (ctx, argv) {
    var start = '.', name = null, type = null, maxdepth = 99;
    var i = 0;
    if (argv[0] && argv[0].charAt(0) !== '-') { start = argv[0]; i = 1; }
    for (; i < argv.length; i++) {
      var a = argv[i];
      if (a === '-name' || a === '-iname') name = argv[++i];
      else if (a === '-type') type = argv[++i];
      else if (a === '-maxdepth') maxdepth = parseInt(argv[++i], 10);
    }
    var root = abs(ctx, start);
    var node = V.get(ctx.fs, root);
    if (!node) return bad('find: ' + start + ': No such file or directory');
    var out = [];
    V.walk(ctx.fs, root).forEach(function (it) {
      if (it.depth > maxdepth) return;
      if (type && it.node.t !== type) return;
      if (name) {
        var re = new RegExp('^' + name.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
        if (!re.test(V.basename(it.path))) return;
      }
      out.push(it.node.t === 'd' ? AC(it.path) : it.path);
    });
    return ok(out);
  };

  C.stat = function (ctx, argv) {
    if (!argv.length) return bad('stat: missing operand');
    var path = abs(ctx, argv[0]);
    var node = V.get(ctx.fs, path);
    if (!node) return bad('stat: cannot statx \'' + argv[0] + '\': No such file or directory');
    var out = [
      '  File: ' + AC(V.normalize(path)),
      '  Size: ' + V.size(node) + '\tBlocks: 8\tIO Block: 4096\t' + (node.t === 'd' ? 'directory' : 'regular file'),
      'Access: (' + node.mode.toString(8).padStart(4, '0') + '/' + V.modeString(node) + ')  Uid: (' + V.ownerName(node) + ')   Gid: (' + V.groupName(node) + ')',
      'Modify: ' + new Date(node.mtime || Date.now()).toISOString()
    ];
    return ok(out);
  };

  C.file = function (ctx, argv) {
    if (!argv.length) return bad('file: missing operand');
    return ok(argv.map(function (f) {
      var path = abs(ctx, f);
      var node = V.get(ctx.fs, path);
      if (!node) return f + ': cannot open (No such file or directory)';
      if (node.t === 'd') return f + ': directory';
      if (node.t === 'l') return f + ': symbolic link to ' + node.to;
      var c = node.c || '';
      if (node.isTar) return f + ': gzip compressed data, from Unix (tar archive)';
      if (c.indexOf('\x00GZ') === 0) return f + ': gzip compressed data, from Unix';
      if (/^[\x09\x0a\x0d\x20-\x7e]*$/.test(c)) return f + ': ASCII text';
      return f + ': data';
    }));
  };

  C.whoami = function (ctx) { return ok([ctx.user.name]); };
  C.id = function (ctx) {
    var gs = ctx.user.groups && ctx.user.groups.length ? ctx.user.groups : [ctx.user.name];
    return ok(['uid=' + ctx.user.uid + '(' + ctx.user.name + ') gid=' + ctx.user.gid + '(' + ctx.user.name + ') groups=' +
      ctx.user.gid + '(' + ctx.user.name + ')' + gs.map(function (g) { return ',' + g; }).join('')]);
  };
  C.groups = function (ctx) {
    return ok([(ctx.user.groups && ctx.user.groups.length ? ctx.user.groups : [ctx.user.name]).join(' ')]);
  };

  C.echo = function (ctx, argv) {
    var text = argv.join(' ');
    text = text.replace(/\$\?/g, function () { return String(ctx.lastCode || 0); });
    text = text.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, function (m, k) { return ctx.env[k] !== undefined ? ctx.env[k] : ''; });
    return ok([text]);
  };
  C.env = function (ctx) {
    return ok(Object.keys(ctx.env).sort().map(function (k) { return k + '=' + ctx.env[k]; }));
  };
  C.export = function (ctx, argv) {
    argv.forEach(function (a) {
      var i = a.indexOf('=');
      if (i > 0) ctx.env[a.slice(0, i)] = a.slice(i + 1);
    });
    return ok();
  };
  C.hostname = function (ctx) { return ok([ctx.host || 'relay']); };
  C.uname = function (ctx, argv) {
    if (argv.indexOf('-a') >= 0) return ok(['Linux ' + (ctx.host || 'relay') + ' 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux']);
    return ok(['Linux']);
  };
  C.date = function () { return ok([new Date().toString().replace(/GMT.*/, 'UTC')]); };
  C.uptime = function (ctx) {
    return ok([' ' + new Date().toTimeString().slice(0, 5) + ' up 14 days,  3:11,  2 users,  load average: 0.08, 0.12, 0.09']);
  };

  CE.SHELL_TABLE = C;
  S.C = C;
  S.ok = ok;
  S.bad = bad;
  S.need = need;
  S.readFile = readFile;
  S.abs = abs;
  S.parseFlags = parseFlags;
  S.fmtDate = fmtDate;
  S.lineCount = lineCount;
})();

(function () {
  var CE = window.CE, V = CE.VFS, S = CE.Shell, C = S.C;
  var ok = S.ok, bad = S.bad, need = S.need, abs = S.abs, DM = S.DM, AC = S.AC, HL = S.HL, BAD = S.BAD;

  /* ---------------- file operations ---------------- */
  C.mkdir = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (!p.a.length) return bad('mkdir: missing operand');
    var errs = [];
    p.a.forEach(function (a) {
      var path = abs(ctx, a);
      var existing = V.get(ctx.fs, path);
      if (existing) { if (!p.f.p) errs.push('mkdir: cannot create directory \'' + a + '\': File exists'); return; }
      if (p.f.p) {
        var cur = '';
        var parts = V.normalize(path).split('/').filter(Boolean);
        for (var i = 0; i < parts.length; i++) {
          cur += '/' + parts[i];
          var node = V.get(ctx.fs, cur);
          if (node) { if (node.t !== 'd') { errs.push('mkdir: cannot create directory \'' + a + '\': Not a directory'); return; } continue; }
          var parent = V.get(ctx.fs, V.dirname(cur));
          if (!parent) { errs.push('mkdir: cannot create directory \'' + a + '\': No such file or directory'); return; }
          if (!V.can(parent, ctx.user, 'w')) { errs.push('mkdir: cannot create directory \'' + a + '\': Permission denied'); return; }
          V.mkdir(ctx.fs, cur, 493, ctx.user.name + ':' + ctx.user.name);
        }
        return;
      }
      var parent = V.get(ctx.fs, V.dirname(path));
      if (!parent || parent.t !== 'd') { errs.push('mkdir: cannot create directory \'' + a + '\': No such file or directory'); return; }
      if (!V.can(parent, ctx.user, 'w')) { errs.push('mkdir: cannot create directory \'' + a + '\': Permission denied'); return; }
      V.mkdir(ctx.fs, path, 493, ctx.user.name + ':' + ctx.user.name);
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  };

  C.touch = function (ctx, argv) {
    if (!argv.length) return bad('touch: missing file operand');
    var errs = [];
    argv.forEach(function (a) {
      var path = abs(ctx, a);
      var node = V.get(ctx.fs, path);
      if (node) { node.mtime = Date.now(); return; }
      var parent = V.get(ctx.fs, V.dirname(path));
      if (!parent) { errs.push('touch: cannot touch \'' + a + '\': No such file or directory'); return; }
      if (!V.can(parent, ctx.user, 'w')) { errs.push('touch: cannot touch \'' + a + '\': Permission denied'); return; }
      parent.kids[V.basename(path)] = V.file('', 420, ctx.user.name + ':' + ctx.user.name);
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  };

  C.rm = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (!p.a.length) return bad('rm: missing operand');
    var errs = [];
    p.a.forEach(function (a) {
      var path = abs(ctx, a);
      var node = V.getRaw(ctx.fs, path);
      if (!node) { if (!p.f.f) errs.push('rm: cannot remove \'' + a + '\': No such file or directory'); return; }
      if (node.t === 'd' && !p.f.r && !p.f.R) { errs.push('rm: cannot remove \'' + a + '\': Is a directory'); return; }
      if (node.lock) { errs.push('rm: cannot remove \'' + a + '\': Device or resource busy'); return; }
      var parent = V.get(ctx.fs, V.dirname(path));
      if (!V.can(parent, ctx.user, 'w')) { errs.push('rm: cannot remove \'' + a + '\': Permission denied'); return; }
      if (node.t === 'd' && Object.keys(node.kids).length && !(p.f.r || p.f.R)) {
        errs.push('rm: cannot remove \'' + a + '\': Directory not empty'); return;
      }
      V.remove(ctx.fs, path, true);
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  };

  C.cp = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (p.a.length < 2) return bad('cp: missing destination file operand');
    var destArg = p.a[p.a.length - 1];
    var dest = abs(ctx, p.a.pop());
    var destNode = V.get(ctx.fs, dest);
    var self = this;
    var errs = [];
    p.a.forEach(function (a) {
      var src = abs(ctx, a);
      var node = V.get(ctx.fs, src);
      if (!node) { errs.push('cp: cannot stat \'' + a + '\': No such file or directory'); return; }
      if (node.t === 'd' && !(p.f.r || p.f.R)) { errs.push('cp: -r not specified; omitting directory \'' + a + '\''); return; }
      if (!V.can(node, ctx.user, 'r')) { errs.push('cp: cannot open \'' + a + '\' for reading: Permission denied'); return; }
      if (!destNode && /\/$/.test(destArg)) {
        errs.push('cp: cannot create regular file \'' + dest + '\': Not a directory'); return;
      }
      var target = destNode && destNode.t === 'd' ? V.normalize(dest + '/' + V.basename(src)) : dest;
      if (node.t === 'd' && destNode && destNode.t !== 'd') { errs.push('cp: cannot overwrite non-directory \'' + dest + '\' with directory \'' + a + '\''); return; }
      var parent = V.get(ctx.fs, V.dirname(target));
      if (!parent || !V.can(parent, ctx.user, 'w')) { errs.push('cp: cannot create \'' + target + '\': Permission denied'); return; }
      var copy = JSON.parse(JSON.stringify(node));
      delete copy.fromPrevious;
      parent.kids[V.basename(target)] = copy;
      ctx.markWrite(target, copy.c || '');
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  };

  C.mv = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (p.a.length < 2) return bad('mv: missing destination file operand');
    var destArg = p.a[p.a.length - 1];
    var dest = abs(ctx, p.a.pop());
    var destNode = V.get(ctx.fs, dest);
    var errs = [];
    p.a.forEach(function (a) {
      var src = abs(ctx, a);
      var node = V.getRaw(ctx.fs, src);
      if (!node) { errs.push('mv: cannot stat \'' + a + '\': No such file or directory'); return; }
      if (node.lock) { errs.push('mv: cannot move \'' + a + '\' to \'' + dest + '\': Device or resource busy'); return; }
      var parent = V.get(ctx.fs, V.dirname(src));
      if (!V.can(parent, ctx.user, 'w')) { errs.push('mv: cannot move \'' + a + '\': Permission denied'); return; }
      if (!destNode && /\/$/.test(destArg)) {
        errs.push('mv: cannot move \'' + a + '\' to \'' + dest + '\': Not a directory'); return;
      }
      if (node.t === 'd' && destNode && destNode.t !== 'd') {
        errs.push('mv: cannot overwrite non-directory \'' + dest + '\' with directory \'' + a + '\''); return;
      }
      var target = destNode && destNode.t === 'd' ? V.normalize(dest + '/' + V.basename(src)) : dest;
      var tparent = V.get(ctx.fs, V.dirname(target));
      if (!tparent || !V.can(tparent, ctx.user, 'w')) { errs.push('mv: cannot move \'' + a + '\': Permission denied'); return; }
      delete parent.kids[V.basename(src)];
      delete node.fromPrevious;
      tparent.kids[V.basename(target)] = node;
      ctx.markWrite(target, node.c || '');
      if (ctx.cwd === src) ctx.cwd = target;
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  };

  C.ln = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (p.a.length < 2) return bad('ln: missing file operand');
    var src = abs(ctx, p.a[0]), dest = abs(ctx, p.a[1]);
    var parent = V.get(ctx.fs, V.dirname(dest));
    if (!parent || !V.can(parent, ctx.user, 'w')) return bad('ln: failed to create link: Permission denied');
    if (p.f.s) {
      parent.kids[V.basename(dest)] = V.link(p.a[0].charAt(0) === '/' ? p.a[0] : V.normalize(src), ctx.user.name + ':' + ctx.user.name);
    } else {
      var node = V.get(ctx.fs, src);
      if (!node) return bad('ln: failed to access \'' + p.a[0] + '\': No such file or directory');
      parent.kids[V.basename(dest)] = node;
    }
    return ok();
  };

  function parseMode(spec, cur) {
    if (/^[0-7]{3,4}$/.test(spec)) return parseInt(spec, 8);
    var m = cur, any = false;
    spec.split(',').forEach(function (part) {
      var re = /^([ugoa]*)([+\-=])([rwx]+)$/;
      var x = re.exec(part);
      if (!x) return;
      any = true;
      var who = x[1] || 'a';
      var op = x[2];
      var bits = 0;
      if (x[3].indexOf('r') >= 0) bits |= 4;
      if (x[3].indexOf('w') >= 0) bits |= 2;
      if (x[3].indexOf('x') >= 0) bits |= 1;
      var mask = 0, shift = 0;
      if (who.indexOf('u') >= 0) { mask |= 0700; }
      if (who.indexOf('g') >= 0) { mask |= 070; }
      if (who.indexOf('o') >= 0) { mask |= 07; }
      if (who.indexOf('a') >= 0) mask = 0777;
      var full = (bits << 6) | (bits << 3) | bits;
      if (op === '+') m = m | (full & mask);
      else if (op === '-') m = m & ~(full & mask);
      else m = (m & ~mask) | (full & mask);
    });
    return any ? m : null;
  }

  C.chmod = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (p.a.length < 2) return bad('chmod: missing operand');
    var spec = p.a.shift();
    var errs = [];
    function apply(path) {
      var node = V.getRaw(ctx.fs, path);
      if (!node) { errs.push('chmod: cannot access \'' + path + '\': No such file or directory'); return; }
      if (!V.can(node, ctx.user, 'w') && ctx.user.uid !== 0 && ctx.user.name !== V.ownerName(node)) {
        errs.push('chmod: changing permissions of \'' + path + '\': Operation not permitted'); return;
      }
      var m = parseMode(spec, node.mode);
      if (m === null) { errs.push('chmod: invalid mode: \'' + spec + '\''); return; }
      node.mode = m;
      ctx.flag('chmod', path, m);
    }
    p.a.forEach(function (a) {
      var path = abs(ctx, a);
      apply(path);
      if (p.f.R || p.f.r) {
        V.walk(ctx.fs, path).forEach(function (it) { if (it.path !== path) apply(it.path); });
      }
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  };

  function chownImpl(ctx, argv, kind) {
    var p = S.parseFlags(argv);
    if (p.a.length < 2) return bad(kind + ': missing operand');
    var spec = p.a.shift();
    var user = spec, group = null;
    if (spec.indexOf(':') >= 0) { user = spec.split(':')[0]; group = spec.split(':')[1]; }
    if (kind === 'chgrp') { group = spec; user = null; }
    var errs = [];
    function apply(path) {
      var node = V.getRaw(ctx.fs, path);
      if (!node) { errs.push(kind + ': cannot access \'' + path + '\': No such file or directory'); return; }
      if (ctx.user.uid !== 0) { errs.push(kind + ': changing ownership of \'' + path + '\': Operation not permitted'); return; }
      var cu = V.ownerName(node), cg = V.groupName(node);
      node.owner = (user || cu) + ':' + (group || cg);
      ctx.flag(kind, path, node.owner);
    }
    p.a.forEach(function (a) {
      var path = abs(ctx, a);
      apply(path);
      if (p.f.R) V.walk(ctx.fs, path).forEach(function (it) { if (it.path !== path) apply(it.path); });
    });
    return { out: [], err: errs, code: errs.length ? 1 : 0 };
  }
  C.chown = function (ctx, argv) { return chownImpl(ctx, argv, 'chown'); };
  C.chgrp = function (ctx, argv) { return chownImpl(ctx, argv, 'chgrp'); };

  /* ---------------- text filters ---------------- */
  C.wc = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    function count(text) {
      var ls = S.lines(text);
      var words = text.split(/\s+/).filter(Boolean).length;
      return { l: ls.length, w: words, c: text.length };
    }
    function render(c, label) {
      var parts = [];
      if (p.f.l) parts.push(c.l); else if (p.f.w) parts.push(c.w); else if (p.f.c) parts.push(c.c);
      else parts = [c.l, c.w, c.c];
      return parts.join(' ') + (label ? ' ' + label : '');
    }
    if (p.a.length) {
      var out = [], tot = { l: 0, w: 0, c: 0 };
      p.a.forEach(function (f) {
        var r = S.readFile(ctx, abs(ctx, f));
        if (r.err) { out.push(BAD('wc: ' + f + ': ' + r.err)); return; }
        var c = count(r.text || '');
        tot.l += c.l; tot.w += c.w; tot.c += c.c;
        out.push(render(c, f));
      });
      if (p.a.length > 1) out.push(render(tot, 'total'));
      return ok(out);
    }
    return ok([render(count(stdin || ''), '')]);
  };

  C.sort = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    var text = stdin || '';
    if (p.a.length) {
      var r = S.readFile(ctx, S.abs(ctx, p.a[0]));
      if (r.err) return bad('sort: ' + p.a[0] + ': ' + r.err);
      ctx.markRead(S.abs(ctx, p.a[0]), r.text);
      text = r.text || '';
    }
    var ls = S.lines(text);
    if (p.f.n) ls.sort(function (a, b) { return parseFloat(a) - parseFloat(b); });
    else ls.sort();
    if (p.f.r) ls.reverse();
    if (p.f.u) ls = ls.filter(function (l, i) { return i === 0 || l !== ls[i - 1]; });
    return ok(ls);
  };

  C.uniq = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    var ls = S.lines(stdin || '');
    var out = [], i = 0;
    while (i < ls.length) {
      var j = i;
      while (j + 1 < ls.length && ls[j + 1] === ls[i]) j++;
      var n = j - i + 1;
      out.push((p.f.c ? String(n).padStart(7) + ' ' : '') + ls[i]);
      i = j + 1;
    }
    return ok(out);
  };

  C.cut = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv, ['d', 'f']);
    var d = p.f.d === undefined ? '\t' : p.f.d;
    var fields = String(p.f.f || '1').split(',').map(function (n) { return parseInt(n, 10) - 1; });
    var text = stdin || '';
    if (p.a.length) {
      var r = S.readFile(ctx, S.abs(ctx, p.a[0]));
      if (r.err) return bad('cut: ' + p.a[0] + ': ' + r.err);
      ctx.markRead(S.abs(ctx, p.a[0]), r.text);
      text = r.text || '';
    }
    return ok(S.lines(text).map(function (l) {
      var parts = l.split(d);
      return fields.map(function (i) { return parts[i] === undefined ? '' : parts[i]; }).join(d);
    }));
  };

  C.tr = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    var from = p.a[0] || '', to = p.a[1] || '';
    var text = stdin || '';
    if (p.f.d) return ok([S.lines(text).map(function (l) {
      return l.split('').filter(function (ch) { return from.indexOf(ch) < 0; }).join('');
    }).join('\n')]);
    var out = text.split('').map(function (ch) {
      var i = from.indexOf(ch);
      return i >= 0 && to.charAt(i) ? to.charAt(i) : ch;
    }).join('');
    return ok(S.lines(out));
  };

  C.sed = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv, ['e']);
    var script = p.a.shift();
    if (!script) return bad('sed: no script specified');
    var del = /^\/(.*)\/d$/.exec(script);
    if (del) {
      var dre;
      try { dre = new RegExp(del[1]); } catch (e) { return bad('sed: bad regex'); }
      var keep = function (text) { return text.split('\n').filter(function (l) { return !dre.test(l); }).join('\n'); };
      if (p.f.i !== undefined) {
        p.a.forEach(function (f) {
          var n2 = V.get(ctx.fs, abs(ctx, f));
          if (!n2) return;
          if (!V.can(n2, ctx.user, 'w')) return;
          n2.c = keep(n2.c);
          ctx.markWrite(abs(ctx, f), n2.c);
        });
        return ok();
      }
      if (p.a.length) {
        var rr = S.readFile(ctx, abs(ctx, p.a[0]));
        if (rr.err) return bad('sed: can\'t read ' + p.a[0] + ': ' + rr.err);
        ctx.markRead(abs(ctx, p.a[0]), rr.text);
        return ok(S.lines(keep(rr.text || '')));
      }
      return ok(S.lines(keep(stdin || '')));
    }
    var m = /^s(.)(.*?)\1(.*?)\1([gi]*)$/.exec(script);
    if (!m) return bad('sed: unsupported expression: ' + script);
    var re;
    try { re = new RegExp(m[2], m[4].indexOf('g') >= 0 ? 'g' : ''); } catch (e) { return bad('sed: bad regex'); }
    var repl = m[3].replace(/\\(\d)/g, function (x, n) { return '$' + n; });
    function sub(text) { return text.split('\n').map(function (l) { return l.replace(re, repl); }).join('\n'); }
    if (p.f.i !== undefined) {
      var out = [];
      (p.a.length ? p.a : []).forEach(function (f) {
        var path = abs(ctx, f);
        var node = V.get(ctx.fs, path);
        if (!node) { out.push(BAD('sed: can\'t read ' + f + ': No such file or directory')); return; }
        if (!V.can(node, ctx.user, 'w')) { out.push(BAD('sed: couldn\'t open temporary file: Permission denied')); return; }
        node.c = sub(node.c);
        ctx.markWrite(path, node.c);
      });
      return { out: out, err: [], code: 0 };
    }
    if (p.a.length) {
      var r = S.readFile(ctx, abs(ctx, p.a[0]));
      if (r.err) return bad('sed: can\'t read ' + p.a[0] + ': ' + r.err);
      ctx.markRead(abs(ctx, p.a[0]), r.text);
      return ok(S.lines(sub(r.text || '')));
    }
    return ok(S.lines(sub(stdin || '')));
  };

  C.tee = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    p.a.forEach(function (f) {
      var path = abs(ctx, f);
      var node = V.get(ctx.fs, path);
      if (node && !V.can(node, ctx.user, 'w')) return;
      var clean = (stdin || '').replace(/[\x01-\x08]/g, '');
      V.write(ctx.fs, path, clean + '\n', p.f.a);
      ctx.markWrite(path, clean);
    });
    return ok(S.lines(stdin || ''));
  };
})();

(function () {
  var CE = window.CE, V = CE.VFS, S = CE.Shell, C = S.C;
  var ok = S.ok, bad = S.bad, abs = S.abs, DM = S.DM, BAD = S.BAD;

  function pad(s, n) { s = String(s); while (s.length < n) s = ' ' + s; return s; }

  /* ---------------- processes ---------------- */
  C.ps = function (ctx, argv) {
    var a = argv.join(' ');
    var all = a.indexOf('a') >= 0 || a.indexOf('e') >= 0 || a.indexOf('A') >= 0;
    var procs = ctx.procs.filter(function (p) { return all || p.user === ctx.user.name; });
    var out = [];
    if (a.indexOf('u') >= 0) {
      out.push(DM('USER       PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND'));
      procs.forEach(function (p) {
        out.push(p.user + ' '.repeat(Math.max(1, 9 - p.user.length)) + pad(p.pid, 6) +
          pad((p.cpu || 0).toFixed(1), 5) + pad((p.mem || 0.1).toFixed(1), 5) +
          pad(p.vsz || 12400, 7) + pad(p.rss || 3200, 6) + ' ?        Ss   09:12   0:0' + (p.pid % 9) + ' ' + p.cmd);
      });
    } else {
      out.push(DM('    PID TTY          TIME CMD'));
      procs.forEach(function (p) { out.push(pad(p.pid, 7) + ' ?        00:00:0' + (p.pid % 9) + ' ' + p.cmd); });
    }
    return ok(out);
  };

  C.kill = function (ctx, argv) {
    var p = S.parseFlags(argv);
    var force = !!p.f['9'];
    p.a = p.a.filter(function (x) {
      if (/^-\d+$/.test(x)) { if (parseInt(x.slice(1), 10) === 9) force = true; return false; }
      return true;
    });
    if (!p.a.length) return bad('kill: usage: kill [-9] pid');
    var out = [], errs = [];
    p.a.forEach(function (x) {
      var pid = parseInt(x, 10);
      var proc = ctx.procs.filter(function (q) { return q.pid === pid; })[0];
      if (!proc) { errs.push('bash: kill: (' + x + ') - No such process'); return; }
      if (ctx.user.uid !== 0 && proc.user !== ctx.user.name) { errs.push('bash: kill: (' + x + ') - Operation not permitted'); return; }
      if (!force && proc.stubborn) {
        out.push(DM('(' + pid + ') is still running: it ignores SIGTERM. The lock is still held. Try kill -9 ' + pid));
        return;
      }
      ctx.killProc(proc.pid);
    });
    return { out: out, err: errs, code: errs.length ? 1 : 0 };
  };

  C.pkill = function (ctx, argv) {
    var p = S.parseFlags(argv, ['f']);
    var pat = p.f.f || p.a[0];
    if (!pat) return bad('pkill: no pattern given');
    var re = S.regexFrom(pat, false);
    var hits = ctx.procs.filter(function (x) { return re.test(x.cmd) && (ctx.user.uid === 0 || x.user === ctx.user.name); });
    if (!hits.length) return { out: [], err: [], code: 1 };
    hits.forEach(function (h) { ctx.killProc(h.pid); });
    return ok();
  };

  /* ---------------- privilege ---------------- */
  C.sudo = function (ctx, argv, stdin) {
    if (!argv.length) return bad('usage: sudo command');
    if (argv[0] === '-i' || argv[0] === 'su' || argv[0] === '-s') {
      ctx.sessions = ctx.sessions || [];
      ctx.sessions.push({ kind: 'sudo', fs: ctx.fs, cwd: ctx.cwd, user: ctx.user, host: ctx.host, net: ctx.net });
      ctx.user = ctx.users.root;
      ctx.cwd = '/root';
      return ok([DM('root session opened (this relay does not ask for a sudo password). exit returns.')]);
    }
    var name = argv[0];
    var fn = C[name];
    if (!fn) return bad('sudo: ' + name + ': command not found');
    var old = ctx.user;
    ctx.user = ctx.users.root;
    try { return fn.call(C, ctx, argv.slice(1), stdin); } finally { ctx.user = old; }
  };

  C.su = function (ctx, argv) {
    var who = argv[0] || 'root';
    var user = ctx.users[who];
    if (!user) return bad('su: user ' + who + ' does not exist');
    if (ctx.user.uid !== 0 && (ctx.user.groups || []).indexOf('sudo') < 0) return bad('su: Permission denied');
    ctx.sessions = ctx.sessions || [];
    ctx.sessions.push({ kind: 'su', fs: ctx.fs, cwd: ctx.cwd, user: ctx.user, host: ctx.host, net: ctx.net });
    ctx.user = user;
    ctx.cwd = user.home || '/' + who;
    return ok([DM('Session switched to ' + who + ' (no password on this relay). exit returns.')]);
  };

  /* ---------------- network ---------------- */
  C.ssh = function (ctx, argv) {
    var p = S.parseFlags(argv, ['i', 'p']);
    var target = p.a[0];
    if (!target) return bad('usage: ssh [-i identity_file] user@host');
    var user = 'root', host = target;
    if (target.indexOf('@') > 0) { user = target.split('@')[0]; host = target.split('@')[1]; }
    var remote = ctx.net && ctx.net.hosts && ctx.net.hosts[host];
    if (!remote) return bad('ssh: Could not resolve hostname ' + host + ': Name or service not known');
    function connect() {
      ctx.sessions = ctx.sessions || [];
      ctx.sessions.push({ kind: 'ssh', fs: ctx.fs, cwd: ctx.cwd, user: ctx.user, host: ctx.host, net: ctx.net });
      if (!remote.fs) remote.fs = V.build(remote.spec || {});
      var ru = (ctx.users && ctx.users[user]) || { name: user, uid: 1000, gid: 1000, groups: [user], home: '/home/' + user };
      ctx.fs = remote.fs; ctx.cwd = remote.cwd || ('/home/' + user); ctx.user = ru;
      ctx.host = host; ctx.net = remote.net || ctx.net;
      ctx.flag('ssh', host, user);
      return ok([DM('Warning: Permanently added \'' + host + '\' (ED25519) to the list of known hosts.'),
        'Welcome to ' + host + ' - Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)', '']);
    }
    if (p.f.i) {
      var keyPath = abs(ctx, p.f.i);
      var key = V.get(ctx.fs, keyPath);
      if (!key) return bad('Warning: Identity file ' + p.f.i + ' not accessible: No such file or directory.');
      if (!V.can(key, ctx.user, 'r')) return bad('Warning: Identity file ' + p.f.i + ' not accessible: Permission denied.');
      if (key.mode & 63) return bad(['@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@',
        '@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @',
        '@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@',
        'Permissions 0' + key.mode.toString(8) + ' for \'' + p.f.i + '\' are too open.',
        'It is required that your private key files are NOT accessible by others.',
        'This private key will be ignored.',
        'Load key "' + p.f.i + '": bad permissions']);
      if (remote.key && key.c.indexOf(remote.key) < 0) return bad(user + '@' + host + ': Permission denied (publickey).');
      return connect();
    }
    if (remote.pass) {
      return { out: [], err: [], code: 0, ask: { kind: 'password', label: user + '@' + host + '\'s password: ', handler: function (c, v) {
        return v === remote.pass ? connect() : bad(user + '@' + host + ': Permission denied (publickey,password).');
      } } };
    }
    return connect();
  };

  C.curl = function (ctx, argv) {
    var p = S.parseFlags(argv, ['X', 'd', 'o', 'H', 'A']);
    var url = p.a[0];
    if (!url) return bad('curl: no URL specified');
    var net = ctx.net && ctx.net.endpoints;
    var ep = net && (net[url] || net[url.replace(/\/$/, '')]);
    if (!ep) return bad('curl: (6) Could not resolve host: ' + url.replace(/^https?:\/\//, '').split('/')[0]);
    var res = typeof ep === 'function' ? ep(ctx, p) : ep;
    if (p.f.o) {
      var path = abs(ctx, p.f.o);
      V.write(ctx.fs, path, res.body || '');
      ctx.markWrite(path, res.body || '');
      return ok([DM('  % Total    % Received  Time     Status'), DM('100 ' + (res.body || '').length + '    0:00:01  ' + (res.status || 200))]);
    }
    if ((res.status || 200) >= 400) return { out: [], err: ['curl: (22) The requested URL returned error: ' + res.status], code: 22 };
    return ok(S.lines(res.body || ''));
  };

  C.wget = function (ctx, argv) {
    var p = S.parseFlags(argv, ['O']);
    var url = p.a[0];
    if (!url) return bad('wget: missing URL');
    var net = ctx.net && ctx.net.endpoints;
    var ep = net && net[url];
    if (!ep) return bad('wget: unable to resolve host address \'' + url.replace(/^https?:\/\//, '').split('/')[0] + '\'');
    var res = typeof ep === 'function' ? ep(ctx, p) : ep;
    var name = p.f.O || V.basename(url.split('?')[0]) || 'index.html';
    var path = abs(ctx, name);
    V.write(ctx.fs, path, res.body || '');
    ctx.markWrite(path, res.body || '');
    return ok([DM('--  ' + url), DM('Saving to: \'' + name + '\''),
      DM('100%[' + '='.repeat(20) + '] ' + (res.body || '').length + '  --.-KB/s    in 0s'), '\'' + name + '\' saved']);
  };

  C.nc = function (ctx, argv) {
    var host = argv[0], port = argv[1];
    var banner = ctx.net && ctx.net.banners && ctx.net.banners[host + ':' + port];
    if (!banner) return bad('nc: connect to ' + host + ' port ' + port + ' (tcp) failed: Connection refused');
    return ok(S.lines(banner));
  };
})();

(function () {
  var CE = window.CE, V = CE.VFS, S = CE.Shell, C = S.C;
  var ok = S.ok, bad = S.bad, abs = S.abs, DM = S.DM, AC = S.AC, BAD = S.BAD;

  /* ---------------- archives and encoding ---------------- */
  C.tar = function (ctx, argv) {
    var p = S.parseFlags(argv, ['f', 'C']);
    var f = p.f;
    if (!f.f) return bad('tar: option requires an argument -- \'f\'');
    var path = abs(ctx, f.f);
    if (f.c) {
      var entries = [];
      p.a.forEach(function (a) {
        var start = abs(ctx, a);
        var node = V.get(ctx.fs, start);
        if (!node) { return; }
        if (!V.can(node, ctx.user, 'r')) return;
        V.walk(ctx.fs, start).forEach(function (it) {
          var rel = it.path === start ? V.basename(start) : V.basename(start) + it.path.slice(start.length);
          entries.push({ p: rel, t: it.node.t, m: it.node.mode, o: it.node.owner, c: it.node.c || '' });
        });
      });
      V.write(ctx.fs, path, '\x00TAR\n' + JSON.stringify(entries));
      var t = V.get(ctx.fs, path);
      if (t) t.isTar = true;
      ctx.markWrite(path, 'tar');
      ctx.flag('tar', path, entries.length);
      return ok();
    }
    var node = V.get(ctx.fs, path);
    if (!node) return bad('tar: ' + f.f + ': Cannot open: No such file or directory');
    if (!V.can(node, ctx.user, 'r')) return bad('tar: ' + f.f + ': Cannot open: Permission denied');
    if ((node.c || '').indexOf('\x00TAR') !== 0) return bad('tar: This does not look like a tar archive');
    var list = JSON.parse(node.c.slice(5));
    ctx.markRead(path, node.c);
    if (f.t) return ok(list.map(function (e) { return e.p; }));
    var base = f.C ? abs(ctx, f.C) : ctx.cwd;
    list.forEach(function (e) {
      var target = V.normalize(base + '/' + e.p);
      if (e.t === 'd') { if (!V.get(ctx.fs, target)) V.mkdir(ctx.fs, target, e.m, ctx.user.name + ':' + ctx.user.name); }
      else {
        var parent = V.get(ctx.fs, V.dirname(target));
        if (!parent || !V.can(parent, ctx.user, 'w')) return;
        parent.kids[V.basename(target)] = V.file(e.c, e.m, e.o);
      }
    });
    ctx.flag('untar', path, list.length);
    return ok();
  };

  function b64enc(str) {
    try { return btoa(unescape(encodeURIComponent(str))); } catch (e) { return btoa(str); }
  }
  function b64dec(str) {
    var clean = String(str).replace(/\s+/g, '');
    try { return decodeURIComponent(escape(atob(clean))); } catch (e) { try { return atob(clean); } catch (e2) { return null; } }
  }
  C.b64enc = b64enc; C.b64dec = b64dec;

  C.base64 = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    var text;
    if (p.a.length) {
      var r = S.readFile(ctx, abs(ctx, p.a[0]));
      if (r.err) return bad('base64: ' + p.a[0] + ': ' + r.err);
      ctx.markRead(abs(ctx, p.a[0]), r.text);
      text = r.text;
    } else text = stdin || '';
    if (p.f.d) {
      var dec = b64dec(text);
      if (dec === null) return bad('base64: invalid input');
      return ok(S.lines(dec));
    }
    return ok((b64enc(text).match(/.{1,76}/g) || []));
  };

  C.gzip = function (ctx, argv) {
    var p = S.parseFlags(argv);
    if (!p.a.length) return bad('gzip: no input files');
    p.a.forEach(function (a) {
      var path = abs(ctx, a);
      var node = V.get(ctx.fs, path);
      if (!node) return;
      if (!V.can(node, ctx.user, 'r')) return;
      var parent = V.get(ctx.fs, V.dirname(path));
      if (!V.can(parent, ctx.user, 'w')) return;
      parent.kids[V.basename(path) + '.gz'] = V.file('\x00GZ\n' + b64enc(node.c || ''), node.mode, node.owner);
      delete parent.kids[V.basename(path)];
    });
    return ok();
  };

  C.gunzip = function (ctx, argv) {
    var p = S.parseFlags(argv);
    var out = [];
    p.a.forEach(function (a) {
      var path = abs(ctx, a);
      var node = V.get(ctx.fs, path);
      if (!node) { out.push(BAD('gunzip: ' + a + ': No such file or directory')); return; }
      var c = node.c || '';
      if (c.indexOf('\x00GZ') !== 0) { out.push(BAD('gunzip: ' + a + ': not in gzip format')); return; }
      var plain = b64dec(c.slice(4)) || '';
      var target = path.replace(/\.gz$/, '');
      var parent = V.get(ctx.fs, V.dirname(target));
      if (!parent || !V.can(parent, ctx.user, 'w')) { out.push(BAD('gunzip: ' + a + ': Permission denied')); return; }
      parent.kids[V.basename(target)] = V.file(plain, node.mode, node.owner);
      delete parent.kids[V.basename(path)];
      ctx.markWrite(target, plain);
    });
    return { out: out, err: [], code: 0 };
  };

  C.zcat = function (ctx, argv) {
    var node = V.get(ctx.fs, abs(ctx, argv[0] || ''));
    if (!node) return bad('zcat: ' + argv[0] + ': No such file or directory');
    var c = node.c || '';
    if (c.indexOf('\x00GZ') !== 0) return bad('zcat: ' + argv[0] + ': not in gzip format');
    var plain = b64dec(c.slice(4)) || '';
    ctx.markRead(abs(ctx, argv[0]), plain);
    return ok(S.lines(plain));
  };

  C.strings = function (ctx, argv) {
    if (!argv.length) return bad('strings: missing file');
    var r = S.readFile(ctx, abs(ctx, argv[0]));
    if (r.err) return bad('strings: ' + argv[0] + ': ' + r.err);
    ctx.markRead(abs(ctx, argv[0]), r.text);
    return ok((r.text || '').match(/[\x20-\x7e]{4,}/g) || []);
  };
})();

(function () {
  var CE = window.CE, V = CE.VFS, S = CE.Shell, C = S.C;
  var ok = S.ok, bad = S.bad, DM = S.DM, AC = S.AC, BAD = S.BAD;

  /* ---------------- real SHA-256 ---------------- */
  function sha256(ascii) {
    var maxWord = Math.pow(2, 32), result = '', words = [], asciiBitLength = ascii.length * 8;
    var hash = sha256.h = sha256.h || [], k = sha256.k = sha256.k || [], primeCounter = k.length;
    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (Math.pow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) {
      var j = ascii.charCodeAt(i);
      if (j >> 8) return '';
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((asciiBitLength / maxWord) | 0);
    words[words.length] = (asciiBitLength);
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), oldHash = hash.slice(0);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
        var temp1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] +
            (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? 0 : '') + b.toString(16);
      }
    }
    return result;
  }
  function rr(v, n) { return (v >>> n) | (v << (32 - n)); }
  C.sha256 = sha256;

  C.sha256sum = function (ctx, argv, stdin) {
    var p = S.parseFlags(argv);
    if (p.f.c) {
      var manifest = p.a[0];
      if (!manifest) return bad('sha256sum: missing operand');
      var r = S.readFile(ctx, S.abs(ctx, manifest), 'sha256sum');
      if (r.err) return bad('sha256sum: ' + manifest + ': ' + r.err);
      ctx.markRead(S.abs(ctx, manifest), r.text);
      var out = [], bads = 0;
      S.lines(r.text || '').forEach(function (line) {
        var m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line.trim());
        if (!m) return;
        var name = m[2].trim();
        var node = V.get(ctx.fs, S.abs(ctx, name));
        if (!node) { out.push(BAD(name + ': FAILED open or read')); bads++; return; }
        var got = sha256(node.c || '');
        if (got === m[1]) out.push(name + ': ' + AC('OK'));
        else { out.push(name + ': ' + BAD('FAILED')); bads++; }
      });
      var summary = bads
        ? ['sha256sum: WARNING: ' + bads + ' computed checksum' + (bads > 1 ? 's' : '') + ' did NOT match']
        : [];
      return { out: out, err: summary, code: bads ? 1 : 0 };
    }
    if (!argv.length) {
      if (stdin === undefined) return bad('sha256sum: missing operand');
      return ok([sha256(stdin) + '  -']);
    }
    var out = [];
    argv.forEach(function (a) {
      var r = S.readFile(ctx, S.abs(ctx, a));
      if (r.err) { out.push(BAD('sha256sum: ' + a + ': ' + r.err)); return; }
      ctx.markRead(S.abs(ctx, a), r.text);
      out.push(sha256(r.text || '') + '  ' + a);
    });
    return { out: out, err: [], code: 0 };
  };

  /* ---------------- builtins ---------------- */
  var MAN = {
    ls: 'list a directory. -l long, -a hidden files, -R recurse',
    cd: 'change directory. cd on its own goes home, cd .. goes up',
    cat: 'print a file to the screen',
    grep: 'search text for a pattern. -r walks a directory, -i ignores case, -n shows line numbers',
    find: 'walk a tree. find / -name "*.conf" -type f',
    chmod: 'change permissions. chmod 640 file, or chmod u+x file',
    chown: 'change owner. root only',
    ps: 'list processes. ps aux shows every process with its PID',
    kill: 'stop a process by PID. -9 forces it',
    pkill: 'stop processes by name pattern',
    sudo: 'run one command as root. No password on this relay. sudo -i opens a root session',
    su: 'switch user for the session. No password on this relay. exit returns',
    ssh: 'open a session on another host. -i keyfile uses a key instead of a password',
    tar: 'archives. -czf pack, -xzf unpack, -tzf list',
    base64: 'encode text, -d to decode',
    sed: 'find and replace inside text. sed -i "s/old/new/g" file',
    curl: 'fetch a URL. -o file saves it',
    wc: 'count lines, words, bytes',
    strings: 'pull readable text out of a binary',
    sha256sum: 'hash a file. sha256sum -c manifest.txt checks files against a list of hashes',
    history: 'commands you typed. history -c clears it',
    export: 'set a variable for this session'
  };

  var INTERNAL = { b64enc: 1, b64dec: 1, sha256: 1, help: 1, man: 1 };
  C.help = function () {
    var names = Object.keys(C).filter(function (n) { return !INTERNAL[n]; }).sort();
    var out = [DM(names.length + ' COMMANDS ON THIS RELAY')];
    var line = '';
    names.forEach(function (n) {
      if (line.length + n.length + 2 > 60) { out.push('  ' + line); line = ''; }
      line += (line ? '  ' : '') + AC(n);
    });
    if (line) out.push('  ' + line);
    out.push('');
    out.push(DM('man <command> explains one.'));
    out.push(DM('Pipes work: cat log | grep error | sort. So do ; && || > >> < 2> and globs.'));
    out.push(DM('sudo and su do not ask for a password on this relay: zero is in the sudo group.'));
    return ok(out);
  };

  C.man = function (ctx, argv) {
    var n = argv[0];
    if (!n) return bad('What manual page do you want?');
    if (!C[n]) return bad('No manual entry for ' + n);
    return ok([AC(n.toUpperCase()), '  ' + (MAN[n] || 'no notes on this one')]);
  };

  C.history = function (ctx, argv) {
    if (argv[0] === '-c') { ctx.history.length = 0; ctx.flag('history', 'cleared'); return ok(); }
    return ok(ctx.history.map(function (h, i) { return String(i + 1).padStart(4) + '  ' + h; }));
  };

  C.clear = function () { return { out: [], err: [], code: 0, clear: true }; };
  C.reset = function () { return { out: [], err: [], code: 0, reset: true }; };
  C.exit = function (ctx) {
    if (ctx.sessions && ctx.sessions.length) {
      var left = ctx.host || 'host';
      var s = ctx.sessions.pop();
      ctx.fs = s.fs; ctx.cwd = s.cwd; ctx.user = s.user; ctx.host = s.host; ctx.net = s.net;
      if (s.kind === 'ssh') return ok([DM('Connection to ' + left + ' closed.')]);
      return ok([DM('logout'), DM('Back to ' + ctx.user.name + '@' + ctx.host + '.')]);
    }
    ctx.flag('quit', 'exit');
    return { out: [DM('logout'), DM('Nothing behind this session. Use the menu button to leave the relay.')], err: [], code: 0, quit: true };
  };

  /* ---------------- word expansion ---------------- */
  function expandGlob(ctx, tok) {
    if (tok.indexOf('*') < 0 && tok.indexOf('?') < 0) return [tok];
    var slash = tok.lastIndexOf('/');
    var dir = slash >= 0 ? tok.slice(0, slash + 1) : '';
    var pat = tok.slice(dir.length);
    var node = V.get(ctx.fs, S.abs(ctx, dir || '.'));
    if (!node || node.t !== 'd') return [tok];
    var re;
    try {
      re = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
    } catch (e) { return [tok]; }
    var hits = Object.keys(node.kids).filter(function (n) { return n.charAt(0) !== '.' && re.test(n); }).sort()
      .map(function (n) { return dir + n; });
    return hits.length ? hits : [tok];
  }

  /* Split a line on ; && || at the top level, remembering which operator
     came before each piece. */
  function splitOps(line) {
    var parts = [], cur = '', q = null, op = null;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (q) { cur += ch; if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === ';') { parts.push({ t: cur, op: op }); cur = ''; op = ';'; continue; }
      if (ch === '&' && line.charAt(i + 1) === '&') { parts.push({ t: cur, op: op }); cur = ''; op = '&&'; i++; continue; }
      if (ch === '|' && line.charAt(i + 1) === '|') { parts.push({ t: cur, op: op }); cur = ''; op = '||'; i++; continue; }
      cur += ch;
    }
    parts.push({ t: cur, op: op });
    return parts;
  }

  function syntaxErr(msg) { return { out: [], err: ['bash: syntax error ' + (msg || 'unexpected end of file')], code: 2 }; }

  /* One pipeline: cmd | cmd | cmd, with redirection on any stage. */
  function runPipeline(ctx, line) {
    var segs = S.splitPipeline(line);
    if (segs.length > 1 && !segs[segs.length - 1].trim()) return syntaxErr("near unexpected token `|'");
    var stdin, out = [], err = [], code = 0, flags = {};
    for (var i = 0; i < segs.length; i++) {
      var tokens = S.tokenize(segs[i]);
      var redir = null, append = false, errRedir = null, errAppend = false, mergeErr = false, inFile = null;
      var toks = [];
      for (var j = 0; j < tokens.length; j++) {
        var tk = tokens[j];
        var t = tk.v;
        if (!tk.q) {
          if (t === '2>&1') { mergeErr = true; continue; }
          if (t.indexOf('2>>') === 0) { errRedir = t.slice(3) || (tokens[++j] || {}).v; errAppend = true; continue; }
          if (t.indexOf('2>') === 0) { errRedir = t.slice(2) || (tokens[++j] || {}).v; continue; }
          if (t === '>' || t === '>>') { redir = (tokens[++j] || {}).v; append = t === '>>'; continue; }
          if (t.charAt(0) === '>' && t.length > 1) { redir = t.slice(1); continue; }
          if (t === '<') { inFile = (tokens[++j] || {}).v; continue; }
          if (t.charAt(0) === '<' && t.length > 1) { inFile = t.slice(1); continue; }
        }
        toks.push(tk);
      }
      if (!toks.length) continue;
      var name = toks.shift().v;
      var fn = C[name];
      if (!fn) { err.push('bash: ' + name + ': command not found'); return { out: [], err: err, code: 127 }; }
      var argv = [];
      toks.forEach(function (a) { argv = argv.concat(a.q ? [a.v] : expandGlob(ctx, a.v)); });
      if (inFile) {
        var r = S.readFile(ctx, S.abs(ctx, inFile), name);
        if (r.err) { err.push('bash: ' + inFile + ': No such file or directory'); return { out: [], err: err, code: 1 }; }
        if (r.denied) { err.push('bash: ' + inFile + ': Permission denied'); return { out: [], err: err, code: 1 }; }
        stdin = r.text || '';
      }
      var res = fn.call(C, ctx, argv, stdin) || { out: [], err: [], code: 0 };
      out = res.out || [];
      // anything a command marked as bad is really stderr, and a failure code
      var moved = [];
      out = out.filter(function (l) {
        if (typeof l === 'string' && l.indexOf('\x07') === 0) { moved.push(l.replace(/^\x07/, '').replace(/\x08$/, '')); return false; }
        return true;
      });
      err = err.concat(moved);
      err = err.concat(res.err || []);
      code = res.code || 0;
      if (moved.length && !code) code = 1;
      if (res.clear) flags.clear = true;
      if (res.reset) flags.reset = true;
      if (res.quit) flags.quit = true;
      if (res.ask) return { out: out, err: err, code: 0, ask: res.ask };
      if (redir) {
        var path = S.abs(ctx, redir);
        var parent = V.get(ctx.fs, V.dirname(path));
        var existing = V.get(ctx.fs, path);
        if (redir === '/dev/null') { out = []; }
        else if (!parent) { err.push('bash: ' + redir + ': No such file or directory'); code = 1; }
        else if (!V.can(parent, ctx.user, 'w')) { err.push('bash: ' + redir + ': Permission denied'); code = 1; }
        else if (existing && existing.t === 'f' && !V.can(existing, ctx.user, 'w')) { err.push('bash: ' + redir + ': Permission denied'); code = 1; }
        else {
          var payload = out.join('\n').replace(/[\x01-\x08]/g, '');
          V.write(ctx.fs, path, payload + '\n', append);
          ctx.markWrite(path, payload);
          ctx.flag('write', path, payload);
        }
        out = [];
      }
      if (errRedir) {
        if (errRedir === '/dev/null') err = [];
        else {
          var ep = S.abs(ctx, errRedir);
          V.write(ctx.fs, ep, err.join('\n') + '\n', errAppend);
          ctx.markWrite(ep, '');
          err = [];
        }
      }
      if (mergeErr) { out = out.concat(err.map(function (e) { return '\x07' + e + '\x08'; })); err = []; }
      stdin = out.join('\n');
    }
    return { out: out, err: err, code: code, clear: flags.clear, reset: flags.reset, quit: flags.quit };
  }

  /* ---------------- the runner ---------------- */
  S.run = function (ctx, line) {
    var ops = splitOps(line);
    var last = { out: [], err: [], code: 0 };
    for (var i = 0; i < ops.length; i++) {
      var seg = ops[i];
      if (i > 0) {
        if (seg.op === '&&' && last.code !== 0) continue;
        if (seg.op === '||' && last.code === 0) continue;
      }
      if (!seg.t.trim()) continue;
      last = runPipeline(ctx, seg.t);
      ctx.lastCode = last.code;
      if (last.ask || last.clear || last.reset || last.quit) return last;
    }
    return last;
  };
  S.splitOps = splitOps;
})();
