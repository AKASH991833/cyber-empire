# Test report - Cyber Empire

Date: 2026-12-13. Build tested: `index.html` 150 KB, built by `node build.js`.

## 1. Every job is solvable (automated, in the real shell)

`node tests/solve.js` loads the actual game modules in Node, builds each job's filesystem, and runs that job's documented solution through the same `Engine.feed` path the UI uses. It then runs the job's own `check()`.

Result: **30/30 pass**. The check runs after every command, so `solvedAt` also confirms a job cannot complete by accident before the last step.

Two real bugs were found and fixed this way:
- a pipe stage was concatenating its output with the previous stage instead of replacing it (found on job 13, the `cut | sort | uniq -c` job);
- `kill -9 PID` parsed `-9` as a PID (found on job 7).
- a `gunzip`/`zcat` offset error corrupted decompressed text (found on job 12).

## 2. Every job is playable through the UI (automated, headless Chrome)

`node tests/playthrough.js` clears the save, then for each of the 30 jobs: opens the brief, types each solution command into the terminal with real key events, waits for the completion card, answers the decision cards, and presses NEXT.

Result: **30/30 jobs completed, 23,480 credits, 0 console errors, 0 page errors.** The ending card appears after job 30.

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

## 5. Not verified

- Sound: the WebAudio graph is built and unlocked on first interaction, but nothing in a headless browser proves it sounds right. Volumes are low by design (hum 0.035, key click 0.035).
- iOS Safari and a real Android device: only Chrome at phone dimensions was tested.
- Poki's own iframe and ad flow: the adapter is wired and no-ops without the SDK; the real ad path can only be seen on the portal.
- Tab completion on a phone keyboard is untested (there is no Tab key; the chip is there instead).
