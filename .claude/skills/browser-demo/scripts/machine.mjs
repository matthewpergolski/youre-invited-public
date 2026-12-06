// The facts of this machine that the skill's rules (lib.mjs) are given: where the skill is, what a folder can
// load, what is on the PATH. Kept apart from the rules so the rules can be tested with made-up machines.
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findChrome, findLibrary, freeSlot, insideRepo, NODE_NEED, nodeOk, hubCache, modelFolders, profileFolder, soundFile, soundFolder, stale, stayAddress, voiceArgs, voiceFor, voiceRequest, voiceServer, wavMs } from "./lib.mjs";

// The skill's own folder. Nothing outside it is read, so the folder can be copied into any repo.
export const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export function resolveFrom(folder, name) {
  try {
    return createRequire(join(folder, "package.json")).resolve(name);
  } catch {
    return null;
  }
}

export function which(name) {
  const done = spawnSync(process.platform === "win32" ? "where" : "which", [name], { encoding: "utf8" });
  return done.status === 0 ? done.stdout.split("\n")[0].trim() || null : null;
}

export function ffmpegVersion() {
  const done = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  return done.status === 0 ? (/ffmpeg version (\S+)/.exec(done.stdout) || [])[1] || "found" : null;
}

// The browser library is looked for in the skill's folder, then in the folder the command runs from.
export const library = () => findLibrary([SKILL, process.cwd()], resolveFrom);
export const chrome = () => findChrome({ env: process.env, platform: process.platform, exists: existsSync, which });

// What the library found asks of Node, word for word from the package file it sits in. A library says this
// itself, so a newer or an older one is judged by its own rule.
function nodeNeededBy(found) {
  for (let folder = dirname(found); folder !== dirname(folder); folder = dirname(folder)) {
    try {
      const pack = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));
      if (/^puppeteer/.test(pack.name || "")) return pack.engines?.node || "";
    } catch {
      // no package file in this folder: look one up
    }
  }
  return NODE_NEED;
}

// Everything the setup check reports, in the form `verdict()` takes.
export function machine() {
  const ffmpeg = ffmpegVersion();
  const lib = library();
  const need = lib.ok ? nodeNeededBy(lib.found) : NODE_NEED;
  const fits = nodeOk(process.version, need);
  const asks = need ? `the browser library asks for "${need}"` : "the browser library names no Node";
  return {
    node:
      fits === false
        ? { ok: false, how: `This is Node ${process.version}, and ${asks}. Install a Node that fits.` }
        : { ok: true, found: fits === null ? `${process.version} (${asks}; this check cannot read that form, so see for yourself)` : `${process.version} (${asks})` },
    library: lib,
    chrome: chrome(),
    ffmpeg: ffmpeg ? { ok: true, found: ffmpeg } : { ok: false, how: "Install ffmpeg (on a Mac: `brew install ffmpeg`). It is needed only to record." },
    voice: voice(),
  };
}

// The browser library, loaded. A demo cannot start without it and without a Chrome; each says how to get it.
export async function tools() {
  const lib = library();
  if (!lib.ok) throw new Error(`The demo cannot start: the browser library is missing. ${lib.how}`);
  const program = chrome();
  if (!program.ok) throw new Error(`The demo cannot start: no Chrome. ${program.how}`);
  const loaded = await import(pathToFileURL(lib.found).href);
  return { puppeteer: loaded.launch ? loaded : loaded.default, chrome: program.found };
}

// Several sessions at once: each holds a place (0, 1, 2, ...) while it runs, so that its window lies beside the
// others and not on them. A place is a small file with the session's process number; the place of a session
// that is gone is free again.
export function claimSlot(folder = join(tmpdir(), "browser-demo-sessions")) {
  mkdirSync(folder, { recursive: true });
  const alive = (pid) => {
    try {
      process.kill(pid, 0);
      return true;
    } catch (error) {
      return error.code === "EPERM";
    }
  };
  for (let tries = 0; tries < 50; tries++) {
    const taken = [];
    for (const name of readdirSync(folder)) {
      const slot = Number.parseInt(name, 10);
      const pid = Number.parseInt(readFileSync(join(folder, name), "utf8"), 10);
      if (Number.isInteger(slot) && alive(pid)) taken.push(slot);
      else rmSync(join(folder, name), { force: true });
    }
    const slot = freeSlot(taken);
    const file = join(folder, `${slot}.pid`);
    try {
      writeFileSync(file, String(process.pid), { flag: "wx" }); // fails when another session took it this instant
      return { slot, release: () => rmSync(file, { force: true }) };
    } catch {
      // taken between the look and the write: look again
    }
  }
  return { slot: 0, release: () => {} };
}

// The Chrome that keeps sign-ins: the demo's own, with its own profile in the home folder. Never the user's
// everyday Chrome. This program drives it through a pipe that only this program holds: there is no port that
// another program on this machine could join to read a signed-in page. So every signed-in session of one
// script shares this one Chrome, a window each, and a second script must wait until the first has ended.
let kept = null; // a promise of the one that is shared now: { browser, users, folder, chrome, reopen, fresh, opening, promise }

// The folder as the machine really has it: a link in its path is followed, so that a link cannot lead a
// profile into a repo unseen.
function real(folder) {
  let rest = [];
  for (let here = resolve(folder); ; here = dirname(here)) {
    if (existsSync(here)) return join(realpathSync(here), ...rest);
    rest = [here.slice(dirname(here).length + 1), ...rest];
    if (here === dirname(here)) return folder;
  }
}

// One session's hold on the kept Chrome: { browser, shared, done }. `done(address)` ends the hold, once: a
// second call does nothing, so one session cannot end the Chrome under another. The last holder closes it.
export async function keptChrome({ headed = true } = {}) {
  // Decided in one go, with no wait in between: two sessions that ask at the same instant must not both start one.
  const joining = Boolean(kept);
  const promise = kept || begin(headed);
  const mine = await promise;
  if (joining) {
    if (!mine.browser.connected) {
      // It ended by itself in the meantime: start again.
      if (kept === promise) kept = null;
      return keptChrome({ headed });
    }
    mine.users += 1;
  }
  let left = false;
  const done = async (address = null) => {
    if (left) return;
    left = true;
    const stay = stayAddress(address);
    if (stay) mine.reopen.push(stay);
    mine.users -= 1;
    if (mine.users > 0) return;
    if (kept === mine.promise) kept = null;
    if (mine.browser.connected) await mine.browser.close();
    // A window that was asked to stay: a plain Chrome on the same profile, with nothing that drives it.
    if (mine.reopen.length) spawn(mine.chrome, [`--user-data-dir=${mine.folder}`, "--no-first-run", "--no-default-browser-check", ...new Set(mine.reopen)], { detached: true, stdio: "ignore" }).unref();
  };
  return { browser: mine.browser, shared: mine, done };
}

// Start the kept Chrome, once for all who ask at the same instant.
function begin(headed) {
  const start = async () => {
    const folder = real(profileFolder({ home: homedir(), env: process.env }));
    const repo = insideRepo(folder, existsSync);
    if (repo) throw new Error(`The profile that keeps sign-ins would be inside the repo ${repo}. It must be outside every repo: set BROWSER_DEMO_HOME to a folder in your home folder.`);
    mkdirSync(folder, { recursive: true });
    const { puppeteer, chrome: program } = await tools();
    let browser;
    try {
      browser = await puppeteer.launch({ executablePath: program, headless: !headed, pipe: true, userDataDir: folder, defaultViewport: null, args: ["--no-first-run", "--no-default-browser-check"] });
    } catch (error) {
      throw new Error(`The demo's own Chrome did not start. It may still be open from an earlier demo, or another demo is using it: close its windows, then run again. (${String(error.message).split("\n")[0]})`);
    }
    const one = { browser, users: 1, folder, chrome: program, reopen: [], fresh: true, opening: Promise.resolve(), promise: null };
    // A Chrome that ends by itself (the user closed it) is no longer the one to share: the next session starts a new one.
    browser.once("disconnected", () => {
      if (kept === one.promise) kept = null;
    });
    return one;
  };
  const promise = start();
  kept = promise;
  promise.then(
    (one) => {
      one.promise = promise;
    },
    () => {
      if (kept === promise) kept = null;
    },
  );
  return promise;
}

// ---- Narration ----

// The voice this machine has for narration. BROWSER_DEMO_VOICE=say asks for the Mac's own voice where Chatterbox
// would be used (a quick check, or a machine where the model must not be fetched).
// Where the speech package's own environment is: beside the kept sounds, not in the skill's folder inside a repo.
export const voiceEnv = () => join(dirname(soundFolder({ home: homedir(), env: process.env })), "voice-env");

// The models of the voice and their fixed revisions: one list, which the runner (voice/speak.py) reads too.
export const voiceModels = () => JSON.parse(readFileSync(join(SKILL, "voice", "models.json"), "utf8"));

// Is Chatterbox downloaded? The speech package's environment is there, and each model at its fixed revision.
export function voiceReady() {
  const models = modelFolders(hubCache({ env: process.env, home: homedir() }), voiceModels().revisions);
  return { env: existsSync(join(voiceEnv(), "bin", "python")), models: models.every((folder) => existsSync(folder)), folders: models };
}

export function voice() {
  const ready = voiceReady();
  const found = voiceFor({ platform: process.platform, arch: process.arch, uv: which("uv"), say: which("say"), ready: ready.env && ready.models });
  if (found.ok && process.env.BROWSER_DEMO_VOICE === "say" && which("say")) return { ok: true, voice: "say", found: "the Mac's own voice (`say`), as BROWSER_DEMO_VOICE asks" };
  return found;
}

// The programs this one started for a voice or a sound. None is left running when this program ends.
const children = new Set();
process.on("exit", () => {
  for (const child of children) child.kill();
});

// The folder of kept sounds, made for its owner only. Old sounds are cleared out once in each run.
let cleared = false;
function sounds() {
  const folder = soundFolder({ home: homedir(), env: process.env });
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  chmodSync(folder, 0o700);
  if (!cleared) {
    cleared = true;
    // Another demo may clear the folder at the same moment: a file that is gone is not a fault.
    const files = readdirSync(folder).flatMap((name) => {
      try {
        return [{ name, used: statSync(join(folder, name)).mtimeMs }];
      } catch {
        return [];
      }
    });
    for (const name of stale(files, Date.now())) rmSync(join(folder, name), { force: true });
  }
  return folder;
}

// Chatterbox, loaded once and kept for as long as a demo speaks. It reads one request for each line and answers
// with one line that carries the request's number. Its end, for any reason, fails what is still waiting.
let loaded = null;
function chatterbox() {
  if (loaded) return loaded;
  const { command, args } = voiceServer(join(SKILL, "voice"));
  // Nothing is fetched while a demo runs: not a package (`--offline`), and not a model.
  const env = { ...process.env, UV_PROJECT_ENVIRONMENT: voiceEnv(), HF_HUB_OFFLINE: "1" };
  const one = { child: spawn(command, args, { stdio: ["pipe", "pipe", "pipe"], env }), waiting: new Map(), next: 1, said: "", gone: false };
  children.add(one.child);
  // While an answer is waited for, the voice keeps this program alive. Between captions it does not: a script
  // that forgets to close a demo still ends.
  const pipes = () => [one.child.stdin, one.child.stdout, one.child.stderr];
  one.hold = () => {
    const busy = one.waiting.size > 0 && !one.gone;
    one.child[busy ? "ref" : "unref"]();
    for (const pipe of pipes()) pipe[busy ? "ref" : "unref"]?.();
  };
  const fail = (how) => {
    one.gone = true;
    if (loaded === one) loaded = null;
    children.delete(one.child);
    const waiting = [...one.waiting.values()];
    one.waiting.clear();
    for (const turn of waiting) turn({ ok: false, how });
  };
  let rest = "";
  one.child.stdout.on("data", (chunk) => {
    rest += chunk;
    for (let end = rest.indexOf("\n"); end !== -1; end = rest.indexOf("\n")) {
      const line = rest.slice(0, end);
      rest = rest.slice(end + 1);
      let answer;
      try {
        answer = JSON.parse(line);
      } catch {
        continue; // a line that is not an answer
      }
      // The first line says that the model is loaded ("ready"); every other answer names its request.
      const key = answer && typeof answer === "object" ? ("ready" in answer ? "ready" : answer.id) : undefined;
      const turn = one.waiting.get(key);
      if (!turn) continue; // not an answer to anything that waits
      one.waiting.delete(key);
      turn(answer);
      one.hold();
    }
  });
  one.child.stderr.on("data", (chunk) => {
    one.said = (one.said + chunk).slice(-2000);
  });
  one.child.stdin.on("error", () => {});
  one.child.on("error", (error) => fail(error.message));
  one.child.on("close", () => fail((one.said.trim().split("\n").pop() || "the voice's program ended").slice(0, 300)));
  // Its first line says that the model is loaded.
  one.ready = new Promise((resolve_) => one.waiting.set("ready", resolve_));
  one.hold();
  loaded = one;
  return one;
}

async function askChatterbox(file, text) {
  const one = chatterbox();
  const first = await one.ready;
  if (!first.ok) return first;
  if (one.gone) return { ok: false, how: "the voice's program ended" };
  return new Promise((resolve_) => {
    const id = one.next++;
    one.waiting.set(id, resolve_);
    one.hold();
    one.child.stdin.write(voiceRequest(id, file, text));
  });
}

// End the loaded voice. A demo that spoke calls this when it closes and no other demo still speaks.
export function quiet() {
  const one = loaded;
  loaded = null;
  if (!one) return;
  one.child.stdin.end();
  one.child.kill();
}

// The Mac's own voice, once for one sound. { ok } or { ok: false, how }.
function askSay(file, text) {
  const { command, args } = voiceArgs(file);
  return new Promise((resolve_) => {
    let said = "";
    let child;
    try {
      child = spawn(command, args, { stdio: ["pipe", "ignore", "pipe"] });
    } catch (error) {
      resolve_({ ok: false, how: error.message });
      return;
    }
    children.add(child);
    child.stderr.on("data", (chunk) => {
      said = (said + chunk).slice(-2000);
    });
    child.on("error", (error) => resolve_({ ok: false, how: error.message }));
    child.on("close", (code) => {
      children.delete(child);
      resolve_(code === 0 ? { ok: true } : { ok: false, how: (said.trim().split("\n").pop() || "the voice's program failed").slice(0, 300) });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(text);
  });
}

// The sound of these words in this voice: made once, then kept. The words go to the voice's program as its
// input. It writes a file of its own first; only a whole sound takes the kept name, in one step, so a run that
// is cut short, or two demos that make the same sound at once, never leave half a sound to be used.
// { ok, file, ms } or { ok: false, how }.
// With `keep: false` the sound is made now and not kept: that is how a demo learns, before it starts, that its
// voice can speak today. A kept sound would only show that it could speak once.
export async function speak(text, name, { keep = true } = {}) {
  let folder;
  try {
    folder = sounds();
  } catch (error) {
    return { ok: false, how: `the folder for kept sounds could not be made (${error.message})` };
  }
  const file = soundFile(folder, name, text);
  const kept = keep && existsSync(file) ? wavMs(readFileSync(file)) : null;
  if (kept) {
    chmodSync(file, 0o600); // its owner's only, also when someone changed that
    utimesSync(file, new Date(), new Date()); // it was used: it is kept longer
    return { ok: true, file, ms: kept };
  }
  const part = join(folder, `${basename(file, ".wav")}.${process.pid}.${Date.now()}.part.wav`);
  const done = await (name === "say" ? askSay(part, text) : askChatterbox(part, text));
  const ms = done.ok && existsSync(part) ? wavMs(readFileSync(part)) : null;
  if (!ms) {
    rmSync(part, { force: true });
    return { ok: false, how: done.ok ? "the voice's program made a file that is not a whole sound" : done.how };
  }
  if (!keep) {
    rmSync(part, { force: true });
    return { ok: true, file: null, ms };
  }
  chmodSync(part, 0o600);
  renameSync(part, file);
  return { ok: true, file, ms };
}

// Play a sound through the machine's speakers. null where there is no player (the sound is still in a recording).
export function play(file) {
  const player = which("afplay");
  if (!player) return null;
  const child = spawn(player, [file], { stdio: "ignore" });
  children.add(child);
  child.on("close", () => children.delete(child));
  child.on("error", () => children.delete(child));
  return child;
}

