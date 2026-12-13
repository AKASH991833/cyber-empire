/* Cyber Empire - level runtime: users, session context, level loading, judging. */
(function () {
  var CE = (window.CE = window.CE || {});
  var V = CE.VFS, S = CE.Shell;
  var E = (CE.Engine = {});

  var BASE_USERS = {
    root: { name: 'root', uid: 0, gid: 0, groups: ['root'], home: '/root' },
    zero: { name: 'zero', uid: 1000, gid: 1000, groups: ['zero', 'sudo'], home: '/home/zero' },
    'www-data': { name: 'www-data', uid: 33, gid: 33, groups: ['www-data'], home: '/var/www' },
    deploy: { name: 'deploy', uid: 1001, gid: 1001, groups: ['deploy'], home: '/home/deploy' },
    admin: { name: 'admin', uid: 1002, gid: 1002, groups: ['admin'], home: '/home/admin' }
  };

  E.users = function (extra) {
    var out = {};
    Object.keys(BASE_USERS).forEach(function (k) { out[k] = Object.assign({}, BASE_USERS[k]); });
    Object.keys(extra || {}).forEach(function (k) { out[k] = Object.assign({}, BASE_USERS[k] || { name: k, uid: 1500, gid: 1500, groups: [k], home: '/' + k }, extra[k]); });
    return out;
  };

  E.makeCtx = function (level) {
    var users = E.users(level.users);
    var ctx = {
      level: level,
      fs: V.build(level.spec || {}),
      cwd: level.cwd || '/home/zero',
      host: level.host || 'relay',
      user: users[level.user || 'zero'],
      users: users,
      procs: JSON.parse(JSON.stringify(level.procs || [])),
      net: level.net || null,
      env: Object.assign({ USER: (level.user || 'zero'), HOME: '/home/' + (level.user || 'zero'), SHELL: '/bin/bash', TERM: 'xterm-256color', PATH: '/usr/local/sbin:/usr/bin:/bin:/usr/sbin:/sbin' }, level.env),
      flags: {},
      reads: {},
      writes: {},
      history: [],
      sessions: [],
      rootPass: level.rootPass || 'mumbai2031',
      lastCode: 0,
      oldpwd: null,
      pending: null,
      started: Date.now()
    };
    ctx.flag = function (kind, a, b) {
      if (!ctx.flags[kind]) ctx.flags[kind] = [];
      ctx.flags[kind].push({ a: a, b: b, at: Date.now() });
    };
    ctx.markRead = function (path, text) {
      ctx.reads[V.normalize(path)] = true;
      if (level.onRead) level.onRead(ctx, V.normalize(path), text);
    };
    ctx.markWrite = function (path, text) {
      ctx.writes[V.normalize(path)] = true;
      var node = V.get(ctx.fs, V.normalize(path));
      if (node) node.fromPrevious = false;
      if (level.onWrite) level.onWrite(ctx, V.normalize(path), text);
    };
    ctx.seen = function (path) { return !!ctx.reads[V.normalize(path)]; };
    ctx.killProc = function (pid) {
      ctx.procs = ctx.procs.filter(function (p) { return p.pid !== pid; });
      (function release(node) {
        if (!node) return;
        if (node.lock === pid) node.lock = null;
        if (node.kids) Object.keys(node.kids).forEach(function (k) { release(node.kids[k]); });
      })(ctx.fs);
      ctx.flag('kill', pid);
    };
    return ctx;
  };

  /* Feed a line: password prompts are handled here, so the UI and the tests
     share exactly one code path. */
  E.feed = function (ctx, line) {
    if (ctx.pending) {
      var ask = ctx.pending;
      ctx.pending = null;
      var res = ask.handler(ctx, line) || { out: [], err: [], code: 0 };
      if (res.ask) ctx.pending = res.ask;
      return res;
    }
    ctx.history.push(line);
    var out = S.run(ctx, line);
    if (out.ask) ctx.pending = out.ask;
    return out;
  };

  /* Level judging runs after every command. */
  E.judge = function (ctx) {
    try { return !!ctx.level.check(ctx); } catch (e) { return false; }
  };

  E.prompt = function (ctx) {
    var who = ctx.user.name;
    var host = ctx.host || 'relay';
    var home = ctx.user.home || '';
    var cwd = ctx.cwd;
    if (home && cwd.indexOf(home) === 0) cwd = '~' + cwd.slice(home.length);
    return who + '@' + host + ':' + (cwd || '/') + (who === 'root' ? '#' : '$');
  };

  /* The operator's home directory survives between jobs: files you make or
     copy in one job are still there in the next. Level files always win. */
  E.snapshotHome = function (ctx, user) {
    var homePath = '/' + 'home/' + ((user || 'zero'));
    var node = V.get(ctx.fs, homePath, false);
    return node && node.t === 'd' ? JSON.parse(JSON.stringify(node)) : null;
  };

  E.restoreHome = function (ctx, saved) {
    if (!saved) return;
    var target = V.get(ctx.fs, '/home/zero', false);
    if (!target || target.t !== 'd') return;
    (function mark(n) {
      n.fromPrevious = true;
      Object.keys(n.kids || {}).forEach(function (k) { mark(n.kids[k]); });
    })(saved);
    (function merge(dest, src) {
      Object.keys(src.kids || {}).forEach(function (name) {
        var from = src.kids[name];
        if (!dest.kids[name]) { dest.kids[name] = from; return; }
        if (from.t === 'd' && dest.kids[name].t === 'd') merge(dest.kids[name], from);
      });
    })(target, saved);
  };

  /* A file that exists this run, not one carried over from an earlier job. */
  E.fresh = function (ctx, path) {
    var n = V.get(ctx.fs, path);
    return !!(n && !n.fromPrevious);
  };
  E.freshText = function (ctx, path) {
    var n = V.get(ctx.fs, path);
    return n && !n.fromPrevious && n.t === 'f' ? n.c : null;
  };

  /* Helper used by level checks. */
  E.node = function (ctx, path) { return V.get(ctx.fs, path); };
  E.text = function (ctx, path) {
    var n = V.get(ctx.fs, path);
    return n && n.t === 'f' ? n.c : null;
  };
  E.mode = function (ctx, path) {
    var n = V.get(ctx.fs, path);
    return n ? n.mode : null;
  };
  E.owner = function (ctx, path) {
    var n = V.get(ctx.fs, path);
    return n ? n.owner : null;
  };
  E.hasProc = function (ctx, re) {
    return ctx.procs.some(function (p) { return re.test(p.cmd); });
  };
})();
