// A demo in a browser: a caption in a strip of its own under the page, a ring round what the caption is about,
// a stop when a step did not happen, and a recording that a plain player reads. Not a test.
//
//   import { openDemo } from "<skill>/scripts/demo.mjs";
//   const demo = await openDemo();                       // a desktop window; { size: "phone" } for a phone
//   try {
//     await demo.page.goto("http://127.0.0.1:3000/");
//     await demo.say("This is the sign-up page.", "#signup");
//     await demo.say("The button under it sends the form.", { text: "Sign up" });   // a thing named by its words
//     await demo.expect("#welcome", "the welcome line");
//   } finally {
//     await demo.close();   // also when a step threw: no Chrome is left running. It never throws.
//   }
//
// To record, with no window: openDemo({ headed: false, record: "<scratch>/demo.mp4" }), then
// `await demo.startRecording()` once the page shows nothing that must stay private.
// A window that stays signed in: openDemo({ signedIn: true }). See SKILL.md, "A window that stays signed in".
// A demo that speaks its captions: openDemo({ narrate: true }). See SKILL.md, "Narration".
import { spawnSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { frame, makeRecorder, mayRecord, mixArgs, mp4Args, pace, pick, place, readWait, refuses, sizeOf, speedFrom, wrapUp } from "./lib.mjs";
import { claimSlot, ffmpegVersion, keptChrome, play, quiet, speak, tools, voice } from "./machine.mjs";

export const speed = speedFrom(process.argv);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Start Chrome with a fresh, empty profile. A project with needs of its own passes its own `launch` to openDemo.
export async function launch({ headed = true, width, height }) {
  const { puppeteer, chrome } = await tools();
  const browser = await puppeteer.launch({
    executablePath: chrome,
    headless: !headed,
    slowMo: headed ? Math.round(170 / speed) : 0,
    args: headed ? [`--window-size=${width + 20},${height + 120}`, "--window-position=60,40"] : [],
  });
  const page = await browser.newPage();
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  return { browser, page };
}

// How many open demos speak. The loaded voice is ended when the last of them closes, or fails to start.
let speaking = 0;
export const voicesInUse = () => speaking;

// A voice that can speak now: the one this machine has, or, when that one fails, the Mac's own. It is tried on
// two words, made now and not kept. For Chatterbox this also loads the model, once, for the whole demo.
// { ok, voice, why } or { ok: false, how }.
async function workingVoice(name) {
  const first = await speak("Sound check.", name, { keep: false });
  if (first.ok) return { ok: true, voice: name, why: null };
  if (name === "say" || process.platform !== "darwin") return { ok: false, how: first.how };
  const second = await speak("Sound check.", "say", { keep: false });
  return second.ok ? { ok: true, voice: "say", why: first.how } : { ok: false, how: `${first.how}; and the Mac's own voice: ${second.how}` };
}

// A window of its own in the Chrome that keeps sign-ins. Its end closes that window and leaves the others.
async function signedInWindow({ headed, width, height, keepOpen }) {
  const { browser, shared: kept, done } = await keptChrome({ headed });
  // One window at a time is made: two sessions that start at the same instant must not take the same one.
  const open = async () => {
    const before = new Set(await browser.pages());
    const session = await browser.target().createCDPSession();
    await session.send("Target.createTarget", { url: "about:blank", newWindow: true });
    await session.detach();
    let page = null;
    for (let waited = 0; waited < 10000 && !page; waited += 100) {
      page = (await browser.pages()).find((one) => !before.has(one)) || null;
      if (!page) await sleep(100);
    }
    if (!page) throw new Error("The demo's own Chrome did not open a new window.");
    // A Chrome that was just started came with an empty window of its own: it is not a session's.
    if (kept.fresh) {
      kept.fresh = false;
      for (const first of before) if (first.url() === "about:blank") await first.close().catch(() => {});
    }
    return page;
  };
  try {
    const turn = kept.opening.then(open, open);
    kept.opening = turn.catch(() => {});
    const page = await turn;
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    const leave = async () => {
      // A window that is to stay is opened again, after this Chrome has ended, as a plain window that nothing
      // drives, at the front page of its site: the rest of an address may hold a secret.
      const stay = keepOpen ? page.url() : null;
      await page.close().catch(() => {});
      await done(stay);
    };
    return { browser, page, leave };
  } catch (error) {
    await done().catch(() => {});
    throw error;
  }
}

// What runs in the page. Each function is given to the page as text, so it names nothing outside itself.

// The strip under the page, and the end of the page above it.
function strip(chin, label) {
  if (!document.body || document.getElementById("demo-chin")) return;
  const root = document.documentElement;
  root.style.setProperty("padding-bottom", `${chin}px`, "important");
  root.style.setProperty("scroll-padding-bottom", `${chin + 16}px`);
  const band = document.createElement("div");
  band.id = "demo-chin";
  band.setAttribute("aria-hidden", "true");
  band.style.cssText =
    `position:fixed;left:0;right:0;bottom:0;height:${chin}px;z-index:2147483647;box-sizing:border-box;padding:6px 18px;` +
    "display:flex;align-items:center;justify-content:center;background:#14141a;color:#fff;" +
    "font:600 15px/1.35 system-ui,sans-serif;text-align:center;border-top:1px solid rgba(255,255,255,.22);pointer-events:none";
  const words = document.createElement("span");
  words.id = "demo-caption";
  band.append(words);
  if (label) {
    const tag = document.createElement("span");
    tag.textContent = label;
    tag.style.cssText = "position:absolute;left:10px;top:4px;font:500 10.5px/1.2 system-ui,sans-serif;letter-spacing:.04em;opacity:.65";
    band.append(tag);
  }
  document.body.append(band);
}

// The thing a target means: a selector, or { text } for the words a person sees. `pickText` is the rule of lib.mjs.
function locate(target, pickText) {
  if (typeof target === "string") return document.querySelector(target);
  // An option of a list is not on the screen until the list is opened: the list itself says the one it shows.
  const never = ["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "OPTION", "OPTGROUP"];
  const all = [...document.body.querySelectorAll("*")].filter((el) => !never.includes(el.tagName) && !el.closest("#demo-chin"));
  const said = (el) => (el.tagName === "SELECT" ? el.selectedOptions[0]?.text || "" : el.innerText || el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.value || "");
  // Seen: it has a place on the page, and neither it nor a thing round it is hidden or see-through.
  const seen = (el) => el.getClientRects().length > 0 && (el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : getComputedStyle(el).visibility !== "hidden");
  const choose = new Function(`return (${pickText})`)();
  // A wrapper with no box of its own (display: contents) is seen when what it holds is seen.
  const shown = (el) => (getComputedStyle(el).display === "contents" ? [...el.children].some(shown) : seen(el));
  const index = choose(target.text, all.map((el) => ({ text: String(said(el)), visible: shown(el) })));
  // The ring needs a box to go round: for such a wrapper, the thing round it.
  let found = index === -1 ? null : all[index];
  while (found && getComputedStyle(found).display === "contents") found = found.parentElement;
  return found;
}

const named = (target) => (typeof target === "string" ? target : `the words "${target.text}"`);

// `size`: "phone" or "desktop". `standard`: the size a project's own demos have when none is named.
// `launch`: the project's own way to start Chrome. `refuse`: a pattern for an address that must never be in a
// recording. `name`: a few words in the strip's corner, to tell several sessions apart. `signedIn`: a window in
// the Chrome that keeps sign-ins; `keepOpen` leaves that window open at the end; `recordSignedIn` allows a
// recording of it. `narrate`: each caption is spoken, by a voice that runs on this machine.
export async function openDemo({ size = null, width = null, height = null, standard = "desktop", headed = true, record = null, launch: start = launch, refuse = null, name = null, signedIn = false, keepOpen = false, recordSignedIn = false, screen = null, narrate = false } = {}) {
  if (record) {
    // Said before the demo starts, not after it has run.
    if (!record.endsWith(".mp4")) throw new Error("Name the recording with .mp4 at the end.");
    if (!ffmpegVersion()) throw new Error("A recording needs ffmpeg, and it is not installed (on a Mac: `brew install ffmpeg`).");
    if (!mayRecord({ record, signedIn, allow: recordSignedIn })) throw new Error("A window that is signed in is not recorded unless that is asked for: pass recordSignedIn: true, after the developer has said yes.");
  }
  if (keepOpen && !signedIn) throw new Error("keepOpen goes with signedIn: only the Chrome that keeps sign-ins outlives a demo.");
  if (keepOpen && !headed) throw new Error("keepOpen needs a window: there is nothing to leave open when the demo runs with none.");
  // The voice, when the captions are to be spoken. Said before a Chrome is started.
  let voiceName = null;
  // This demo's hold on the voice, given back once: when it closes, and when it does not start.
  let counted = false;
  const hush = () => {
    if (!counted) return;
    counted = false;
    speaking -= 1;
    if (speaking <= 0) quiet();
  };
  if (narrate) {
    const found = voice();
    if (!found.ok) throw new Error(`The demo asked for narration, and there is no voice. ${found.how}`);
    // Tried before a Chrome is started: a demo that was asked to speak does not begin with a voice that cannot.
    const ready = await workingVoice(found.voice);
    if (!ready.ok) throw new Error(`The demo asked for narration, and no voice could speak: ${ready.how}`);
    voiceName = ready.voice;
    speaking += 1;
    counted = true;
    console.log(ready.why ? `demo: ${found.voice} could not speak (${ready.why}). The voice is the Mac's own (\`say\`).` : `demo: the voice is ${found.found}`);
  }
  const clips = []; // in a recording: each caption's sound, and the moment its caption showed
  const spoken = []; // every caption that was spoken: { text, at, ms }
  let recordingFrom = null;
  const players = new Set(); // the sounds that are playing through the speakers now
  const [stdWidth, stdHeight] = sizeOf(size, standard);
  const window_ = frame(width ?? stdWidth, height ?? stdHeight);
  const held = headed ? claimSlot() : null;

  let browser;
  let page;
  let leave;
  try {
    if (signedIn) ({ browser, page, leave } = await signedInWindow({ headed, width: window_.width, height: window_.height, keepOpen }));
    else {
      ({ browser, page } = await start({ headed, width: window_.width, height: window_.height }));
      leave = () => browser.close();
    }
  } catch (error) {
    held?.release();
    hush();
    throw error;
  }

  // From here on a Chrome is open. A fault before `openDemo` returns must not leave it running, nor keep the
  // session's place: the caller has no `demo` yet to close.
  const prepare = async () => {
    // Each session's window has a place of its own on the screen.
    if (headed && held) {
      try {
        const session = await page.createCDPSession();
        const { windowId } = await session.send("Browser.getWindowForTarget");
        const real = screen || (await page.evaluate(() => ({ width: window.screen.availWidth, height: window.screen.availHeight })));
        const outer = { width: window_.width + 20, height: window_.height + 120 };
        const [left, top] = place(held.slot, outer, real);
        await session.send("Browser.setWindowBounds", { windowId, bounds: { left, top, ...outer } });
        await session.detach();
      } catch {
        // a Chrome that will not be moved keeps the place it has
      }
    }

    // The strip is there from the start of every page the demo opens, and again when a caption is written.
    await page.evaluateOnNewDocument(`(${strip})(${window_.chin}, ${JSON.stringify(name)}); document.addEventListener("DOMContentLoaded", () => (${strip})(${window_.chin}, ${JSON.stringify(name)}));`);
  };
  try {
    await prepare();
  } catch (error) {
    await Promise.resolve(leave()).catch(() => {});
    held?.release();
    hush();
    throw error;
  }

  const recorder = makeRecorder({
    target: record,
    start: async () => {
      const raw = join(mkdtempSync(join(tmpdir(), "browser-demo-")), "raw.webm");
      const capture = await page.screencast({ path: raw });
      return { raw, stop: () => capture.stop() };
    },
    // The capture's own file is one that QuickTime and a phone do not play. Make the form they all play.
    convert: (raw, target) => {
      const done = spawnSync("ffmpeg", mp4Args(raw, target), { encoding: "utf8" });
      return done.status === 0 ? null : (done.stderr || "ffmpeg failed.").trim().split("\n").pop();
    },
    isEmpty: (raw) => (statSync(raw, { throwIfNoEntry: false })?.size || 0) === 0,
    removeRaw: (raw) => rmSync(dirname(raw), { recursive: true, force: true }),
    removeTarget: (target) => rmSync(target, { force: true }),
  });

  // End the recording and close this session's window, once; a later call gives the same answer. It never
  // throws: a problem is printed, and the script's exit code says that the demo did not end well.
  let ended = null;
  const finish = () => {
    ended ??= wrapUp({ recorder, closeBrowser: () => leave(), wanted: Boolean(record) }).then(({ recording, problems }) => {
      held?.release();
      for (const player of players) player.kill();
      hush();
      // The voice goes into the recording: each caption's sound at the moment its caption showed.
      const mix = recording ? mixArgs(recording, clips, `${recording}.with-sound.mp4`) : null;
      if (mix) {
        const done = spawnSync("ffmpeg", mix, { encoding: "utf8" });
        if (done.status === 0) renameSync(mix.at(-1), recording);
        else {
          rmSync(mix.at(-1), { force: true });
          problems.push(`The voice could not be put into the recording, which is kept without sound: ${(done.stderr || "ffmpeg failed.").trim().split("\n").pop()}`);
        }
      }
      for (const problem of problems) console.error(`demo: ${problem}`);
      if (problems.length) process.exitCode = 1;
      return recording;
    });
    return ended;
  };

  const says = name ? `demo (${name}):` : "demo:";

  // The page comes to rest: nothing is loading, and two frames have been drawn. At most `limit` long.
  async function settle(limit) {
    await page.waitForNetworkIdle({ idleTime: 250, timeout: limit }).catch(() => {});
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))).catch(() => {});
  }

  // Write the caption, and take the ring off what the last caption was about. A page that goes to another
  // address at that instant is given a moment, and the caption is written on the new page.
  async function caption(text) {
    try {
      await write(text);
    } catch {
      await settle(2000);
      await write(text);
    }
  }

  async function write(text) {
    await page.evaluate(
      (source, chin, label, words) => {
        new Function(`return (${source})`)()(chin, label);
        document.getElementById("demo-caption").textContent = words;
        for (const old of document.querySelectorAll("[data-demo-ring]")) {
          old.style.outline = old.dataset.demoRing;
          old.style.outlineOffset = "";
          old.removeAttribute("data-demo-ring");
        }
      },
      strip.toString(),
      window_.chin,
      name,
      text,
    );
  }

  // Put the ring round the thing and bring it into sight, above the strip. False when it is not on the page.
  async function ring(target) {
    return page.evaluate(
      (source, wanted, pickText) => {
        const el = new Function(`return (${source})`)()(wanted, pickText);
        if (!el) return false;
        el.dataset.demoRing = el.style.outline;
        el.style.outline = "3px solid #ff3ea5";
        el.style.outlineOffset = "2px";
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        return true;
      },
      locate.toString(),
      target,
      pick.toString(),
    );
  }

  const seen = (target) =>
    page
      .evaluate(
        (source, wanted, pickText) => {
          const el = new Function(`return (${source})`)()(wanted, pickText);
          return Boolean(el && el.getClientRects().length > 0);
        },
        locate.toString(),
        target,
        pick.toString(),
      )
      .catch(() => false);

  async function waitUntilSeen(target, timeout) {
    for (const end = Date.now() + timeout; ; ) {
      if (await seen(target)) return true;
      if (Date.now() >= end) return false;
      await sleep(150);
    }
  }

  // The sound of a caption, when the demo speaks. When Chatterbox cannot make it, the Mac's own voice takes
  // over for the rest of the demo. When no voice can, the demo stops and says so: it was asked to speak.
  async function soundOf(text) {
    if (!voiceName) return null;
    let made = await speak(text, voiceName);
    if (!made.ok && voiceName !== "say" && process.platform === "darwin") {
      console.error(`demo: ${voiceName} could not speak (${made.how}). The Mac's own voice is used from here on.`);
      voiceName = "say";
      made = await speak(text, voiceName);
    }
    if (!made.ok) await stop("the voice could not speak a caption", made.how);
    return made;
  }

  // The caption shows and its voice starts together.
  async function voiced(text, sound) {
    await caption(text);
    if (!sound) return;
    const at = recordingFrom === null ? null : Date.now() - recordingFrom;
    if (at !== null) clips.push({ file: sound.file, at });
    spoken.push({ text, at, ms: sound.ms });
    for (const player of players) player.kill();
    const player = headed ? play(sound.file) : null;
    if (player) {
      players.add(player);
      player.on("close", () => players.delete(player));
    }
  }

  // A demo must not show a step that did not happen: say so in the strip, end, and stop the script.
  async function stop(what, detail) {
    await caption(`The demo stops here: ${what}.`).catch(() => {});
    await sleep(3000 / speed);
    await finish();
    throw new Error(`The demo stopped: ${what}${detail ? ` (${detail})` : ""}.`);
  }

  return {
    browser,
    page,
    // Every caption that was spoken: its words, when it showed in the recording (ms; null with none), how long its sound is.
    spoken,
    // The size of the page above the strip, and the strip's height.
    size: { width: window_.width, height: window_.page, chin: window_.chin },
    // One step, at a teacher's pace: the page comes to rest; the caption shows and is read; then the ring goes
    // round the thing it is about, and there is time to look. `hold` (ms) makes the look longer.
    async say(text, target = null, { hold = 0 } = {}) {
      console.log(`${says} ${text}`);
      const step = pace(text, { speed, target: Boolean(target), hold });
      const sound = await soundOf(text); // a sound that is not kept yet is made now, before the caption shows
      await settle(step.settle);
      await voiced(text, sound);
      await sleep(readWait(text, speed, sound?.ms ?? null));
      if (target && !(await ring(target))) await stop(`${named(target)} is not on the page`, "the caption was about it");
      await sleep(step.look);
    },
    // The thing itself, to click or to type in: `await (await demo.find({ text: "Reply" })).click()`.
    async find(target, what = named(target), timeout = 8000) {
      // One look gives the thing itself, so the page cannot change between "it is there" and "here it is".
      const look = (source, wanted, pickText) => {
        const el = new Function(`return (${source})`)()(wanted, pickText);
        return el && el.getClientRects().length > 0 ? el : null;
      };
      for (const end = Date.now() + timeout; ; ) {
        const handle = await page.evaluateHandle(look, locate.toString(), target, pick.toString()).catch(() => null);
        const el = handle?.asElement() || null;
        if (el) return el;
        await handle?.dispose().catch(() => {});
        if (Date.now() >= end) return stop(`${what} did not show`, named(target));
        await sleep(150);
      }
    },
    // Stop, with a plain message, when the thing is not on the screen.
    async expect(target, what, timeout = 8000) {
      if (!(await waitUntilSeen(target, timeout))) await stop(`${what} did not show`, named(target));
    },
    // Wait for the developer to do something in this window (to sign in, for example). The demo types no
    // password and no code: it says what is needed, and goes on when `target` is on the page.
    async waitFor(target, text, minutes = 10) {
      console.log(`${says} ${text}`);
      await voiced(text, await soundOf(text));
      if (!(await waitUntilSeen(target, minutes * 60000))) await stop(`${named(target)} did not show in ${minutes} minutes`, "the demo was waiting for the developer");
    },
    // Start the video. Does nothing when the demo is not being recorded.
    async startRecording() {
      if (!record) return;
      if (refuses(page.url(), refuse)) {
        await finish(); // a script with no `finally` must not leave Chrome running
        throw new Error("The demo will not record: the page's address holds something that must stay private.");
      }
      await recorder.begin();
      recordingFrom = Date.now();
    },
    // Gives the recording's path, or null when none was made. Safe in a `finally`, and safe to call twice.
    async close(pause = 2500) {
      if (!ended) await sleep(pause / speed);
      return finish();
    },
  };
}
