// The rules of the browser-demo skill that need no browser: what a machine must have, where Chrome is,
// how long a caption stays, and how a recording becomes an .mp4. Everything here takes the machine's facts
// as arguments, so `lib.test.mjs` can test it with made-up machines.

import { createHash } from "node:crypto";
import { basename, dirname, join } from "node:path";

// What the browser library named in this skill's package.json asks of Node. The check asks the library it
// finds; this is only for when none is found. A test fails if the named library changes and this does not.
export const NODE_NEED = ">=22.12.0";

export const SIZES = { phone: [390, 844], desktop: [1280, 760] };

// The size of the page a demo shows. The skill's own default is a desktop. A project whose pages are for
// phones first names "phone" as its `standard`, in the one place where it wraps this skill.
export function sizeOf(name, standard = "desktop") {
  return SIZES[name] || SIZES[standard] || SIZES.desktop;
}

// The caption has a strip of its own under the page, so it never lies on what it speaks of. A narrow window
// breaks a caption into more lines, so its strip is taller.
export function chin(width) {
  return width < 600 ? 104 : 64;
}

// The window for a page of this size: taller by the strip, so the page keeps the height that was asked for.
export function frame(width, height) {
  return { width, height: height + chin(width), chin: chin(width), page: height };
}

// One part of a request, such as ">=22.12.0", "^22", "22.x", or "<23": true, false, or null when it cannot be read.
function meets(have, part) {
  const found = /^(>=|<=|>|<|=|\^|~)?v?(\d+|x|\*)(?:\.(\d+|x|\*))?(?:\.(\d+|x|\*))?$/i.exec(part);
  if (!found) return null;
  const sign = found[1] || "=";
  const given = found.slice(2, 5).map((n) => (n === undefined || /^[x*]$/i.test(n) ? null : Number(n)));
  if (given[0] === null) return true; // "*" or "x": any Node
  const depth = given.includes(null) ? given.indexOf(null) : 3; // how many numbers were given
  const low = given.map((n) => n ?? 0);
  // Compare the first `count` numbers of the Node in hand with the request: -1, 0, or 1.
  const against = (want, count) => {
    for (let i = 0; i < count; i++) if (have[i] !== want[i]) return have[i] > want[i] ? 1 : -1;
    return 0;
  };
  if (sign === ">=") return against(low, 3) >= 0;
  if (sign === "<") return against(low, 3) < 0;
  if (sign === ">") return against(low, depth) > 0; // ">22" means 23 and up
  if (sign === "<=") return against(low, depth) <= 0; // "<=22" takes every 22
  if (sign === "=") return against(low, depth) === 0; // "22" or "22.x" takes every 22
  // "^22.12.0": from there up to the next first number. "~22.12.0": up to the next second number.
  const same = sign === "^" ? (low[0] > 0 ? 1 : 2) : Math.max(1, Math.min(depth, 2));
  return against(low, 3) >= 0 && against(low, same) === 0;
}

// Will this Node do for a library that asks for `need` (the "engines" line of its package file)?
// true or false; null when the request is in a form this check cannot read, so that nothing is guessed.
export function nodeOk(version, need = NODE_NEED) {
  const found = /^v?(\d+)\.(\d+)\.(\d+)(-.*)?$/.exec(version);
  if (!found || found[4]) return false; // not a version, or one that is not finished ("-pre", a nightly)
  const have = found.slice(1, 4).map(Number);
  const request = (need || "").trim().replace(/(>=|<=|>|<|=|\^|~)\s+/g, "$1");
  if (!request) return true;
  let unread = false;
  for (const choice of request.split("||")) {
    const parts = choice.trim().split(/\s+/).filter(Boolean).map((part) => meets(have, part));
    if (parts.includes(null)) unread = true;
    else if (parts.every(Boolean)) return true;
  }
  return unread ? null : false;
}

// Where a Chrome or a Chromium usually is. On Linux it is found by its name on the PATH instead.
const CHROME_PLACES = {
  darwin: [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
  ],
  linux: ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"],
  win32: [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ],
};
const CHROME_NAMES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];

// `exists(path)` says whether a file is there; `which(name)` gives a program's path from the PATH, or null.
export function findChrome({ env, platform, exists, which }) {
  if (env.CHROME_PATH) {
    if (exists(env.CHROME_PATH)) return { ok: true, found: env.CHROME_PATH };
    // A setting that points at nothing is a fault to fix, not a reason to start some other browser.
    return { ok: false, how: `CHROME_PATH points at ${env.CHROME_PATH}, and nothing is there. Correct it, or unset it.` };
  }
  const place = (CHROME_PLACES[platform] || []).find((path) => exists(path));
  if (place) return { ok: true, found: place };
  for (const name of CHROME_NAMES) {
    const path = which(name);
    if (path) return { ok: true, found: path };
  }
  return { ok: false, how: "Install Google Chrome, or set CHROME_PATH to a Chrome or Chromium program." };
}

// `resolve(folder, name)` gives the path of a package as seen from a folder, or null.
// The skill's own folder is tried first, then the others (the folder the command runs from).
export function findLibrary(folders, resolve) {
  for (const folder of folders) {
    for (const name of ["puppeteer-core", "puppeteer"]) {
      const found = resolve(folder, name);
      if (found) return { ok: true, found };
    }
  }
  return { ok: false, how: `Run \`npm install\` in ${folders[0]} (it names puppeteer-core), or run this from a folder that has puppeteer-core.` };
}

const NEEDS = [
  ["node", "Node", true],
  ["library", "The browser library", true],
  ["chrome", "Chrome", true],
  ["ffmpeg", "ffmpeg (only to record)", false],
];

// `found` has one entry for each need: { ok, found } or { ok: false, how }.
export function verdict(found) {
  const lines = NEEDS.map(([key, name]) => (found[key].ok ? `ok       ${name}: ${found[key].found}` : `MISSING  ${name}. ${found[key].how}`));
  const live = NEEDS.every(([key, , needed]) => !needed || found[key].ok);
  const record = live && found.ffmpeg.ok;
  // A voice is asked about only by a machine that looked for one. It is never a failure: narration is an extra.
  // `offer`: Chatterbox could run here and is not downloaded. The Mac's own voice is not what was asked for.
  const voice = found.voice;
  if (voice) lines.push(voice.offer ? `MISSING  Chatterbox, for narration. In its place: ${voice.found}` : voice.ok ? `ok       a voice for narration: ${voice.found}` : `MISSING  a voice for narration. ${voice.how}`);
  const spoken = voice ? (live && voice.ok && !voice.offer ? " Narration works." : " Narration does not work yet.") : "";
  lines.push(`${live ? "A live demo works." : "A live demo does not work yet."} ${record ? "A recording works." : "A recording does not work yet."}${spoken}`);
  // Only a live demo that cannot run is a failure: a machine may never need to record.
  return { live, record, code: live ? 0 : 1, lines };
}

// One recording, from start to the .mp4. Its parts are given, so this can be tested with made-up ones:
//   start()              begins the capture; gives { raw, stop } (the raw file, and how to stop)
//   convert(raw, target) makes the .mp4; gives null, or what went wrong
//   isEmpty(raw)         says whether the capture holds nothing (a demo that ended as the recording began)
//   removeRaw(raw), removeTarget(target)
export function makeRecorder({ target, start, convert, isEmpty, removeRaw, removeTarget }) {
  let live = null;
  let state = "new"; // new, recording, finished
  return {
    get started() {
      return state !== "new";
    },
    async begin() {
      if (state !== "new") return; // once: a second start would write over the first recording
      live = await start();
      state = "recording";
    },
    // Gives the .mp4's path, or null when there was nothing to end.
    async end() {
      if (state !== "recording") return null;
      state = "finished";
      await live.stop();
      if (isEmpty(live.raw)) {
        // Nothing to keep and nothing to convert.
        removeRaw(live.raw);
        throw new Error("Nothing was recorded: the demo ended as the recording began. No file was made.");
      }
      const problem = convert(live.raw, target);
      if (problem) {
        // The raw recording is all there is of this run: keep it. A half-made .mp4 would pass for a good one.
        removeTarget(target);
        throw new Error(`The recording could not be made into an .mp4: ${problem} The raw recording is kept at ${live.raw}`);
      }
      removeRaw(live.raw);
      return target;
    },
  };
}

// The end of a demo: end the recording, close the browser, and say what went wrong. Both steps are always
// tried. It never throws: it runs in a script's `finally`, where a throw would hide the error that led there.
export async function wrapUp({ recorder, closeBrowser, wanted }) {
  const problems = [];
  let recording = null;
  try {
    recording = await recorder.end();
  } catch (err) {
    problems.push(err.message);
  }
  try {
    await closeBrowser();
  } catch (err) {
    problems.push(`Chrome did not close: ${err.message}`);
  }
  if (wanted && !recorder.started) problems.push("A recording was asked for, but startRecording() was never called (or the demo stopped before it). No file was made.");
  return { recording, problems };
}

// --speed=2 plays twice as fast, --speed=0.5 at half speed.
export function speedFrom(argv) {
  const arg = argv.find((one) => one.startsWith("--speed="));
  const speed = arg ? Number(arg.split("=")[1]) : 1;
  return speed > 0 ? Math.max(0.1, speed) : 1;
}

// How long a caption stays before anything else happens: long enough to read it at a teacher's pace.
export function readTime(text, speed) {
  return Math.max(2400, text.length * 70) / speed;
}

// One step of a demo is three waits, in this order. `settle`: at most this long for the page to come to rest.
// `read`: the caption alone, to be read. `look`: the ring is on the thing; time to look at it, and `hold` more
// when the step asks for it. Speed shortens the reading and the looking, not the wait for the page.
export const PACE = { settle: 2500, look: 1500 };

export function pace(text, { speed = 1, target = false, hold = 0 } = {}) {
  return { settle: PACE.settle, read: readTime(text, speed), look: ((target ? PACE.look : 0) + hold) / speed };
}

// Which of the things on a page a caption means, when it is named by its words. `found` is every thing whose
// text holds the words, in the order of the page: [{ text, visible }]. The answer is the place in that list of
// the one that is seen and holds the least other text; of equals, the first. -1 when there is none.
// (It names nothing outside itself: the helper gives its text to the page, where the things are.)
export function pick(wanted, found) {
  const plain = (words) => String(words ?? "").toLowerCase().replace(/\s+/g, " ").trim();
  const words = plain(wanted);
  if (!words) return -1;
  let best = -1;
  found.forEach((one, index) => {
    if (!one.visible || !plain(one.text).includes(words)) return;
    if (best === -1 || plain(one.text).length < plain(found[best].text).length) best = index;
  });
  return best;
}

// Several sessions at once: each takes the first place that no other session holds.
export function freeSlot(taken) {
  let slot = 0;
  while (taken.includes(slot)) slot++;
  return slot;
}

// Where the window of the session in this place goes: side by side, then a second row. When the screen has no
// room for one more whole window, the rest step down and to the right, each with a corner of its own in sight.
export function place(slot, { width, height }, screen = { width: 1440, height: 900 }) {
  const [left, top, gap] = [20, 40, 12];
  const cols = Math.max(1, Math.floor((screen.width - left) / (width + gap)));
  const rows = Math.max(1, Math.floor((screen.height - top) / (height + gap)));
  if (slot < cols * rows) return [left + (slot % cols) * (width + gap), top + Math.floor(slot / cols) * (height + gap)];
  const step = ((slot - cols * rows) % 8) + 1;
  return [left + step * 48, top + step * 48];
}

// The profile that keeps sign-ins from one demo to the next. It is in the home folder (or where
// BROWSER_DEMO_HOME says), and never in a repo: it holds what a browser holds about its user.
export function profileFolder({ home, env }) {
  return join(env.BROWSER_DEMO_HOME || join(home, ".browser-demo"), "profile");
}

// The repo that this folder is in, or null. A profile inside a repo could be committed, copied, or published.
export function insideRepo(folder, exists) {
  for (let here = folder; ; here = dirname(here)) {
    if (exists(join(here, ".git"))) return here;
    if (here === dirname(here)) return null;
  }
}

// Where a window that is to stay open is opened again: the front page of the site it was on. The rest of an
// address can hold a code or a token, and this goes on a command line, which other accounts on a machine can
// often read. null for a page that is not on a site.
export function stayAddress(url) {
  try {
    const { protocol, origin } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? `${origin}/` : null;
  } catch {
    return null;
  }
}

// A window that is signed in shows what its user would see. It is recorded only when that is asked for by name.
export function mayRecord({ record, signedIn, allow }) {
  return !record || !signedIn || Boolean(allow);
}

// A project names the addresses that must not be in a recording (one that holds a secret code, for example).
export function refuses(url, pattern) {
  return pattern ? pattern.test(url) : false;
}

// ---- Narration: a demo that speaks its captions. ----

// Which voice this machine has. Chatterbox runs on a Mac with Apple's own chip, through uv, once it is
// downloaded (`ready`); any Mac has `say`. Where Chatterbox could run and is not downloaded, the Mac's own voice
// speaks and `offer` says that the set-up can be offered to the user. A demo never downloads anything itself.
export function voiceFor({ platform, arch, uv, say, ready }) {
  const could = platform === "darwin" && arch === "arm64" && Boolean(uv);
  if (could && ready !== false) return { ok: true, voice: "chatterbox", found: "Chatterbox, on this machine: downloaded and ready" };
  if (platform === "darwin" && say) {
    if (could) return { ok: true, voice: "say", offer: true, found: "the Mac's own voice (`say`). Chatterbox is not downloaded: `node <skill>/scripts/voice-setup.mjs` says what it needs and, after a yes, gets it" };
    return { ok: true, voice: "say", found: "the Mac's own voice (`say`); Chatterbox needs a Mac with Apple's own chip, and uv" };
  }
  return { ok: false, how: "No voice for narration on this machine: Chatterbox needs a Mac with Apple's own chip and uv (https://docs.astral.sh/uv/), and `say` is part of a Mac only." };
}

// Where Hugging Face keeps what it downloaded, as its own settings say.
export function hubCache({ env, home }) {
  return env.HF_HUB_CACHE || (env.HF_HOME ? join(env.HF_HOME, "hub") : join(home, ".cache", "huggingface", "hub"));
}

// The folder of each model at its fixed revision. A model is downloaded when its folder is there.
export function modelFolders(cache, revisions) {
  return Object.entries(revisions).map(([repo, revision]) => join(cache, `models--${repo.replace("/", "--")}`, "snapshots", revision));
}

// Where the sound of a caption is kept: under its own words and the voice, so the same words are made once.
// The name is a number made from the words, not the words: a folder listing says nothing of what was said.
export function soundFile(folder, voice, text) {
  return join(folder, `${createHash("sha256").update(`${voice}\n${text}`).digest("hex").slice(0, 24)}.wav`);
}

// Where kept sounds are: in the demo's own folder in the home folder (or where BROWSER_DEMO_HOME says). A
// sound holds what its caption said, so the folder is made for its owner only, not in a place all accounts share.
export function soundFolder({ home, env }) {
  return join(env.BROWSER_DEMO_HOME || join(home, ".browser-demo"), "sounds");
}

// Which kept sounds to remove: one that was not used for thirty days, and a half-made one (".part.wav") that
// is more than a day old, whose maker is gone. `files` is [{ name, used }], with `used` in milliseconds.
export function stale(files, now) {
  const day = 24 * 60 * 60 * 1000;
  return files.filter(({ name, used }) => name.endsWith(".wav") && now - used > (name.endsWith(".part.wav") ? day : 30 * day)).map(({ name }) => name);
}

// The Mac's own voice: started once for each sound. It is not given the words: they go to the program as its
// input, because a command line can be read by other accounts on a machine.
export function voiceArgs(file) {
  return { command: "say", args: ["-o", file, "--data-format=LEI16@22050"] };
}

// Chatterbox: started once for a demo, and it stays loaded, so a caption takes about a second to make and not
// five. `voiceFolder` is the skill's own `voice` folder, a small project whose lock file fixes the version of
// the speech package and of every package under it. `--frozen` uses that lock as it is; `--offline` fetches
// nothing; `--no-sync` installs nothing. The models' revisions are fixed in `voice/models.json`. Only the set-up downloads, after a yes.
export function voiceServer(voiceFolder) {
  return { command: "uv", args: ["run", "--quiet", "--frozen", "--offline", "--no-sync", "--project", voiceFolder, "python", join(voiceFolder, "speak.py"), "--serve"] };
}

// One request to the loaded voice: a line on its input, with the words and where the sound goes.
// It has a number, and its answer carries the same one.
export function voiceRequest(id, file, text) {
  return `${JSON.stringify({ id, text, output_path: dirname(file), file_prefix: basename(file, ".wav") })}\n`;
}

// How long a sound file (.wav) plays, in milliseconds, read from the file itself. null when it is not a whole
// one: a file that says it holds more sound than is there was cut off while it was written. A length written
// as 0 or as all ones means "not known when the writing began": then the bytes that are there count.
export function wavMs(file) {
  if (file.length < 12 || file.toString("latin1", 0, 4) !== "RIFF" || file.toString("latin1", 8, 12) !== "WAVE") return null;
  let rate = null;
  for (let at = 12; at + 8 <= file.length; ) {
    const [id, size] = [file.toString("latin1", at, at + 4), file.readUInt32LE(at + 4)];
    if (id === "fmt " && at + 20 <= file.length) rate = file.readUInt32LE(at + 16); // bytes of sound in a second
    if (id === "data") {
      const there = file.length - at - 8;
      const open = size === 0 || size === 0xffffffff;
      if (!rate || there <= 0 || (!open && size > there)) return null;
      return Math.round(((open ? there : size) / rate) * 1000) || null;
    }
    at += 8 + size + (size % 2);
  }
  return null;
}

// How long the caption stays alone before the ring: its sound and a breath after it, and never less than the
// time to read it. A faster demo does not cut a voice off. With no sound it is the reading time, as before.
export function readWait(text, speed, soundMs) {
  return Math.max(readTime(text, speed), soundMs ? soundMs + 350 : 0);
}

// Put the sounds into a recording, each at the moment its caption showed (`at`, in milliseconds from the start
// of the recording). The picture is copied as it is. null when nothing was said.
export function mixArgs(video, clips, target) {
  if (!clips.length) return null;
  const delayed = clips.map((clip, index) => `[${index + 1}:a]adelay=${Math.max(0, Math.round(clip.at))}:all=1[a${index + 1}]`);
  // The sound is made to go on in silence (`apad`), and the result ends with the shorter of the two, which is
  // then the picture: so the sound track is as long as the video, also when a voice starts late or is cut.
  const mixed = `${clips.map((_, index) => `[a${index + 1}]`).join("")}amix=inputs=${clips.length}:normalize=0,apad[sound]`;
  return ["-y", "-loglevel", "error", "-i", video, ...clips.flatMap((clip) => ["-i", clip.file]), "-filter_complex", [...delayed, mixed].join(";"), "-map", "0:v", "-map", "[sound]", "-c:v", "copy", "-c:a", "aac", "-shortest", "-movflags", "+faststart", target];
}

// H.264 with even sides and no sound: the form that QuickTime, a phone, and a browser all play.
export function mp4Args(source, target) {
  return ["-y", "-loglevel", "error", "-i", source, "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an", target];
}
