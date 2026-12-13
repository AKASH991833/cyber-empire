# Test report - Cyber Empire

Date: 2026-12-13. Build tested: `index.html` 150 KB, built by `node build.js`.

## 1. Every job is solvable (automated, in the real shell)

`node tests/solve.js` loads the actual game modules in Node, builds each job's filesystem, and runs that job's documented solution through the same `Engine.feed` path the UI uses. It then runs the job's own `check()`.

`solve.js` also checks that all four decision combinations reach four different endings.

Result: **30/30 pass**, four distinct endings. The check runs after every command, so `solvedAt` also confirms a job cannot complete by accident before the last step.

Two real bugs were found and fixed this way:
- a pipe stage was concatenating its output with the previous stage instead of replacing it (found on job 13, the `cut | sort | uniq -c` job);
- `kill -9 PID` parsed `-9` as a PID (found on job 7).
- a `gunzip`/`zcat` offset error corrupted decompressed text (found on job 12).

## 1b. Every job is solvable from the phone chips

`node tests/chips.js` builds each job and runs only the commands in its phone command bar, in order, exactly as a player tapping the chips would (a password chip is tapped at the password prompt, where it appears).

Result: **30/30**. Job 24 is the one exception the game tells you about: the bar cannot name the tampered file, so the player types `payload-3.bin` - the test uses the level's declared `phoneTyped` value for that job.

## 1c. Shell syntax suite

`node tests/syntax.js` - **20/20 pass**: `;` `&&` `||`, `2>/dev/null`, `2>&1`, stderr to a file, globs at the top level and inside a subdirectory, `<` input redirection, trailing-pipe syntax error, `grep -e`, `touch` on a bad path, `echo $?` after success and failure, `cd -`, `mkdir -p a/b/c`, `mkdir` without `-p` still failing, permission-denied naming the file, `help` not leaking internals, `exit` inside a root session, `su` without a password.

## 1d. Replay is clean (the bug a full playthrough cannot see)

`node tests/replay.js` derives its cases instead of listing them. It runs every job's own solution, merges every file those runs leave in the home directory (16 files), then starts each of the 30 jobs with that home already populated and asserts the job does not judge itself complete before a single command is typed. **30/30 jobs start clean.** Removing the guard from a single job makes it fail, so the test is not vacuous.

`node tests/replay-ui.js` does the same through the real page for six jobs (5, 17, 18, 23, 24, 11): finish, back to the level select, reopen, type `ls`. **6/6**, 0 console errors.

The cause was two-fold and both are fixed: `V.build()` now deep-clones a level's spec, so a `chmod` or `sed` in one playthrough cannot mutate the level for the next; and files restored from a previous job's home directory are tagged, so a check that reads `~/out` only counts a file written this run (`E.fresh`).

## 1e. Quoting (tokenizer suite)

Four cases in `tests/syntax.js` cover the quote rules: `find . -name "*.txt"` returns every match instead of globbing the pattern, `ls "*.txt"` treats the pattern literally, `echo '2>/dev/null'` prints the text instead of redirecting, and `echo hello > "out file.txt"` writes to a file whose name has a space. **24/24** in the suite.

## 2. Every job is playable through the UI (automated, headless Chrome)

`node tests/playthrough.js` clears the save, then for each of the 30 jobs: opens the brief, types each solution command into the terminal with real key events, waits for the completion card, answers the decision cards, and presses NEXT.

Result: **30/30 jobs completed, 23,480 credits, 0 console errors, 0 page errors.** The ending card appears after job 30.

`node tests/phone.js` does the same on a 390x844 touch viewport, tapping chips and RUN instead of typing: **30/30 jobs, 0 errors.**

## 2b. Persistence

Checked directly: complete job 6 (which writes `~/out/evidence.tar.gz`), snapshot the home directory, start job 7, restore. The archive is still in `~/out`, job 7's own files are untouched, and `ls ~/out` lists it.

## 3. Shell behaviour checked by hand

| Behaviour | Expected | Observed |
|---|---|---|
| `cat /root/keys.txt` as zero | Permission denied | Permission denied |
| `ls /root` as zero | Permission denied | Permission denied |
| `sudo cat /root/keys.txt` | contents | contents |
| `mv` a locked file | Device or resource busy | Device or resource busy |
| `kill` on a stubborn process | "ignores SIGTERM, try kill -9" | as expected |
| `ssh` with a 0644 key | refuses, WARNING: UNPROTECTED PRIVATE KEY FILE | as expected |
| `ssh` wrong password | Permission denied (publickey,password) | as expected |
| `ssh` + `exit` | prompt returns to relay | as expected |
| `chmod u+x`, `chmod 640`, `chmod -R` | mode changes, level reads it | as expected |
| `tar -czf` then `-tzf` | lists the packed tree | as expected |
| `sha256sum` on "abc" | ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad | matches the published hash |
| `base64 -d` round trip | plain text back | as expected |
| `sed -i "/pattern/d"` | matching lines removed, others kept | as expected |
| `grep -r`, `grep -n`, `grep -c`, `grep -v` | as documented | as expected |

## 4. Layout and feel

- Desktop 1280x760 and 1600x900: HUD, objective, terminal, command bar; input pinned to the bottom of the terminal; long output scrolls without moving the input.
- Phone 390x844 (touch): command chips scroll horizontally, RUN/Tab/arrows stay fixed on the right; tapping a chip inserts without opening the keyboard; RUN executes. Verified by screenshot after a real tap.
- Boot screen, menu, level select, brief card, decision card, completion card and ending card all inspected as rendered images.

## 4b. Fixes made after the first review

An independent review played the live build and found real defects. All of these were fixed and re-tested:

- job 23's `~` resolved to `/home/root` after `sudo -i`; `~` is now per user, and the objective and chip use `/home/zero/out/`.
- job 7 taught a false lesson: a plain `kill` released the lock. A stubborn process now really ignores SIGTERM and keeps the lock; only `kill -9` frees it.
- job 27's decision was never recorded; it is now taken from what the player actually did, both outros exist, and the ending differs.
- job 26's chip could not read a 0600 file; the file is readable, the hint mentions sudo, and the password becomes a chip.
- job 12's check only accepted one unpack location; it now accepts the note anywhere.
- job 22 promised a copy in `~/out` and wrote nothing; the copy is written and the home directory now persists between jobs.
- `mkdir -p a/b/c` failed; fixed.
- `;` `&&` `||` `2>` `2>&1` `<` globs, `$?`, `cd -`, `grep -e` and trailing-pipe errors did not exist; all implemented.
- `help` exposed three internal helpers and claimed 61 commands; it now hides them and reports the real 56.
- `exit` printed an ssh message after `sudo -i`; sessions now know what kind they are.
- REPLAY restarted job 30; it restarts the game.
- Replaying a completed job paid again; payment is once per job.
- job 17's goal now says the newest release, which is what the check wants.
- jobs 13, 16 and 24 had the answer printed in the chip bar; removed.
- phone chips: scrolling strip with a fade, taller targets, no Tab or arrows on touch, RUN always reachable, and a password chip where one is needed.
- the terminal's empty space at the start of a job is now the client brief itself.
- locked level cells raised in contrast, scrollbars styled.
- the dossier quoted numbers that contradicted the HUD; it no longer does.
- sudo was inconsistent; on this relay it never asks, and `help` says so.
- permission-denied messages now name the file.
- the ending card states the path taken and offers PLAY AGAIN.
- the ambient hum was two sines at 54 Hz (inaudible on a phone) beating at 1.7 Hz; it is now 110 Hz + 165 Hz through a 700 Hz lowpass, louder.

## 4c. Second review round

- `cp file ~/out/` and `mv file ~/out/` when `~/out` does not exist now fail with Not a directory and exit 1, instead of creating a regular file called "out" (the destination was being tested after it had been popped off the argument list).
- a file copied onto an existing file overwrites it, as a real `cp` does; only a directory copied onto a file is refused. Four cases in the syntax suite cover both commands, both directions.
- the ending card states the path taken as a sentence, not a yes/no box.
- job 028's outro no longer claims a job count that contradicts the HUD, and job 026's hint no longer describes a permission failure that was fixed.
- the terminal prompt now sits directly under the last line instead of at the bottom of the screen, and the menu tagline fits one line at 390px.
- long commands get a short label on the phone chip (the full command is what gets inserted, and it is in the chip's title and aria-label).
- job 024 is now chips-only: `sha256sum -c manifest.txt` was implemented (real behaviour: OK/FAILED per file, warning on stderr, exit 1), and the chip pipes the FAILED line into `~/out/tampered.txt` without naming the answer.

## 5. Not verified

- Sound: the WebAudio graph is built and unlocked on first interaction, but nothing in a headless browser proves it sounds right. Volumes are low by design (hum 0.035, key click 0.035).
- iOS Safari and a real Android device: only Chrome at phone dimensions was tested.
- Poki's own iframe and ad flow: the adapter is wired and no-ops without the SDK; the real ad path can only be seen on the portal.
- Tab completion on a phone keyboard is untested (there is no Tab key; the chip is there instead).
