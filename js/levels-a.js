/* Cyber Empire - jobs 1-15. Each job is a filesystem, a goal, and a check
   that reads the real state, never a scripted answer. */
(function () {
  var CE = window.CE, V = CE.VFS, E = CE.Engine;
  var D = V.dir, F = V.file, LNK = V.link;
  var LIST = (CE.Levels = CE.Levels || { list: [] });
  function level(o) { LIST.list.push(o); return o; }
  var HOME = function () { return D(493, 'zero:zero'); };
  var BASE_PROCS = [
    { pid: 1, user: 'root', cmd: '/sbin/init' },
    { pid: 412, user: 'root', cmd: '/usr/sbin/sshd -D' },
    { pid: 913, user: 'zero', cmd: '-bash' }
  ];

  level({
    id: 1, code: 'JOB 001', title: 'First Contact', reward: 120,
    brief: 'New handle on the relay. Before I put money in escrow I need to know you can read a screen.\n\nContract is in ~/contracts. Read it.',
    goal: 'Read the contract in ~/contracts.',
    hints: ['ls lists what is in a directory.', 'cd contracts moves into it.', 'cat job-001.txt prints the file.'],
    bar: ['ls', 'cd contracts', 'cat job-001.txt'],
    spec: {
      '/home/zero': HOME(),
      '/home/zero/contracts': D(493, 'zero:zero'),
      '/home/zero/contracts/job-001.txt': F('CONTRACT 001 - ESCROW 120 CR\n\nOperator: zero (relay handle)\nWork: read-only. No writes, no deletes, no traces.\nPayment on proof of read.\n\n- WIRE', 420, 'zero:zero'),
      '/home/zero/notes.txt': F('Relay rules:\n1. Never touch a file you were not sent for.\n2. Never leave a session open.\n3. WIRE pays on time. Nobody has met WIRE.', 420, 'zero:zero')
    },
    procs: BASE_PROCS,
    solution: ['ls', 'cd contracts', 'cat job-001.txt'],
    check: function (ctx) { return ctx.seen('/home/zero/contracts/job-001.txt'); },
    outro: 'Read confirmed. 120 credits in escrow. Next one is real work.'
  });

  level({
    id: 2, code: 'JOB 002', title: 'Bakery Books', reward: 180,
    brief: 'Client: a bakery in Bandra. Their accountant quit and took the export with him, but the nightly backup is still on the server.\n\nThe ledger is a .csv somewhere under /srv/bakery. Find it and read it. Do not change it.',
    goal: 'Find the .csv under /srv/bakery and read it.',
    hints: ['find walks a tree: find /srv/bakery -name "*.csv"', 'You can search from the root: find / -name "*.csv"', 'cat the file it finds.'],
    bar: ['find /srv/bakery -name "*.csv"', 'ls /srv/bakery', 'cat /srv/bakery/archive/2029/ledger-2029.csv'],
    spec: {
      '/home/zero': HOME(),
      '/srv': D(493, 'root:root'),
      '/srv/bakery': D(493, 'www-data:www-data'),
      '/srv/bakery/README': F('Nightly export lands in archive/<year>/.', 420, 'www-data:www-data'),
      '/srv/bakery/archive': D(493, 'www-data:www-data'),
      '/srv/bakery/archive/2028': D(493, 'www-data:www-data'),
      '/srv/bakery/archive/2028/ledger-2028.csv': F('date,item,amount\n2028-01-04,pav,240\n', 420, 'www-data:www-data'),
      '/srv/bakery/archive/2029': D(493, 'www-data:www-data'),
      '/srv/bakery/archive/2029/ledger-2029.csv': F('date,item,amount\n2029-11-02,wedding order,18400\n2029-11-02,cake,2400\n2029-11-03,daily,1180\n2029-11-04,advance - Mehta,25000\n2029-11-05,refund,900\n', 420, 'www-data:www-data'),
      '/srv/bakery/uploads': D(493, 'www-data:www-data'),
      '/srv/bakery/uploads/IMG_2231.jpg': F('\x00JFIF binary', 420, 'www-data:www-data')
    },
    procs: BASE_PROCS,
    solution: ['find /srv/bakery -name "*.csv"', 'cat /srv/bakery/archive/2029/ledger-2029.csv'],
    check: function (ctx) { return ctx.seen('/srv/bakery/archive/2029/ledger-2029.csv'); },
    outro: 'That is the one. The client pays in cash and does not ask questions.'
  });

  level({
    id: 3, code: 'JOB 003', title: 'Needle', reward: 200,
    brief: 'Same bakery, different problem. Their payment gateway stopped syncing and the support ticket says "check the key".\n\nThe auth log has four thousand lines and the key is one of them. Do not read the whole thing, search it.',
    goal: 'Find the PASSKEY line in /var/log/auth.log.',
    hints: ['grep searches inside a file: grep PASSKEY /var/log/auth.log', '-i ignores case. -n shows line numbers.', 'You can search several files: grep -r PASSKEY /var/log'],
    bar: ['grep PASSKEY /var/log/auth.log', 'grep -n PASSKEY /var/log/auth.log', 'head -5 /var/log/auth.log'],
    spec: {
      '/home/zero': HOME(),
      '/var/log': D(493, 'root:root'),
      '/var/log/auth.log': F(['Nov 02 09:14:02 relay sshd[812]: Accepted publickey for zero from 10.0.4.19 port 51822',
        'Nov 02 09:14:02 relay systemd-logind: New session 4 of user zero.',
        'Nov 02 10:02:11 relay gateway: sync worker started pid=2211',
        'Nov 02 10:02:11 relay gateway: loading /etc/gateway/pay.conf',
        'Nov 02 10:02:12 relay gateway: PASSKEY=pay_live_8f2c41d9aa07',
        'Nov 02 10:02:12 relay gateway: merchant=BAKERY-BANDRA-04',
        'Nov 02 10:02:13 relay gateway: handshake timeout after 30s',
        'Nov 02 10:02:43 relay gateway: retry 1/3',
        'Nov 02 10:03:13 relay gateway: retry 2/3',
        'Nov 02 10:03:43 relay gateway: retry 3/3 failed: 401',
        'Nov 02 10:04:00 relay gateway: sync halted'].join('\n') + '\n', 420, 'root:root'),
      '/var/log/README': F('Rotated weekly. Do not edit while the collector is running.', 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['grep PASSKEY /var/log/auth.log'],
    check: function (ctx) { return ctx.seen('/var/log/auth.log'); },
    outro: 'pay_live_8f2c41d9aa07. Sent it on. They are back online and think they fixed it.'
  });

  level({
    id: 4, code: 'JOB 004', title: 'Permission Denied', reward: 260,
    brief: 'You are on the box as zero. The thing I need is in /root, and zero is not root.\n\nYou have sudo on this relay. Use it.',
    goal: 'Read /root/keys.txt.',
    hints: ['ls /root will fail: the directory is 700 and owned by root.', 'sudo runs one command as root: sudo cat /root/keys.txt', 'sudo -i opens a full root session; exit returns.'],
    bar: ['ls /root', 'sudo ls /root', 'sudo cat /root/keys.txt'],
    spec: {
      '/home/zero': HOME(),
      '/root': D(448, 'root:root'),
      '/root/keys.txt': F('relay-ssh-root: R00t-0n-Relay\nvault-staging: V4ult-St4ge-77\n', 384, 'root:root'),
      '/root/.bash_history': F('ls\ncd /srv\nexit\n', 384, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['cat /root/keys.txt', 'sudo cat /root/keys.txt'],
    check: function (ctx) { return ctx.seen('/root/keys.txt'); },
    outro: 'Both of those are live. Do not reuse them anywhere else.'
  });

  level({
    id: 5, code: 'JOB 005', title: 'Handover', reward: 300,
    brief: 'Their web server went down after a "security review". I know why: somebody chmod 600 the site and walked away.\n\n/var/www/shop/index.html has to belong to www-data, and www-data has to be able to read it. 644. Nothing looser.',
    goal: 'Give /var/www/shop/index.html to www-data:www-data with mode 644.',
    hints: ['chown changes the owner. Only root can do it, so use sudo.', 'chmod 644 means owner read+write, everyone else read.', 'Do it in two steps: sudo chown www-data:www-data FILE, then sudo chmod 644 FILE'],
    bar: ['ls -l /var/www/shop', 'sudo chown www-data:www-data /var/www/shop/index.html', 'sudo chmod 644 /var/www/shop/index.html', 'ls -l /var/www/shop'],
    spec: {
      '/home/zero': HOME(),
      '/var/www': D(493, 'root:root'),
      '/var/www/shop': D(493, 'root:root'),
      '/var/www/shop/index.html': F('<!doctype html><title>Shop</title><h1>Open</h1>\n', 384, 'root:root'),
      '/var/www/shop/nginx.conf': F('user www-data;\nroot /var/www/shop;\n', 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['ls -l /var/www/shop', 'sudo chown www-data:www-data /var/www/shop/index.html', 'sudo chmod 644 /var/www/shop/index.html'],
    check: function (ctx) {
      return E.owner(ctx, '/var/www/shop/index.html') === 'www-data:www-data' && E.mode(ctx, '/var/www/shop/index.html') === 420;
    },
    outro: 'Site is up. The owner thinks a contractor fixed it. Fine.'
  });

  level({
    id: 6, code: 'JOB 006', title: 'Evidence Pack', reward: 340,
    brief: 'Their hosting is cancelling the account tomorrow and the logs go with it. I need them in one file I can hold.\n\nPack /var/log/app into ~/out/evidence.tar.gz, then list it back to prove it is intact.',
    goal: 'Create ~/out/evidence.tar.gz from /var/log/app and list it.',
    hints: ['tar -czf archive.tar.gz DIRECTORY packs a directory.', 'tar -tzf archive.tar.gz lists what is inside.', 'Create ~/out first if it is not there: mkdir -p ~/out'],
    bar: ['ls /var/log/app', 'mkdir -p ~/out', 'tar -czf ~/out/evidence.tar.gz /var/log/app', 'tar -tzf ~/out/evidence.tar.gz'],
    spec: {
      '/home/zero': HOME(),
      '/var/log/app': D(493, 'root:root'),
      '/var/log/app/access.log': F('10.2.0.4 GET / 200\n10.2.0.9 GET /cart 200\n10.2.0.4 POST /pay 500\n', 420, 'root:root'),
      '/var/log/app/error.log': F('2029-11-04 10:02:11 pay: gateway timeout\n2029-11-04 10:02:43 pay: retry\n', 420, 'root:root'),
      '/var/log/app/worker.log': F('worker 2211 started\nworker 2211 idle\n', 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['mkdir -p /home/zero/out', 'tar -czf /home/zero/out/evidence.tar.gz /var/log/app', 'tar -tzf /home/zero/out/evidence.tar.gz'],
    check: function (ctx) {
      var n = E.node(ctx, '/home/zero/out/evidence.tar.gz');
      if (!n || !n.isTar || !E.fresh(ctx, '/home/zero/out/evidence.tar.gz')) return false;
      var list = JSON.parse((n.c || '').slice(5) || '[]');
      return list.length >= 4 && ctx.seen('/home/zero/out/evidence.tar.gz');
    },
    outro: 'Got it. Three logs, one file. That is the job.'
  });

  level({
    id: 7, code: 'JOB 007', title: 'The Lock', reward: 380,
    brief: 'You left a file in ~/staging and now you cannot move it. A sync job you started three days ago is still holding it.\n\nFind the process, stop it properly, then move the file into ~/out.',
    goal: 'Move ~/staging/nightly.db into ~/out, after stopping the process holding it.',
    hints: ['ps aux shows every process and its PID.', 'grep the list: ps aux | grep rsync', 'A plain kill is ignored by this one. kill -9 PID forces it.'],
    bar: ['ls -l ~/staging', 'ps aux', 'ps aux | grep rsync', 'kill -9 4411', 'mv ~/staging/nightly.db ~/out/'],
    spec: {
      '/home/zero': HOME(),
      '/home/zero/staging': D(493, 'zero:zero'),
      '/home/zero/staging/nightly.db': Object.assign(F('SQLite format 3\nrows: 41208\n', 420, 'zero:zero'), { lock: 4411 }),
      '/home/zero/out': D(493, 'zero:zero')
    },
    procs: BASE_PROCS.concat([
      { pid: 4411, user: 'zero', cmd: 'rsync --daemon --lock /home/zero/staging/nightly.db', stubborn: true },
      { pid: 4502, user: 'root', cmd: 'cron -f' }
    ]),
    solution: ['mv /home/zero/staging/nightly.db /home/zero/out/', 'ps aux | grep rsync', 'kill -9 4411', 'mv /home/zero/staging/nightly.db /home/zero/out/'],
    check: function (ctx) {
      return !!E.node(ctx, '/home/zero/out/nightly.db') && !E.hasProc(ctx, /rsync/);
    },
    outro: 'That is what "resource busy" means. Now you know.'
  });

  level({
    id: 8, code: 'JOB 008', title: 'Hidden', reward: 420,
    brief: 'Everyone forgets the dotfiles. There is a key in your own home directory that ssh will not touch, and a note next to it explaining why.\n\nRead the note, fix the key.',
    goal: 'Find the key in ~/.ssh, read the note, and set the key to 600.',
    hints: ['ls hides anything starting with a dot. ls -a shows it.', 'The note is in ~/.ssh.', 'A private key must be 600: chmod 600 ~/.ssh/id_ed25519'],
    bar: ['ls -a', 'ls -a ~/.ssh', 'cat ~/.ssh/note.txt', 'chmod 600 ~/.ssh/id_ed25519', 'ls -l ~/.ssh'],
    spec: {
      '/home/zero': HOME(),
      '/home/zero/.ssh': D(448, 'zero:zero'),
      '/home/zero/.ssh/id_ed25519': F('-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAABG5vbmU\n-----END OPENSSH PRIVATE KEY-----\n', 420, 'zero:zero'),
      '/home/zero/.ssh/note.txt': F('ssh refuses a private key that anyone else can read.\nMode must be 600 or the client will refuse it outright.\n\nThis key opens the vault box at 10.0.4.7.', 420, 'zero:zero'),
      '/home/zero/.bashrc': F('export PS1="\\u@\\h:\\w$ "\n', 420, 'zero:zero')
    },
    procs: BASE_PROCS,
    solution: ['ls -a', 'cat /home/zero/.ssh/note.txt', 'chmod 600 /home/zero/.ssh/id_ed25519'],
    check: function (ctx) {
      return E.mode(ctx, '/home/zero/.ssh/id_ed25519') === 384 && ctx.seen('/home/zero/.ssh/note.txt');
    },
    outro: 'Now the key is usable. Keep that habit.'
  });

  level({
    id: 9, code: 'JOB 009', title: 'Vault Box', reward: 500,
    brief: 'First remote job. The box at 10.0.4.7 runs their document vault, and the root password is written on a sticky note somewhere in your own home.\n\nGet in as root and read /srv/vault/manifest.txt. Type exit to come back here.',
    goal: 'Log into 10.0.4.7 as root and read /srv/vault/manifest.txt.',
    hints: ['Look for the password file first: ls -a ~ then cat it.', 'ssh root@10.0.4.7 opens the session; it will ask for the password, and the password becomes a button below once you read it.', 'On the remote box the prompt changes. cat the manifest, then exit.'],
    bar: ['ls -a', 'cat .ssh/vault_pass.txt', 'ssh root@10.0.4.7', 'cat /srv/vault/manifest.txt', 'exit'],
    spec: {
      '/home/zero': HOME(),
      '/home/zero/.ssh': D(448, 'zero:zero'),
      '/home/zero/.ssh/vault_pass.txt': F('vault box root password: V4ult-St4ge-77\n', 384, 'zero:zero'),
      '/home/zero/.ssh/note.txt': F('Vault box: 10.0.4.7, root. Password rotates every month.', 420, 'zero:zero')
    },
    net: {
      hosts: {
        '10.0.4.7': {
          pass: 'V4ult-St4ge-77',
          spec: {
            '/root': D(448, 'root:root'),
            '/srv/vault': D(493, 'root:root'),
            '/srv/vault/manifest.txt': F('VAULT 04 - MANIFEST\nbox: 10.0.4.7\nholds: 1,204 sealed documents\nlast audit: 2029-10-30\nnote: the client wants the index, not the documents.', 420, 'root:root'),
            '/srv/vault/index.db': F('sealed: 1204\n', 420, 'root:root')
          }
        }
      }
    },
    procs: BASE_PROCS,
    chipOnRead: [{ path: '/home/zero/.ssh/vault_pass.txt', chip: 'V4ult-St4ge-77' }],
    solution: ['cat /home/zero/.ssh/vault_pass.txt', 'ssh root@10.0.4.7', 'V4ult-St4ge-77', 'cat /srv/vault/manifest.txt', 'exit'],
    check: function (ctx) { return ctx.seen('/srv/vault/manifest.txt'); },
    outro: 'The index, not the documents. Noted. Payment doubles for remote work from here on.'
  });

  level({
    id: 10, code: 'JOB 010', title: 'Handover, Part Two', reward: 560,
    brief: 'New deploy user started today and cannot write to the uploads directory. Everything under /srv/app/uploads is still owned by root because someone unpacked it as root.\n\nHand the whole tree to deploy:deploy, recursively.',
    goal: 'Make everything under /srv/app/uploads owned by deploy:deploy.',
    hints: ['id deploy tells you the user exists; cat /etc/passwd shows accounts.', 'chown -R does a whole tree.', 'chown needs root: sudo chown -R deploy:deploy /srv/app/uploads'],
    bar: ['id deploy', 'ls -l /srv/app/uploads', 'sudo chown -R deploy:deploy /srv/app/uploads', 'ls -l /srv/app/uploads'],
    spec: {
      '/home/zero': HOME(),
      '/etc/passwd': F('root:x:0:0:root:/root:/bin/bash\nzero:x:1000:1000:zero:/home/zero:/bin/bash\ndeploy:x:1001:1001:deploy:/home/deploy:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\n', 420, 'root:root'),
      '/srv/app': D(493, 'root:root'),
      '/srv/app/uploads': D(493, 'root:root'),
      '/srv/app/uploads/2029-11': D(493, 'root:root'),
      '/srv/app/uploads/2029-11/invoice-881.pdf': F('%PDF-1.4 binary', 420, 'root:root'),
      '/srv/app/uploads/2029-11/invoice-882.pdf': F('%PDF-1.4 binary', 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['id deploy', 'sudo chown -R deploy:deploy /srv/app/uploads'],
    check: function (ctx) {
      return E.owner(ctx, '/srv/app/uploads') === 'deploy:deploy' &&
        E.owner(ctx, '/srv/app/uploads/2029-11/invoice-881.pdf') === 'deploy:deploy' &&
        E.owner(ctx, '/srv/app/uploads/2029-11') === 'deploy:deploy';
    },
    outro: 'Deploy works. The -R is the whole job; without it you fix one file and learn nothing.'
  });

  level({
    id: 11, code: 'JOB 011', title: 'Not Text', reward: 600,
    brief: 'Their API gateway stores its service token base64-encoded, which is not encryption no matter what their architect says.\n\nDecode it and leave the plain token in ~/out/token.txt. One line, nothing else.',
    goal: 'Decode /srv/api/token.b64 and write the plain token to ~/out/token.txt.',
    hints: ['cat shows you the encoded string.', 'base64 -d decodes it.', 'echo TEXT > FILE writes a file; that is how you put the token somewhere.'],
    bar: ['cat /srv/api/token.b64', 'base64 -d /srv/api/token.b64', 'base64 -d /srv/api/token.b64 > ~/out/token.txt', 'cat ~/out/token.txt'],
    spec: {
      '/home/zero': HOME(),
      '/home/zero/out': D(493, 'zero:zero'),
      '/srv/api': D(493, 'root:root'),
      '/srv/api/token.b64': F('c3ZjLXRva2VuLXNrXzlhNDFmMF9nYXRld2F5', 420, 'root:root'),
      '/srv/api/README': F('Service tokens are stored base64 to keep them on one line in the config map.', 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['cat /srv/api/token.b64', 'base64 -d /srv/api/token.b64', 'base64 -d /srv/api/token.b64 > /home/zero/out/token.txt'],
    check: function (ctx) {
      var t = E.freshText(ctx, '/home/zero/out/token.txt');
      return !!t && t.trim() === 'svc-token-sk_9a41f0_gateway';
    },
    outro: 'svc-token-sk_9a41f0_gateway. That is a production token. It is worth more than the job paid.'
  });

  level({
    id: 12, code: 'JOB 012', title: 'Inside The Box', reward: 640,
    brief: 'A courier dropped a bundle on their file server: /srv/drop/bundle.tar. Inside it there is another compressed file, and inside that is the thing I actually want.\n\nUnpack both layers and read it.',
    goal: 'Unpack /srv/drop/bundle.tar, decompress the .gz inside it, and read the note (wherever you unpack it).',
    hints: ['tar -xf bundle.tar unpacks into the current directory.', 'gunzip file.gz turns it back into a plain file.', 'ls after each step so you know what you have.'],
    bar: ['ls /srv/drop', 'cd /srv/drop', 'tar -xf bundle.tar', 'ls', 'gunzip inner.gz', 'cat inner'],
    spec: {
      '/home/zero': HOME(),
      '/srv/drop': D(493, 'zero:zero'),
      '/srv/drop/bundle.tar': F('\x00TAR\n' + JSON.stringify([
        { p: 'README', t: 'f', m: 420, o: 'zero:zero', c: 'courier bundle 11/04\none file inside, compressed\n' },
        { p: 'inner.gz', t: 'f', m: 420, o: 'zero:zero', c: '\x00GZ\n' + CE.Shell.C.b64enc('HANDOVER NOTE\n\nThe vault index is a decoy.\nThe real list is on 10.0.9.2, under /srv/real.\nAsk for admin, not root.\n') }
      ]), 420, 'zero:zero')
    },
    procs: BASE_PROCS,
    solution: ['cd /srv/drop', 'tar -xf bundle.tar', 'gunzip inner.gz', 'cat inner'],
    check: function (ctx) {
      var hits = V.walk(ctx.fs, '/').filter(function (it) {
        return it.node.t === 'f' && it.node.c.indexOf('HANDOVER NOTE') === 0;
      });
      return hits.some(function (it) { return ctx.seen(it.path); });
    },
    outro: '10.0.9.2. That is not in any contract I have seen. Keep it for later.'
  });

  level({
    id: 13, code: 'JOB 013', title: 'The Loud One', reward: 680,
    brief: 'Their edge log has one address hammering the login form. I need the address, not a report.\n\nSort the traffic, count it, and put the top address in ~/out/attacker.txt.',
    goal: 'Find the most frequent address in /var/log/access.log and write it to ~/out/attacker.txt.',
    hints: ['cut -d" " -f1 takes the first space-separated field of each line.', 'sort | uniq -c counts repeats.', 'sort -rn puts the biggest count first, then head -3.'],
    bar: ['head -5 /var/log/access.log', 'cut -d" " -f1 /var/log/access.log | sort | uniq -c | sort -rn | head -3', 'cut -d" " -f1 /var/log/access.log | sort | uniq -c | sort -rn | head -1 > ~/out/attacker.txt', 'cat ~/out/attacker.txt'],
    phoneTyped: 'echo 203.0.113.44 > ~/out/attacker.txt',
    spec: {
      '/home/zero': HOME(),
      '/home/zero/out': D(493, 'zero:zero'),
      '/var/log/access.log': F((function () {
        var rows = [];
        var normal = ['10.2.0.4', '10.2.0.9', '10.2.0.11', '10.2.0.15', '10.2.0.22', '10.2.0.31', '10.2.0.44', '10.2.0.7'];
        for (var i = 0; i < 40; i++) {
          rows.push(normal[i % normal.length] + ' - - [04/Nov/2029:10:' + String(10 + (i % 40)).padStart(2, '0') + ':11] "GET /' + (i % 3 ? 'index.html' : 'cart') + '" 200 ' + (900 + i * 7));
        }
        for (var j = 0; j < 18; j++) rows.push('203.0.113.44 - - [04/Nov/2029:11:' + String(10 + j).padStart(2, '0') + ':02] "POST /login" 401 512');
        rows.push('198.51.100.7 - - [04/Nov/2029:11:40:00] "GET /" 200 1400');
        return rows.join('\n') + '\n';
      })(), 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['cut -d" " -f1 /var/log/access.log | sort | uniq -c | sort -rn | head -3', 'echo 203.0.113.44 > /home/zero/out/attacker.txt'],
    check: function (ctx) {
      var t = E.freshText(ctx, '/home/zero/out/attacker.txt') || '';
      return t.indexOf('203.0.113.44') >= 0;
    },
    outro: 'Nine failed logins from one address in twenty minutes. Somebody is patient and not very good.'
  });

  level({
    id: 14, code: 'JOB 014', title: 'Surgery', reward: 720,
    brief: 'A live API key is sitting in a config file that three contractors can read. The client does not want a rotation, they want it gone before an audit on Monday.\n\nReplace the key value in /var/www/app/config.env with the word REVOKED. Leave every other line alone.',
    goal: 'Replace the API_KEY value in /var/www/app/config.env with REVOKED.',
    hints: ['sed -i edits a file in place.', 'The pattern s/API_KEY=.*/API_KEY=REVOKED/ replaces the whole line.', 'sudo is needed: the file is owned by root.'],
    bar: ['cat /var/www/app/config.env', 'sudo sed -i "s/API_KEY=.*/API_KEY=REVOKED/" /var/www/app/config.env', 'cat /var/www/app/config.env'],
    spec: {
      '/home/zero': HOME(),
      '/var/www/app': D(493, 'root:root'),
      '/var/www/app/config.env': F('APP_ENV=production\nDB_HOST=10.0.4.31\nAPI_KEY=sk_live_51Nx82hda9\nLOG_LEVEL=info\n', 420, 'root:root'),
      '/var/www/app/README': F('Do not commit config.env.', 420, 'root:root')
    },
    procs: BASE_PROCS,
    solution: ['cat /var/www/app/config.env', 'sudo sed -i "s/API_KEY=.*/API_KEY=REVOKED/" /var/www/app/config.env', 'cat /var/www/app/config.env'],
    check: function (ctx) {
      var t = E.text(ctx, '/var/www/app/config.env') || '';
      return t.indexOf('API_KEY=REVOKED') >= 0 && t.indexOf('sk_live') < 0 && t.indexOf('DB_HOST=10.0.4.31') >= 0;
    },
    outro: 'Clean. The audit will find nothing and the client will tell nobody how.'
  });

  level({
    id: 15, code: 'JOB 015', title: 'The Miner', reward: 760,
    brief: 'Their staging box is slow and the hosting bill tripled. Nobody installed anything. Something is mining on it.\n\nFind it in the process list and stop it. Leave nginx and cron alone; they are supposed to be there.',
    goal: 'Kill the mining process, keep the legitimate ones running.',
    hints: ['ps aux lists every process with its PID and command.', 'grep xmrig finds the one you want.', 'kill PID stops it. Only kill the process you are sure about.'],
    bar: ['ps aux', 'ps aux | grep xmrig', 'kill 2317', 'ps aux'],
    spec: {
      '/home/zero': HOME(),
      '/var/log/syslog': F('Nov 05 03:11:02 staging cron[4502]: session opened\nNov 05 03:12:00 staging kernel: cpu load 14.2\n', 420, 'root:root')
    },
    procs: BASE_PROCS.concat([
      { pid: 811, user: 'www-data', cmd: 'nginx: worker process' },
      { pid: 4502, user: 'root', cmd: 'cron -f' },
      { pid: 2317, user: 'zero', cmd: 'xmrig --donate-level 1 --url pool.minexmr.example:4444', cpu: 97.4, mem: 2.1 }
    ]),
    solution: ['ps aux | grep xmrig', 'kill 2317', 'ps aux'],
    check: function (ctx) {
      return !E.hasProc(ctx, /xmrig/) && E.hasProc(ctx, /nginx/) && E.hasProc(ctx, /cron/);
    },
    outro: 'Ninety-seven percent CPU. Somebody rented their box for eleven days and paid nothing.'
  });
})();
