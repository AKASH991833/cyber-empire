# Cyber Empire

A browser puzzle game where the only thing you can do is type. Thirty jobs for a client who calls himself WIRE, each one a real Linux box: files with owners and permissions, processes with PIDs, hosts you reach over ssh.

**Play:** https://akash991833.github.io/cyber-empire/

No install, no account, no backend. One HTML file, about 150 KB, saves progress on the device.

## Why it is not a fake terminal

The shell is the game. Every command runs against a virtual filesystem with real semantics:

- `ls -la /var/log` lists a real tree with modes, owners and sizes.
- `cat /root/keys.txt` as a normal user fails with `Permission denied`, because the file is 0600 and owned by root.
- `chmod 640 notes.txt` changes the mode, and the level check reads the new mode from the filesystem, not from a list of allowed answers.
- `ps aux` prints a process table; `kill 9` on a PID that holds a file lock releases it, and only then does `mv` stop saying `Device or resource busy`.
- `ssh admin@10.0.9.2` opens a second filesystem with its own prompt and its own users; `exit` comes back.
- `tar -xzf`, `gunzip`, `base64 -d`, `sed -i`, `sha256sum` and `sha256sum -c` all operate on real bytes. The hashes are real SHA-256.

Commands implemented (56, as `help` reports): `pwd cd ls cat head tail grep find stat file wc sort uniq cut tr sed tee mkdir touch rm cp mv ln chmod chown chgrp ps kill pkill sudo su ssh curl wget nc tar gzip gunzip zcat base64 strings sha256sum whoami id groups uname hostname date uptime env export echo history help man clear exit reset`.

Pipes and redirection work: `cat access.log | cut -d" " -f1 | sort | uniq -c | sort -rn | head -3`, and `echo token > ~/out/token.txt`.

## The thirty jobs

| Act | Jobs | What you learn |
|-----|------|----------------|
| One: small work | 1-8 | `ls`, `cd`, `cat`, `find`, `grep`, `sudo`, `chmod`/`chown`, `tar`, `ps`/`kill`, dotfiles |
| Two: real systems | 9-15 | `ssh`, recursive `chown`, `base64`, nested archives, pipes, `sed -i`, killing a miner |
| Three: the turn | 16-24 | rotated logs, symlinks that lie, `curl`, cron backdoors, covering tracks, key-only ssh, `sha256sum` |
| Four: the end | 25-30 | sabotage, finding the live host, one decision, lockout, destroying the ledger |

Shell syntax is real too: `;`, `&&`, `||`, `|`, `>`, `>>`, `<`, `2>`, `2>&1`, globs (`ls *.txt`), `$?`, `cd -`, and a trailing pipe is a syntax error.

Each job has an objective line, three free hints that explain the command instead of giving the answer, and a check that reads the filesystem, the process table or a file's content.

## Controls

Desktop: type, Enter to run, Tab to complete commands and paths, up/down for history, Ctrl+C to cancel a line.

Phone: the same terminal, plus a scrolling command bar with the commands the job needs. Tap one to insert it, tap RUN. The bar drops Tab and the arrow keys on a touch screen, and a password you have read becomes a button, so nothing has to be typed with a thumb except the answer to a puzzle.

## Run it locally

```
open index.html          # the built game, no server needed
```

## Build

`index.html` is generated from the source modules, so there is one file to upload to a portal and one file to read in the repo:

```
node build.js
```

It inlines `css/style.css` and the eight modules in `js/` into `template.html`. Plain Node, no dependencies, no network.

## Tests

```
node tests/solve.js        # runs every job's intended solution through the real shell
node tests/chips.js        # solves every job using only the chips a phone shows
node tests/syntax.js       # 20 checks on operators, redirection, globs, exit codes
node tests/replay.js       # every job must start clean with a fully populated home
node tests/replay-ui.js    # the same check through the real page
node tests/playthrough.js  # plays all 30 jobs through the UI in headless Chrome
node tests/phone.js        # plays all 30 jobs on a 390x844 touch viewport, chips only
node tests/browser.js      # boots, plays job 1, checks both layouts
```

`solve.js` asserts that each job's check passes after its documented solution, so a job cannot ship unsolvable. `chips.js` proves the phone's command bar is enough on its own. `phone.js` and `playthrough.js` play all thirty jobs through the real page at both sizes and fail on any console error.

## Structure

```
index.html        built game (the file you ship)
template.html     page shell
build.js          inliner
css/style.css     all styling
js/vfs.js         virtual filesystem: nodes, modes, owners, symlinks
js/shell.js       parser, 61 commands, pipes, redirection
js/engine.js      users, session context, level loading, judging
js/levels-a.js    jobs 1-15
js/levels-b.js    jobs 16-30 and the endings
js/audio.js       synthesised hum, key clicks, alarm, chime
js/sdk.js         portal adapter (Poki), no-ops when absent
js/ui.js          screens, terminal rendering, cards
js/main.js        game flow, input, save
```

## Portal notes

- No external requests at runtime except the Poki SDK script, which the adapter tolerates failing.
- `gameplayStart`/`gameplayStop` bracket each job; a `commercialBreak` runs between jobs only.
- No branding, no links out, no login. Works with an ad blocker.
- Progress is per level in `localStorage`; a job can always be restarted from the menu.
- Your home directory carries between jobs: files you write in one job are still there in the next, and the story refers to them.

Story, code and art are original. No third-party assets: the art is CSS and vector, the sound is synthesised in the browser.
