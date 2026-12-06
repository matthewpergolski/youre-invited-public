// One browser run at a time on this computer, across every checkout and worktree: several runs at once pushed the
// load past 50, and timing tests then failed for no reason. Playwright's global setup takes the turn, and gives it
// back when the run ends, or when its process exits. A turn left by a run that died is taken over, also after a
// reboot. A run holds the turn for 90 minutes at most: then it is stopped as Ctrl-C stops it, and ended if it does
// not stop (on 2026-11-13 two runs outlived their agents and held the turn 9 and 11 hours). The time a run waits for
// its turn does not count, so this is not Playwright's globalTimeout, whose clock starts before the wait. A run that is
// stopped (Ctrl-Z, SIGSTOP) or hung cannot stop itself: its record says when it will have ended at the latest, the cap
// and two graces after it took the turn, and past that time a waiting run takes the turn over. CI, and
// BROWSER_RUN_LOCK=off for a run in parallel on purpose, skip it.
// The runs that wait go in the order they came: each has a ticket in the line, and only the run with the oldest live
// ticket may take the turn. A run that has just come cannot go ahead of one that has waited 25 minutes. A waiting run
// touches its ticket each time it looks; a run that stops looking (Ctrl-Z, a debugger) loses its place after STALE_MS.
//   node e2e/run-lock.mjs   says which run holds the turn now, if one does, and which runs wait
import { execFileSync } from "node:child_process";
import { linkSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const CACHES =
  process.platform === "darwin" ? join(homedir(), "Library", "Caches") : process.env.XDG_CACHE_HOME || join(homedir(), ".cache");
export const LOCK = join(CACHES, "youre-invited", "browser-run.lock");
const GUARD = `${LOCK}.taking-over`;
// The line: one ticket for each run that waits, named by the time it came, so that the names sort in that order.
const LINE = `${LOCK}.line`;
export const LOOK_EVERY_MS = 2_000;
// A ticket not touched for this long is stale: its run no longer looks for its turn, or crashed while it wrote it.
export const STALE_MS = 30_000;
const SAY_EVERY_MS = 30_000;
export const CAP_MS = 90 * 60_000;
// After the stop, the time a run has to end its tests, stop its servers, and give the turn back.
export const GRACE_MS = 60_000;

const unlessGone = (act) => {
  try {
    return act();
  } catch (error) {
    if (error.code === "ENOENT") return undefined;
    throw error;
  }
};
// What a lock or a ticket says, or undefined when it is gone. A file cut short (a crash, a full disk) reads as a record
// that names no process: no process is alive for it, so it goes as a dead run's record goes.
const recordAt = (path) =>
  unlessGone(() => {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    } catch (error) {
      if (error instanceof SyntaxError) return {};
      throw error;
    }
  });
const holderNow = () => recordAt(LOCK);
const sameRun = (one, other) => one?.pid === other.pid && one.since === other.since;

// When the process with this pid started, as the system says it, or undefined when no process has the pid. After a
// crash or a reboot a new process can get the dead holder's pid; it started at another time. The fixed locale and
// zone make every run read the same text for the same process.
const startOf = (pid) => {
  try {
    const env = { ...process.env, LC_ALL: "C", TZ: "UTC" };
    return execFileSync("ps", ["-o", "lstart=", "-p", String(pid)], { encoding: "utf8", env, stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
};
const alive = (holder) => {
  const started = startOf(holder.pid);
  return started !== undefined && started === holder.started;
};

// When the holder will have ended by at the latest. A record from an earlier version of the lock names no such time:
// its bound counts from when it took the turn, which is when its lock file was written. Its `since` is when it began
// to wait.
const endOf = (holder, most) =>
  holder.endsBy ? Date.parse(holder.endsBy) : (unlessGone(() => statSync(LOCK).mtimeMs) ?? Number.NaN) + most;

const described = (holder) => {
  if (holder.pid === undefined) return "a record that cannot be read";
  const minutes = Math.round((Date.now() - Date.parse(holder.since)) / 60_000);
  const since = new Date(holder.since).toLocaleTimeString();
  const workers = holder.workers ? ` with ${holder.workers} workers` : "";
  return `pid ${holder.pid}, in ${holder.checkout}, running "playwright ${holder.run}"${workers}, since ${since} (${minutes} min)`;
};

// The holder's record is whole before it has the lock's name: no run reads half a record.
function claim(me) {
  const draft = `${LOCK}.${process.pid}`;
  writeFileSync(draft, JSON.stringify(me));
  try {
    linkSync(draft, LOCK);
    return true;
  } catch (error) {
    if (error.code === "EEXIST") return false;
    throw error;
  } finally {
    unlinkSync(draft);
  }
}

// A ticket is whole before it has its name in the line: no run reads half a ticket.
function joinLine(me) {
  mkdirSync(LINE, { recursive: true });
  const ticket = join(LINE, `${String(Date.parse(me.since)).padStart(15, "0")}-${me.pid}.json`);
  writeFileSync(`${ticket}.draft`, JSON.stringify(me));
  renameSync(`${ticket}.draft`, ticket);
  return ticket;
}

// The live tickets, the oldest first. A ticket is removed when its process is gone, its pid now belongs to another
// process, or it is stale; so is a half-written ticket that is stale. The run's own ticket stays, whatever ps says.
function line({ mine, staleMs = STALE_MS } = {}) {
  const names = unlessGone(() => readdirSync(LINE)) ?? [];
  return names.sort().flatMap((name) => {
    const path = join(LINE, name);
    const touched = unlessGone(() => statSync(path).mtimeMs);
    if (touched === undefined) return [];
    const whole = name.endsWith(".json");
    const waiter = whole && recordAt(path);
    const stale = Date.now() - touched >= staleMs;
    if (waiter && (path === mine || (!stale && alive(waiter)))) return [{ path, waiter }];
    if (whole || stale) unlessGone(() => unlinkSync(path));
    return [];
  });
}

// Two waiting runs can both see the dead holder. Only one at a time may remove it, and only while it is still the
// dead one: else one run could remove the turn the other has just taken.
export function takeOver(dead) {
  try {
    writeFileSync(GUARD, String(process.pid), { flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    // A run that died between these lines left the guard; it holds the guard for less than a second.
    if (Date.now() - (unlessGone(() => statSync(GUARD).mtimeMs) ?? Date.now()) > 10_000) unlessGone(() => unlinkSync(GUARD));
    return false;
  }
  try {
    if (sameRun(holderNow(), dead)) unlinkSync(LOCK);
    return true;
  } finally {
    unlessGone(() => unlinkSync(GUARD));
  }
}

export async function takeTurn({ say = console.log, workers = undefined, capMs = CAP_MS, graceMs = GRACE_MS, staleMs = STALE_MS } = {}) {
  if (process.env.CI || process.env.BROWSER_RUN_LOCK === "off") return () => {};
  mkdirSync(dirname(LOCK), { recursive: true });
  const me = {
    pid: process.pid,
    started: startOf(process.pid),
    since: new Date().toISOString(),
    checkout: process.cwd(),
    run: process.argv.slice(2).join(" "),
    workers,
  };
  let ticket = joinLine(me);
  const leaveLine = () => unlessGone(() => unlinkSync(ticket));
  process.once("exit", leaveLine);
  let saidAt = 0;
  let saidOf;
  for (;;) {
    unlessGone(() => utimesSync(ticket, new Date(), new Date()));
    const waiting = line({ mine: ticket, staleMs });
    const place = waiting.findIndex((one) => one.path === ticket) + 1;
    // Someone removed this run's ticket (the folder was cleared): it joins the line again, at its end.
    if (place === 0) ticket = joinLine({ ...me, since: new Date().toISOString() });
    else if (place === 1 && claim({ ...me, endsBy: new Date(Date.now() + capMs + 2 * graceMs).toISOString() })) break;
    const holder = holderNow();
    if (holder && !alive(holder)) {
      say(`The browser run that held this computer's turn has ended without giving it back (${described(holder)}). This run takes it.`);
      if (takeOver(holder)) continue;
    } else if (holder && Date.now() > endOf(holder, capMs + 2 * graceMs)) {
      say(
        `The browser run that holds this computer's turn is past the time it would have ended by (${described(holder)}). It is stopped or hung. This run takes the turn.`,
      );
      if (takeOver(holder)) continue;
    }
    // The run it waits for: the holder, or with no holder, the run with the oldest ticket. Said again when that changes.
    const first = place > 1 ? waiting[0].waiter : undefined;
    const waitsFor = holder ?? first;
    if (waitsFor && (!sameRun(saidOf, waitsFor) || Date.now() - saidAt >= SAY_EVERY_MS)) {
      const ahead = place > 1 ? `, after ${place - 1} more that came before it` : "";
      say(
        holder
          ? `Another browser run holds this computer's turn: ${described(holder)}. This run waits${ahead}. The lock: ${LOCK}`
          : `No run holds this computer's turn. This run waits behind ${described(first)}, which came first. The lock: ${LOCK}`,
      );
      saidAt = Date.now();
      saidOf = waitsFor;
    }
    await sleep(LOOK_EVERY_MS);
  }
  leaveLine();
  process.removeListener("exit", leaveLine);
  const giveBack = () => {
    clearTimeout(cap);
    if (sameRun(holderNow(), me)) unlessGone(() => unlinkSync(LOCK));
  };
  const cap = setTimeout(() => {
    say(
      `This run has held this computer's turn for ${Math.round(capMs / 60_000)} min, the most one run may. It stops now, and gives the turn back.`,
    );
    setTimeout(() => process.exit(1), graceMs).unref();
    process.kill(process.pid, "SIGINT");
  }, capMs);
  cap.unref();
  process.once("exit", giveBack);
  return giveBack;
}

// Playwright's global setup: what it returns, Playwright calls at the end of the run.
export default (config) => takeTurn({ workers: config?.workers });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const holder = holderNow();
  if (holder) console.log(described(holder));
  for (const { waiter } of line()) console.log(`waits: ${described(waiter)}`);
}
