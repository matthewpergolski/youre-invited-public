// The rules of the setup check and the helper's pure parts, with made-up machines. No browser is started.
//   node --test <skill>/scripts/lib.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { stayAddress, chin, findChrome, hubCache, mixArgs, modelFolders, readWait, soundFile, soundFolder, stale, voiceArgs, voiceFor, voiceRequest, voiceServer, wavMs, findLibrary, frame, freeSlot, insideRepo, makeRecorder, mayRecord, mp4Args, NODE_NEED, nodeOk, pace, pick, place, profileFolder, readTime, refuses, sizeOf, speedFrom, verdict, wrapUp } from "./lib.mjs";

const MAC_CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const only = (...paths) => (path) => paths.includes(path);

test("Node must be what the browser library asks for, to the last number", () => {
  const ok = (version) => nodeOk(version, ">=22.12.0");
  assert.deepEqual(["v22.12.0", "v22.13.1", "v24.0.0", "v22.11.9", "v18.20.0", "nonsense"].map(ok), [true, true, true, false, false, false]);
});

test("the whole of what a library asks for is read, not only its first number", () => {
  // [what the library's package file says, a Node, whether that Node will do]
  const table = [
    [">=18 <23", "v22.0.0", true], [">=18 <23", "v23.0.0", false], [">=18 <23", "v17.9.0", false],
    ["^22.12.0 || >=24", "v22.12.0", true], ["^22.12.0 || >=24", "v23.1.0", false], ["^22.12.0 || >=24", "v24.0.0", true],
    ["22.x", "v22.9.0", true], ["22.x", "v23.0.0", false], ["22", "v22.1.0", true],
    ["~22.12.0", "v22.12.9", true], ["~22.12.0", "v22.13.0", false],
    [">= 20", "v20.0.0", true], [">22", "v22.9.0", false], [">22", "v23.0.0", true], ["<=22", "v22.9.0", true], ["<22.3", "v22.3.0", false],
    ["=22.12.0", "v22.12.0", true], ["=22.12.0", "v22.12.1", false],
    ["*", "v8.0.0", true], ["", "v8.0.0", true],
  ];
  for (const [range, node, will] of table) assert.equal(nodeOk(node, range), will, `${node} for "${range}"`);
});

test("a Node that is not a finished version does not pass", () => {
  assert.deepEqual(["v22.12.0-pre", "v23.0.0-nightly2026"].map((version) => nodeOk(version, ">=22.12.0")), [false, false]);
});

test("a request this check cannot read is not guessed at: it says so", () => {
  assert.deepEqual([nodeOk("v22.12.0", ">=22 but-not-odd"), nodeOk("v22.12.0", "latest")], [null, null]);
});

test("the library this skill names asks for the Node that the check falls back on", async () => {
  // When no library is found, the check cannot ask it. The number it uses then must not go stale.
  const { readFileSync } = await import("node:fs");
  const named = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).dependencies["puppeteer-core"];
  assert.equal(named, "^25.12.0", "the named library changed: check what Node it asks for, and set NODE_NEED");
  assert.equal(NODE_NEED, ">=22.12.0");
});

test("Chrome is found in its usual place on a Mac", () => {
  assert.deepEqual(findChrome({ env: {}, platform: "darwin", exists: only(MAC_CHROME), which: () => null }), { ok: true, found: MAC_CHROME });
});

test("on Linux, Chrome is found by the name on the PATH", () => {
  const found = findChrome({ env: {}, platform: "linux", exists: () => false, which: (name) => (name === "chromium" ? "/usr/bin/chromium" : null) });
  assert.deepEqual(found, { ok: true, found: "/usr/bin/chromium" });
});

test("CHROME_PATH wins when it points at a program", () => {
  const found = findChrome({ env: { CHROME_PATH: "/opt/my/chrome" }, platform: "darwin", exists: only("/opt/my/chrome", MAC_CHROME), which: () => null });
  assert.deepEqual(found, { ok: true, found: "/opt/my/chrome" });
});

test("CHROME_PATH that points at nothing is a fault, also when a Chrome is installed", () => {
  const found = findChrome({ env: { CHROME_PATH: "/gone/chrome" }, platform: "darwin", exists: only(MAC_CHROME), which: () => null });
  assert.equal(found.ok, false);
  assert.match(found.how, /CHROME_PATH/);
  assert.match(found.how, /\/gone\/chrome/);
});

test("no Chrome anywhere says how to get one", () => {
  const found = findChrome({ env: {}, platform: "darwin", exists: () => false, which: () => null });
  assert.equal(found.ok, false);
  assert.match(found.how, /Install Google Chrome/);
  assert.match(found.how, /CHROME_PATH/);
});

test("the browser library is taken from the first folder that has it", () => {
  const resolve = (folder, name) => (folder === "/project/tests" && name === "puppeteer-core" ? "/project/tests/node_modules/puppeteer-core/index.js" : null);
  assert.deepEqual(findLibrary(["/skill", "/project/tests"], resolve), { ok: true, found: "/project/tests/node_modules/puppeteer-core/index.js" });
});

test("the full puppeteer package serves when puppeteer-core is not there", () => {
  const resolve = (folder, name) => (name === "puppeteer" ? `${folder}/node_modules/puppeteer/index.js` : null);
  assert.equal(findLibrary(["/skill"], resolve).found, "/skill/node_modules/puppeteer/index.js");
});

test("no browser library says where to install it", () => {
  const found = findLibrary(["/skill", "/here"], () => null);
  assert.equal(found.ok, false);
  assert.match(found.how, /npm install/);
  assert.match(found.how, /\/skill/);
});

// A recorder with made-up parts: what was started, stopped, converted, and removed.
function parts({ convertFails = false, empty = false } = {}) {
  const log = [];
  let takes = 0;
  const recorder = makeRecorder({
    target: "/out/phone.mp4",
    start: async () => {
      takes++;
      log.push(`start ${takes}`);
      return { raw: `/tmp/take-${takes}/raw.webm`, stop: async () => log.push("stop") };
    },
    convert: (raw, target) => {
      log.push(`convert ${raw} -> ${target}`);
      return convertFails ? "the picture is broken" : null;
    },
    isEmpty: () => empty,
    removeRaw: (raw) => log.push(`remove ${raw}`),
    removeTarget: (target) => log.push(`remove ${target}`),
  });
  return { recorder, log };
}

test("a recording is stopped, made into the .mp4, and its raw file removed", async () => {
  const { recorder, log } = parts();
  await recorder.begin();
  assert.equal(await recorder.end(), "/out/phone.mp4");
  assert.deepEqual(log, ["start 1", "stop", "convert /tmp/take-1/raw.webm -> /out/phone.mp4", "remove /tmp/take-1/raw.webm"]);
});

test("when the .mp4 cannot be made, the raw recording is kept and the half-made file is removed", async () => {
  const { recorder, log } = parts({ convertFails: true });
  await recorder.begin();
  await assert.rejects(recorder.end(), /the picture is broken.*\/tmp\/take-1\/raw\.webm/s);
  assert.deepEqual(log.slice(2), ["convert /tmp/take-1/raw.webm -> /out/phone.mp4", "remove /out/phone.mp4"]);
});

test("a recording with nothing in it is not kept and not converted: it says that nothing was recorded", async () => {
  const { recorder, log } = parts({ empty: true });
  await recorder.begin();
  await assert.rejects(recorder.end(), /Nothing was recorded/);
  assert.deepEqual(log, ["start 1", "stop", "remove /tmp/take-1/raw.webm"]);
});

test("starting twice is one recording, and ending twice is one .mp4", async () => {
  const { recorder, log } = parts();
  await recorder.begin();
  await recorder.begin();
  await recorder.end();
  assert.equal(await recorder.end(), null);
  await recorder.begin(); // a finished recording does not start again and write over its file
  assert.deepEqual(log.filter((line) => line.startsWith("start") || line.startsWith("convert")).length, 2);
});

test("a recording that was never started makes nothing, and says that it never started", async () => {
  const { recorder, log } = parts();
  assert.equal(await recorder.end(), null);
  assert.deepEqual([log, recorder.started], [[], false]);
});

// The end of a demo, with made-up parts. It runs in a `finally`, so it must never throw.
function ending({ endFails = false, closeFails = false, started = true, wanted = true } = {}) {
  const log = [];
  const recorder = {
    started,
    end: async () => {
      log.push("end");
      if (endFails) throw new Error("The recording could not be made into an .mp4: broken. The raw recording is kept at /tmp/raw.webm");
      return started ? "/out/phone.mp4" : null;
    },
  };
  const closeBrowser = async () => {
    log.push("close");
    if (closeFails) throw new Error("the pipe is gone");
  };
  return { log, run: () => wrapUp({ recorder, closeBrowser, wanted }) };
}

test("a demo that ends well gives its recording and no problem", async () => {
  const { log, run } = ending();
  assert.deepEqual([await run(), log], [{ recording: "/out/phone.mp4", problems: [] }, ["end", "close"]]);
});

test("when the recording fails, Chrome is still closed, and the failure is reported, not thrown", async () => {
  const { log, run } = ending({ endFails: true });
  const result = await run();
  assert.deepEqual([log, result.recording, result.problems.length], [["end", "close"], null, 1]);
  assert.match(result.problems[0], /raw recording is kept/);
});

test("when Chrome does not close, that is reported too, and nothing is thrown", async () => {
  const { run } = ending({ closeFails: true });
  const result = await run();
  assert.deepEqual([result.recording, result.problems.length], ["/out/phone.mp4", 1]);
  assert.match(result.problems[0], /the pipe is gone/);
});

test("a recording that was asked for and never started is a problem; one not asked for is not", async () => {
  const asked = await ending({ started: false }).run();
  assert.deepEqual([asked.recording, asked.problems.length], [null, 1]);
  assert.match(asked.problems[0], /startRecording\(\) was never called/);
  assert.deepEqual(await ending({ started: false, wanted: false }).run(), { recording: null, problems: [] });
});

const yes = (found) => ({ ok: true, found });
const no = (how) => ({ ok: false, how });

test("with everything there, a live demo and a recording both work", () => {
  const result = verdict({ node: yes("v22.12.0"), library: yes("/x"), chrome: yes("/c"), ffmpeg: yes("8.0.1") });
  assert.deepEqual([result.live, result.record, result.code], [true, true, 0]);
  assert.match(result.lines.at(-1), /A live demo works\. A recording works\./);
});

test("without ffmpeg a live demo works, a recording does not, and that is not a failure", () => {
  const result = verdict({ node: yes("v22.12.0"), library: yes("/x"), chrome: yes("/c"), ffmpeg: no("brew install ffmpeg") });
  assert.deepEqual([result.live, result.record, result.code], [true, false, 0]);
  assert.ok(result.lines.some((line) => line.includes("brew install ffmpeg")));
});

test("the check says Narration works only when the voice asked for is there", () => {
  const all = { node: yes("v22.12.0"), library: yes("/x"), chrome: yes("/c"), ffmpeg: yes("8.0.1") };
  const chatterbox = verdict({ ...all, voice: voiceFor({ platform: "darwin", arch: "arm64", uv: "/uv", say: "/say", ready: true }) });
  assert.match(chatterbox.lines.at(-1), /Narration works\./);
  // Chatterbox could run here and is gone. The Mac's own voice would speak in its place, which nobody asked for.
  const gone = verdict({ ...all, voice: voiceFor({ platform: "darwin", arch: "arm64", uv: "/uv", say: "/say", ready: false }) });
  assert.match(gone.lines.at(-1), /Narration does not work yet\./);
  assert.ok(gone.lines.some((line) => line.startsWith("MISSING") && line.includes("voice-setup.mjs")));
  assert.equal(gone.code, 0);
  // The Mac's own voice, on a machine that cannot have Chatterbox, or when asked for by name, is the voice asked for.
  const onlySay = verdict({ ...all, voice: voiceFor({ platform: "darwin", arch: "x64", uv: "/uv", say: "/say", ready: false }) });
  assert.match(onlySay.lines.at(-1), /Narration works\./);
});

test("each missing need for a live demo fails the check and says how to get it", () => {
  const all = { node: yes("v22.12.0"), library: yes("/x"), chrome: yes("/c"), ffmpeg: yes("8.0.1") };
  for (const need of ["node", "library", "chrome"]) {
    const result = verdict({ ...all, [need]: no(`get the ${need}`) });
    assert.deepEqual([result.live, result.record, result.code], [false, false, 1], need);
    assert.ok(result.lines.some((line) => line.includes(`get the ${need}`)), need);
    assert.match(result.lines.at(-1), /A live demo does not work yet/);
  }
});

test("--speed sets how fast a demo plays, and nonsense means normal speed", () => {
  assert.deepEqual([["--speed=2"], ["a", "--speed=0.5"], [], ["--speed=fast"], ["--speed=0"]].map(speedFrom), [2, 0.5, 1, 1, 1]);
});

test("a caption stays long enough to read at a teacher's pace, and at least 2.4 seconds at normal speed", () => {
  assert.equal(readTime("Short.", 1), 2400);
  assert.equal(readTime("x".repeat(100), 1), 7000);
  assert.equal(readTime("x".repeat(100), 2), 3500);
});

test("a step is three waits: the page comes to rest, the caption is read, the thing is looked at", () => {
  const step = pace("x".repeat(100), { speed: 1, target: true });
  assert.deepEqual(step, { settle: 2500, read: 7000, look: 1500 });
  // With nothing to look at there is no third wait. A step can hold longer. Speed shortens the reading and the looking.
  assert.equal(pace("Short.", { speed: 1, target: false }).look, 0);
  assert.equal(pace("Short.", { speed: 1, target: true, hold: 4000 }).look, 5500);
  assert.deepEqual(pace("x".repeat(100), { speed: 2, target: true, hold: 1000 }), { settle: 2500, read: 3500, look: 1250 });
});

test("a target named by its words is the seen one that holds the least other text; of equals, the first", () => {
  const found = (text, visible = true) => ({ text, visible });
  // A paragraph that speaks of the button, the button, and a hidden copy of it.
  assert.equal(pick("Say hello", [found("Press the button that says Say hello."), found("Say hello"), found("Say hello", false)]), 1);
  // Two that are the same: the first on the page, not a far-down copy.
  assert.equal(pick("Order 421000", [found("Order 421000"), found("Totals and more"), found("Order 421000")]), 0);
  // The whole text of one beats a longer one that only holds the words, whatever the order.
  assert.equal(pick("Send", [found("Send to everyone by Friday"), found("Send")]), 1);
  // Capitals and the space between words do not count; the words themselves do.
  assert.equal(pick("say  HELLO", [found("Say\n hello")]), 0);
  assert.equal(pick("Say hello", [found("Say help"), found("hello")]), -1);
  assert.equal(pick("Say hello", [found("Say hello", false)]), -1, "one that is not seen is not a target");
  assert.equal(pick("", [found("anything")]), -1);
});

test("the caption has a strip of its own under the page, taller where the window is narrow", () => {
  assert.equal(chin(1280), 64);
  assert.equal(chin(390), 104);
  // The window is made taller by the strip, so the page keeps the height that was asked for.
  assert.deepEqual(frame(1280, 760), { width: 1280, height: 824, chin: 64, page: 760 });
  assert.deepEqual(frame(390, 844), { width: 390, height: 948, chin: 104, page: 844 });
});

test("each session takes the first place that no other session holds", () => {
  assert.equal(freeSlot([]), 0);
  assert.equal(freeSlot([0, 1, 3]), 2);
  assert.equal(freeSlot([1, 2]), 0);
});

test("windows of several sessions lie side by side, then in a second row, and never off the screen", () => {
  const screen = { width: 2560, height: 1440 };
  const at = (slot, width = 1280, height = 824) => place(slot, { width, height }, screen);
  assert.deepEqual(at(0), [20, 40]);
  assert.equal(at(1)[0] > at(0)[0] + 1200 || at(1)[1] > at(0)[1], true, "the second is beside the first or under it");
  assert.notDeepEqual(at(1), at(0));
  // Four phone windows fit in one row of a large screen.
  const phones = [0, 1, 2, 3].map((slot) => at(slot, 390, 948));
  assert.equal(new Set(phones.map(String)).size, 4);
  assert.ok(phones.every(([x, y]) => x + 390 <= screen.width && y === 40), JSON.stringify(phones));
  // On a small screen they cannot all be whole: each still has a place of its own, with its top left corner on the screen.
  const small = [0, 1, 2, 3].map((slot) => place(slot, { width: 1280, height: 824 }, { width: 1440, height: 900 }));
  assert.equal(new Set(small.map(String)).size, 4);
  assert.ok(small.every(([x, y]) => x >= 0 && y >= 0 && x < 1440 - 200 && y < 900 - 200), JSON.stringify(small));
});

test("the profile that keeps sign-ins is in the home folder, never in a repo", () => {
  assert.equal(profileFolder({ home: "/Users/ada", env: {} }), "/Users/ada/.browser-demo/profile");
  assert.equal(profileFolder({ home: "/Users/ada", env: { BROWSER_DEMO_HOME: "/tmp/elsewhere" } }), "/tmp/elsewhere/profile");
  const repos = new Set(["/Users/ada/code/shop/.git", "/work/site/.git"]);
  const exists = (path) => repos.has(path);
  assert.equal(insideRepo("/Users/ada/.browser-demo/profile", exists), null);
  assert.equal(insideRepo("/Users/ada/code/shop/tmp/profile", exists), "/Users/ada/code/shop");
  assert.equal(insideRepo("/work/site", exists), "/work/site");
});

test("a window that stays open is opened again at the site's front page only: nothing of the address that could be a secret", () => {
  // The address goes on a command line, which other accounts on a machine can often read.
  assert.equal(stayAddress("https://shop.example/reset/abc123?token=s3cret#step2"), "https://shop.example/");
  assert.equal(stayAddress("http://127.0.0.1:8080/?token=abc123"), "http://127.0.0.1:8080/");
  for (const none of ["about:blank", "file:///Users/ada/notes.html", "chrome://settings", "", null, "not an address"]) assert.equal(stayAddress(none), null, String(none));
});

test("a window that is signed in is recorded only when that is asked for by name", () => {
  assert.equal(mayRecord({ record: null, signedIn: true, allow: false }), true);
  assert.equal(mayRecord({ record: "a.mp4", signedIn: false, allow: false }), true);
  assert.equal(mayRecord({ record: "a.mp4", signedIn: true, allow: false }), false);
  assert.equal(mayRecord({ record: "a.mp4", signedIn: true, allow: true }), true);
});

test("an address that matches the project's pattern is not recorded", () => {
  const codes = /[?&](token|key)=/;
  assert.deepEqual(["http://a/?token=abc", "http://a/?x=1&key=abc", "http://a/", "http://a/?page=2"].map((url) => refuses(url, codes)), [true, true, false, false]);
  assert.equal(refuses("http://a/?token=abc", null), false);
});

test("phone and desktop are the two sizes; a desktop is the skill's own default, and a project names its own", () => {
  assert.deepEqual([sizeOf("phone"), sizeOf("desktop"), sizeOf(undefined)], [[390, 844], [1280, 760], [1280, 760]]);
  // A project whose pages are for phones first says so in one place, and that holds when no size is named.
  assert.deepEqual([sizeOf(undefined, "phone"), sizeOf("desktop", "phone"), sizeOf("nonsense", "phone")], [[390, 844], [1280, 760], [390, 844]]);
});

test("the .mp4 is made the way a plain player needs: H.264, even sides, no sound", () => {
  const args = mp4Args("/tmp/in.webm", "/tmp/out.mp4");
  assert.deepEqual([args.at(-1), args.includes("/tmp/in.webm")], ["/tmp/out.mp4", true]);
  for (const word of ["libx264", "yuv420p", "-an", "+faststart"]) assert.ok(args.includes(word), word);
  assert.ok(args.some((arg) => arg.includes("trunc(iw/2)*2")));
});

// ---- Narration: a demo that speaks its captions. No sound is made in these tests. ----

test("a caption's sound is kept under its own words and the voice, so the same words are made once", () => {
  const one = soundFile("/tmp/voice", "chatterbox", "This is the sign-up page.");
  assert.equal(one, soundFile("/tmp/voice", "chatterbox", "This is the sign-up page."));
  assert.match(one, /^\/tmp\/voice\/[0-9a-f]{24}\.wav$/);
  assert.notEqual(one, soundFile("/tmp/voice", "chatterbox", "This is the sign-up page"));
  assert.notEqual(one, soundFile("/tmp/voice", "say", "This is the sign-up page."));
  // The words are not in the file's name: a folder listing says nothing of what a demo said.
  assert.ok(!one.includes("sign"));
});

test("the length of a sound is read from the file itself", () => {
  // A made-up file: one channel, 16 bits, 24,000 samples a second, 36,000 samples: a second and a half.
  const wav = (rate, samples, extra = 0) => {
    const data = Buffer.alloc(samples * 2);
    const head = Buffer.alloc(44 + extra);
    head.write("RIFF", 0); head.writeUInt32LE(36 + extra + data.length, 4); head.write("WAVE", 8);
    head.write("fmt ", 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
    head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
    if (extra) { head.write("LIST", 36); head.writeUInt32LE(extra - 8, 40); } // a part that is not sound, before the sound
    head.write("data", 36 + extra); head.writeUInt32LE(data.length, 40 + extra);
    return Buffer.concat([head, data]);
  };
  assert.equal(wavMs(wav(24000, 36000)), 1500);
  assert.equal(wavMs(wav(22050, 22050, 26)), 1000);
  assert.equal(wavMs(Buffer.from("not a sound file at all")), null);
  assert.equal(wavMs(Buffer.alloc(0)), null);
  // A file that was cut off while it was written says it holds more sound than is there: that is not a sound to keep.
  const whole = wav(24000, 36000);
  assert.equal(wavMs(whole.subarray(0, whole.length - 30000)), null);
  // A program that did not know the length when it began writes 0 or all-ones for it: then the bytes that are there count.
  for (const placeholder of [0, 0xffffffff]) {
    const open = Buffer.from(whole);
    open.writeUInt32LE(placeholder, 40);
    assert.equal(wavMs(open), 1500, `a length written as ${placeholder}`);
  }
  // A header with no sound after it is not a sound.
  assert.equal(wavMs(whole.subarray(0, 44)), null);
});

test("kept sounds are in the demo's own folder in the home folder, not where every account can look", () => {
  assert.equal(soundFolder({ home: "/Users/ada", env: {} }), "/Users/ada/.browser-demo/sounds");
  assert.equal(soundFolder({ home: "/Users/ada", env: { BROWSER_DEMO_HOME: "/tmp/elsewhere" } }), "/tmp/elsewhere/sounds");
});

test("a kept sound that nobody has used for thirty days is removed", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = 100 * day;
  const files = [{ name: "a.wav", used: now - 31 * day }, { name: "b.wav", used: now - 29 * day }, { name: "notes.txt", used: 0 }, { name: "c.123.part.wav", used: now - 2 * day }];
  // Also a half-made file that is more than a day old: its maker is gone.
  assert.deepEqual(stale(files, now), ["a.wav", "c.123.part.wav"]);
});

test("with a voice, a step lasts as long as its sound, and never less than the reading time", () => {
  assert.equal(readWait("Short.", 1, 5000), 5350); // the sound, and a breath after it
  assert.equal(readWait("Short.", 1, 800), 2400); // a short sound: the reading time holds
  assert.equal(readWait("Short.", 3, 5000), 5350); // a faster demo does not cut a voice off
  assert.equal(readWait("x".repeat(100), 2, null), 3500); // no voice: as before
});

test("the voice is Chatterbox where it can run and is downloaded, the Mac's own voice otherwise, and none is said plainly", () => {
  const mac = { platform: "darwin", arch: "arm64", uv: "/opt/homebrew/bin/uv", say: "/usr/bin/say", ready: true };
  assert.deepEqual(voiceFor(mac), { ok: true, voice: "chatterbox", found: "Chatterbox, on this machine: downloaded and ready" });
  // It could run here, and is not downloaded: the Mac's own voice speaks, and the check says how to get Chatterbox.
  const notYet = voiceFor({ ...mac, ready: false });
  assert.deepEqual([notYet.ok, notYet.voice, notYet.offer], [true, "say", true]);
  assert.match(notYet.found, /Chatterbox is not downloaded.*voice-setup\.mjs/);
  // It cannot run here at all: nothing to offer.
  for (const cannot of [{ ...mac, uv: null }, { ...mac, arch: "x64" }]) {
    const found = voiceFor(cannot);
    assert.deepEqual([found.voice, found.offer], ["say", undefined]);
    assert.match(found.found, /the Mac's own voice/);
  }
  const none = voiceFor({ platform: "linux", arch: "x64", uv: "/usr/bin/uv", say: null, ready: false });
  assert.equal(none.ok, false);
  assert.match(none.how, /No voice for narration/);
});

test("the words to speak never go on a command line: the voice's program gets them as its input", () => {
  // Neither rule that builds a command is given the words. The Mac's own voice is started once for each sound;
  // Chatterbox is started once and stays loaded.
  assert.equal(voiceArgs.length, 1);
  assert.deepEqual(voiceArgs("/home/sounds/abc.123.part.wav"), { command: "say", args: ["-o", "/home/sounds/abc.123.part.wav", "--data-format=LEI16@22050"] });
  assert.equal(voiceServer.length, 1);
  assert.deepEqual(voiceServer("/skill/voice"), { command: "uv", args: ["run", "--quiet", "--frozen", "--offline", "--no-sync", "--project", "/skill/voice", "python", "/skill/voice/speak.py", "--serve"] });
  // The words travel in the request, which is written to the loaded voice's input.
  const request = voiceRequest(7, "/home/sounds/abc.123.part.wav", 'Say "hello", then\nwait.');
  assert.ok(request.endsWith("\n") && !request.slice(0, -1).includes("\n"), "one request is one line");
  // Each request has a number, and its answer carries the same one: an answer cannot be taken for another's.
  assert.deepEqual(JSON.parse(request), { id: 7, text: 'Say "hello", then\nwait.', output_path: "/home/sounds", file_prefix: "abc.123.part" });
});

test("the voice runs at the versions that are locked, and a demo fetches nothing", () => {
  const { args } = voiceServer("/skill/voice");
  assert.ok(args.includes("--frozen"), "uv must use the lock as it is and never update it");
  assert.ok(args.includes("--offline"), "a demo must not download a package: only the set-up does, after a yes");
  assert.ok(args.includes("--no-sync"), "a demo must not install a package either: it uses what the set-up made");
  assert.ok(!args.includes("--with"), "a package named here would come at its newest version");
  assert.ok(!args.some((arg) => arg.includes("mlx-community")), "the models and their revisions are fixed in voice/models.json, not chosen here");
});

test("whether the models are downloaded is read from where Hugging Face keeps them, at the fixed revisions", () => {
  assert.equal(hubCache({ env: {}, home: "/Users/ada" }), "/Users/ada/.cache/huggingface/hub");
  assert.equal(hubCache({ env: { HF_HOME: "/big/hf" }, home: "/Users/ada" }), "/big/hf/hub");
  assert.equal(hubCache({ env: { HF_HOME: "/big/hf", HF_HUB_CACHE: "/other" }, home: "/Users/ada" }), "/other");
  assert.deepEqual(modelFolders("/c", { "org/voice-4bit": "abc123", "org/Tokenizer": "def456" }), ["/c/models--org--voice-4bit/snapshots/abc123", "/c/models--org--Tokenizer/snapshots/def456"]);
});

test("in a recording each caption's sound starts at the moment its caption showed", () => {
  const args = mixArgs("/tmp/in.mp4", [{ file: "/tmp/a.wav", at: 1200 }, { file: "/tmp/b.wav", at: 9050 }], "/tmp/out.mp4");
  const filter = args[args.indexOf("-filter_complex") + 1];
  assert.match(filter, /\[1:a\]adelay=1200:all=1\[a1\]/);
  assert.match(filter, /\[2:a\]adelay=9050:all=1\[a2\]/);
  assert.match(filter, /\[a1\]\[a2\]amix=inputs=2/);
  // The picture is not made again, the sound is in the form every player reads, and the result is the target.
  for (const pair of [["-c:v", "copy"], ["-c:a", "aac"]]) assert.equal(args[args.indexOf(pair[0]) + 1], pair[1]);
  assert.deepEqual([args.at(-1), args.filter((arg) => arg === "-i").length], ["/tmp/out.mp4", 3]);
  // The sound track ends where the picture ends, also when a voice is still speaking or starts too late.
  assert.match(filter, /amix=inputs=2:normalize=0,apad\[sound\]/);
  assert.ok(args.includes("-shortest"));
  // A sound that would start before the recording did starts at its beginning.
  assert.match(mixArgs("/tmp/in.mp4", [{ file: "/tmp/a.wav", at: -300 }], "/tmp/out.mp4").join(" "), /adelay=0:all=1/);
  assert.equal(mixArgs("/tmp/in.mp4", [], "/tmp/out.mp4"), null, "nothing was said: there is nothing to add");
});

test("the setup check says which voice there is, and a missing voice does not fail it", () => {
  const base = { node: yes("v22.12.0"), library: yes("/x"), chrome: yes("/c"), ffmpeg: yes("8.0.1") };
  const withVoice = verdict({ ...base, voice: { ok: true, found: "Chatterbox, on this machine (through uv and mlx-audio)" } });
  assert.ok(withVoice.lines.some((line) => /^ok\s+a voice for narration: Chatterbox/.test(line)));
  const without = verdict({ ...base, voice: { ok: false, how: "No voice for narration on this machine." } });
  assert.equal(without.code, 0);
  assert.ok(without.lines.some((line) => /^MISSING\s+a voice for narration/.test(line)));
  assert.match(without.lines.at(-1), /Narration does not work yet/);
  assert.equal(verdict(base).code, 0, "a machine described without a voice is judged as before");
});

