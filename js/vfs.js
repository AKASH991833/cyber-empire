/* Cyber Empire - virtual filesystem.
   A real model: nodes with type, mode, owner, group, content, symlinks.
   Every shell command goes through it, and levels are judged on its state. */
(function () {
  var CE = (window.CE = window.CE || {});
  var V = (CE.VFS = {});

  /* ---------- node constructors ---------- */
  V.dir = function (mode, owner) {
    return { t: 'd', mode: mode === undefined ? 493 : mode, owner: owner || 'root:root', kids: {}, mtime: Date.now() };
  };
  V.file = function (text, mode, owner) {
    return { t: 'f', c: text || '', mode: mode === undefined ? 420 : mode, owner: owner || 'root:root', mtime: Date.now(), lock: null };
  };
  V.link = function (to, owner) {
    return { t: 'l', to: to, mode: 511, owner: owner || 'root:root', mtime: Date.now() };
  };

  /* ---------- paths ---------- */
  V.normalize = function (p) {
    var abs = p.charAt(0) === '/';
    var out = [];
    p.split('/').forEach(function (seg) {
      if (!seg || seg === '.') return;
      if (seg === '..') { if (out.length) out.pop(); return; }
      out.push(seg);
    });
    return (abs ? '/' : '') + out.join('/') || (abs ? '/' : '.');
  };
  V.join = function (cwd, p) {
    if (!p) return cwd;
    if (p.charAt(0) === '/') return V.normalize(p);
    return V.normalize(cwd === '/' ? '/' + p : cwd + '/' + p);
  };
  V.dirname = function (p) {
    if (p === '/') return '/';
    var i = p.lastIndexOf('/');
    return i <= 0 ? '/' : p.slice(0, i);
  };
  V.basename = function (p) {
    if (p === '/') return '/';
    return p.slice(p.lastIndexOf('/') + 1);
  };

  /* ---------- lookup ---------- */
  /* Returns the node at path, following symlinks unless follow === false.
     A dangling link resolves to null. */
  V.get = function (root, path, follow) {
    if (follow === undefined) follow = true;
    var cur = root;
    var parts = V.normalize(path).split('/').filter(Boolean);
    var seen = 0;
    for (var i = 0; i < parts.length; i++) {
      if (!cur || cur.t !== 'd') return null;
      var next = cur.kids[parts[i]];
      if (!next) return null;
      if (next.t === 'l' && (follow || i < parts.length - 1)) {
        if (++seen > 12) return null;
        var base = V.normalize(V.dirname('/' + parts.slice(0, i + 1).join('/')));
        var target = next.to.charAt(0) === '/' ? next.to : base + '/' + next.to;
        var rest = parts.slice(i + 1).join('/');
        return V.get(root, V.normalize(target + (rest ? '/' + rest : '')), follow);
      }
      cur = next;
    }
    return cur;
  };
  V.getRaw = function (root, path) { return V.get(root, path, false); };

  /* ---------- permissions ---------- */
  V.ownerName = function (node) { return String(node.owner || 'root:root').split(':')[0]; };
  V.groupName = function (node) { var p = String(node.owner || 'root:root').split(':'); return p[1] || p[0]; };

  V.bits = function (node, who) {
    var m = node.mode;
    if (who === 'u') return (m >> 6) & 7;
    if (who === 'g') return (m >> 3) & 7;
    return m & 7;
  };

  /* user: {name, uid, gid, groups:[names]} */
  V.who = function (node, user) {
    if (user.uid === 0) return 'u';
    if (user.name === V.ownerName(node)) return 'u';
    var g = V.groupName(node);
    if (user.name === g || (user.groups && user.groups.indexOf(g) >= 0)) return 'g';
    return 'o';
  };
  V.can = function (node, user, what) {
    if (!node) return false;
    if (user.uid === 0) return true; // root
    var bit = what === 'r' ? 4 : what === 'w' ? 2 : 1;
    return (V.bits(node, V.who(node, user)) & bit) === bit;
  };

  V.modeString = function (node) {
    var s = node.t === 'd' ? 'd' : node.t === 'l' ? 'l' : '-';
    var m = node.mode;
    var tri = function (v) {
      return (v & 4 ? 'r' : '-') + (v & 2 ? 'w' : '-') + (v & 1 ? 'x' : '-');
    };
    return s + tri((m >> 6) & 7) + tri((m >> 3) & 7) + tri(m & 7);
  };
  V.size = function (node) {
    if (node.t === 'd') return 4096;
    if (node.t === 'l') return String(node.to).length;
    return (node.c || '').length;
  };

  /* ---------- tree building from a level spec ---------- */
  /* spec: { '/abs/path': node }  - missing parents are created 755 root. */
  V.build = function (spec) {
    var root = V.dir(493, 'root:root');
    Object.keys(spec || {}).forEach(function (p) {
      // deep clone: a level's spec must never be mutated by play
      var node = JSON.parse(JSON.stringify(spec[p]));
      var parts = V.normalize(p).split('/').filter(Boolean);
      if (!parts.length) return;
      var cur = root;
      for (var i = 0; i < parts.length; i++) {
        var last = i === parts.length - 1;
        if (last) {
          var existing = cur.kids[parts[i]];
          if (node.t === 'd' && existing && existing.t === 'd') {
            // keep children, take the new mode/owner
            node.kids = Object.assign({}, existing.kids, node.kids);
          }
          cur.kids[parts[i]] = node;
        } else {
          if (!cur.kids[parts[i]]) cur.kids[parts[i]] = V.dir(493, 'root:root');
          else if (cur.kids[parts[i]].t !== 'd') {
            // path goes through a file: replace with a dir so the level still builds
            cur.kids[parts[i]] = V.dir(493, 'root:root');
          }
          cur = cur.kids[parts[i]];
        }
      }
    });
    return root;
  };

  /* ---------- mutation helpers ---------- */
  V.mkdir = function (root, path, mode, owner) {
    var parent = V.get(root, V.dirname(path));
    if (!parent || parent.t !== 'd') return false;
    if (parent.kids[V.basename(path)]) return false;
    parent.kids[V.basename(path)] = V.dir(mode, owner);
    return true;
  };
  V.write = function (root, path, text, append) {
    var node = V.get(root, path);
    if (node && node.t === 'f') {
      node.c = append ? node.c + text : text;
      node.mtime = Date.now();
      return true;
    }
    var parent = V.get(root, V.dirname(path));
    if (!parent || parent.t !== 'd') return false;
    parent.kids[V.basename(path)] = V.file(text, 420, parent.owner);
    return true;
  };
  V.remove = function (root, path, recursive) {
    var parent = V.get(root, V.dirname(path));
    if (!parent || parent.t !== 'd') return false;
    var name = V.basename(path);
    var node = parent.kids[name];
    if (!node) return false;
    if (node.t === 'd' && Object.keys(node.kids).length && !recursive) return false;
    delete parent.kids[name];
    return true;
  };

  /* ---------- flat listing for `find` / `ls -R` ---------- */
  V.walk = function (root, start, out, depth) {
    out = out || [];
    depth = depth === undefined ? 0 : depth;
    var node = V.get(root, start, false);
    if (!node) return out;
    out.push({ path: V.normalize(start), node: node, depth: depth });
    if (node.t === 'd' && depth < 12) {
      Object.keys(node.kids).forEach(function (k) {
        var child = start === '/' ? '/' + k : start + '/' + k;
        V.walk(root, child, out, depth + 1);
      });
    }
    return out;
  };

  V.clone = function (node) { return JSON.parse(JSON.stringify(node)); };
})();
