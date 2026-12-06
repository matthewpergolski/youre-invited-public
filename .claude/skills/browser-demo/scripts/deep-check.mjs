// The checks of the helper that need a real Chrome and are not a demo. No window opens and no network is used.
//   node <skill>/scripts/deep-check.mjs
// It makes a scratch folder for the profile that keeps sign-ins (never the real one) and removes it at the end.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { modelFolders } from "./lib.mjs";
import { claimSlot, SKILL } from "./machine.mjs";

const scratch = mkdtempSync(join(tmpdir(), "browser-demo-check-"));
process.env.BROWSER_DEMO_HOME = scratch;
const { openDemo, voicesInUse } = await import("./demo.mjs");
const pageUrl = pathToFileURL(join(SKILL, "assets", "selftest.html")).href;
const ok = (what) => console.log(`ok    ${what}`);
const quick = { headed: false };
let failed = false;

try {
  // A target that is not on the page stops the demo, and no Chrome is left.
  {
    const demo = await openDemo(quick);
    await demo.page.goto(pageUrl);
    await assert.rejects(() => demo.say("About a thing that is not there.", { text: "No such words anywhere" }), /The demo stopped: the words "No such words anywhere" is not on the page/);
    assert.equal(demo.browser.connected, false);
    ok("a caption about a thing that is not on the page stops the demo, and its Chrome is closed");
  }
  // Of two things with the same words, the first on the page; a hidden one is passed over.
  {
    const demo = await openDemo(quick);
    await demo.page.setContent('<p hidden id="h">Order 421000</p><p id="a">Order 421000</p><div style="height:3000px"></div><p id="b">Order 421000</p><p id="c">Details of Order 421000 and more</p>');
    assert.equal(await (await demo.find({ text: "Order 421000" })).evaluate((el) => el.id), "a");
    assert.deepEqual(demo.size, { width: 1280, height: 760, chin: 64 });
    await demo.close(0);
    ok("of two things with the same words the first is taken, a hidden one is passed over, and the default is a desktop");
  }
  // A project's own standard size, and a size named for one demo.
  {
    const phone = await openDemo({ ...quick, standard: "phone" });
    assert.deepEqual(phone.size, { width: 390, height: 844, chin: 104 });
    await phone.close(0);
    const desktop = await openDemo({ ...quick, standard: "phone", size: "desktop" });
    assert.equal(desktop.size.width, 1280);
    await desktop.close(0);
    ok("a project's own standard size holds when none is named, and a named size wins");
  }
  // Two fresh sessions at once: two Chromes, and neither ends the other.
  {
    const [one, two] = await Promise.all([openDemo(quick), openDemo(quick)]);
    assert.notEqual(one.browser.wsEndpoint(), two.browser.wsEndpoint());
    await one.close(0);
    assert.equal(await two.page.evaluate(() => 1 + 1), 2);
    await two.close(0);
    ok("two fresh sessions at once are two Chromes, and the end of one leaves the other running");
  }
  // Signed-in sessions of one script: one Chrome, a window each, started both at once; the end of one leaves
  // the other; what was kept is still there later. And nothing but this program can drive that Chrome.
  {
    const [first, second] = await Promise.all([openDemo({ ...quick, signedIn: true }), openDemo({ ...quick, signedIn: true })]);
    assert.equal(first.browser, second.browser);
    assert.notEqual(first.page, second.page);
    const started = first.browser.process().spawnargs;
    assert.ok(started.includes("--remote-debugging-pipe"), "the demo's own Chrome must be driven through a pipe that only this program holds");
    assert.ok(!started.some((arg) => arg.startsWith("--remote-debugging-port")), "no port that another program could join");
    assert.equal(existsSync(join(scratch, "profile", "DevToolsActivePort")), false);
    await first.page.goto(pageUrl);
    await first.page.evaluate(() => localStorage.setItem("kept", "yes"));
    await second.close(0);
    assert.equal(await first.page.evaluate(() => 1 + 1), 2);
    await first.close(0); // the last window: that Chrome ends
    assert.equal(first.browser.connected, false);
    const later = await openDemo({ ...quick, signedIn: true });
    await later.page.goto(pageUrl);
    assert.equal(await later.page.evaluate(() => localStorage.getItem("kept")), "yes");
    await later.close(0);
    ok("signed-in sessions of one script share one Chrome with a window each, driven through a pipe and no port; a later demo still has what was kept");
  }
  // One session's end, said twice, does not end the Chrome under another session. And when that Chrome is gone
  // by itself (the user closed it), the next session gets a new one.
  {
    const { keptChrome } = await import("./machine.mjs");
    const [a, b] = [await keptChrome({ headed: false }), await keptChrome({ headed: false })];
    assert.equal(a.browser, b.browser);
    await a.done();
    await a.done();
    assert.equal(b.browser.connected, true, "the second end of one session closed the Chrome that another still uses");
    await b.browser.close(); // as when the user closes it
    await new Promise((done) => setTimeout(done, 300));
    const c = await keptChrome({ headed: false });
    assert.equal(c.browser.connected, true);
    assert.notEqual(c.browser, b.browser);
    await b.done(); // the old holder leaves late: the new Chrome is not its to close
    assert.equal(c.browser.connected, true);
    await c.done();
    assert.equal(c.browser.connected, false);
    ok("a session's end said twice leaves the others their Chrome; a Chrome that is gone is replaced, and a late leaver does not close the new one");
  }
  // The kept profile must be outside every repo, also when its folder is reached through a link.
  {
    const repo = join(scratch, "a-repo");
    mkdirSync(join(repo, ".git"), { recursive: true });
    mkdirSync(join(repo, "inner"));
    symlinkSync(join(repo, "inner"), join(scratch, "link-to-inner"));
    const before = process.env.BROWSER_DEMO_HOME;
    for (const home of [join(repo, "inner"), join(scratch, "link-to-inner")]) {
      process.env.BROWSER_DEMO_HOME = home;
      await assert.rejects(() => openDemo({ ...quick, signedIn: true }), /inside the repo/, home);
    }
    process.env.BROWSER_DEMO_HOME = before;
    ok("a profile folder inside a repo is refused, also when a link leads there");
  }
  // What a person cannot see is not a target: see-through, an option of a closed list, a thing in a hidden parent.
  {
    const demo = await openDemo(quick);
    await demo.page.setContent(`<p id="clear" style="opacity:0">Pay now</p><div hidden><p id="inside">Pay now</p></div>
      <select id="list"><option>Card</option><option id="opt">Pay now</option></select><button id="real">Pay now</button>`);
    assert.equal(await (await demo.find({ text: "Pay now" })).evaluate((el) => el.id), "real");
    // The list shows "Card": those are its words. The option that is not shown is not.
    assert.equal(await (await demo.find({ text: "Card" })).evaluate((el) => el.id), "list");
    // Words that a wrapper with no box of its own holds across two children: the thing round it is the target.
    await demo.page.setContent('<p id="holder"><span id="wrap" style="display:contents"><b>Pay</b> <i>later</i></span></p>');
    assert.equal(await (await demo.find({ text: "Pay later" })).evaluate((el) => el.id), "holder");
    await demo.page.setContent('<p id="clear" style="opacity:0">Only here</p>');
    await assert.rejects(() => demo.find({ text: "Only here" }, "the words", 400), /The demo stopped/);
    ok("a see-through thing, a thing in a hidden parent, and an option that is not shown are not targets");
  }
  // A start that fails half-way leaves no Chrome and gives its place back.
  {
    const places = join(tmpdir(), "browser-demo-sessions");
    const held = () => (existsSync(places) ? readdirSync(places).length : 0);
    const before = held();
    let opened = null;
    const failing = async (options) => {
      const { launch } = await import("./demo.mjs");
      opened = await launch(options);
      opened.page.evaluateOnNewDocument = () => Promise.reject(new Error("made to fail"));
      return opened;
    };
    await assert.rejects(() => openDemo({ headed: true, launch: (options) => failing({ ...options, headed: false }) }), /made to fail/);
    assert.equal(opened.browser.connected, false, "the Chrome of a start that failed must be closed");
    assert.equal(held(), before, "and its place given back");
    ok("a start that fails half-way closes its Chrome and gives its place back");
  }
  // A demo that speaks, recorded: the video has a sound track, and each sound starts when its caption showed.
  // The Mac's own voice is used here: it is quick, and it needs no model. (Skipped where there is no `say`.)
  if (process.platform === "darwin") {
    process.env.BROWSER_DEMO_VOICE = "say";
    const target = join(scratch, "spoken.mp4");
    const demo = await openDemo({ ...quick, record: target, narrate: true });
    await demo.page.goto(pageUrl);
    await demo.startRecording();
    await new Promise((done) => setTimeout(done, 1200)); // a second of quiet first, so the start of the voice can be found
    await demo.say("This is the first caption of a spoken demo.");
    await demo.say("And this is the second one, a little longer than the first.", "#name");
    const said = [...demo.spoken];
    assert.equal(await demo.close(0), target);
    delete process.env.BROWSER_DEMO_VOICE;
    assert.equal(said.length, 2);
    assert.ok(said[0].at >= 1200 && said[1].at >= said[0].at + said[0].ms, `the second caption showed before the first one's voice had finished: ${JSON.stringify(said.map(({ at, ms }) => [at, ms]))}`);
    const probe = spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name", "-of", "csv=p=0", target], { encoding: "utf8" }).stdout;
    assert.match(probe, /aac,audio/, `the recording has no sound track: ${probe}`);
    // Where the quiet ends is where the first voice starts.
    const heard = spawnSync("ffmpeg", ["-i", target, "-af", "silencedetect=noise=-45dB:d=0.4", "-f", "null", "-"], { encoding: "utf8" }).stderr;
    const first = Number((/silence_end: ([\d.]+)/.exec(heard) || [])[1]) * 1000;
    assert.ok(Math.abs(first - said[0].at) < 450, `the first voice starts at ${Math.round(first)} ms in the recording, and its caption showed at ${said[0].at} ms`);
    ok(`a spoken demo's recording has a sound track, and the first voice starts within half a second of its caption (${Math.round(first)} ms and ${said[0].at} ms)`);
  }
  // Kept sounds are their owner's only; a sound that was cut off is made again, not used; and a demo that was
  // asked to speak does not start when no voice can.
  if (process.platform === "darwin") {
    const { speak } = await import("./machine.mjs");
    const { soundFile } = await import("./lib.mjs");
    const sounds = join(scratch, "sounds");
    const made = await speak("A sound to keep.", "say");
    assert.equal(made.ok, true, made.how);
    assert.equal(statSync(sounds).mode & 0o777, 0o700);
    assert.equal(statSync(made.file).mode & 0o777, 0o600);
    assert.deepEqual(readdirSync(sounds).filter((name) => name.includes(".part.")), [], "no half-made file is left");
    // Half of a sound, where a kept one should be.
    const half = soundFile(sounds, "say", "A sound that was cut off.");
    const whole = await speak("A sound that was cut off.", "say");
    assert.equal(whole.file, half);
    writeFileSync(half, readFileSync(half).subarray(0, 2000));
    const again = await speak("A sound that was cut off.", "say");
    assert.equal(again.ok && again.ms, whole.ms, "the cut-off file was used, or the sound was not made again");
    // Nowhere to keep a sound: no voice can speak, and the demo says so before it opens a Chrome.
    const before = process.env.BROWSER_DEMO_HOME;
    process.env.BROWSER_DEMO_HOME = "/dev/null/nowhere";
    await assert.rejects(() => openDemo({ ...quick, narrate: true }), /no voice could speak/);
    process.env.BROWSER_DEMO_HOME = before;
    // A kept sound that someone made readable to all is made its owner's again when it is used.
    chmodSync(made.file, 0o644);
    await speak("A sound to keep.", "say");
    assert.equal(statSync(made.file).mode & 0o777, 0o600);
    // A spoken demo whose Chrome does not start gives its hold on the voice back.
    await assert.rejects(() => openDemo({ ...quick, narrate: true, launch: async () => { throw new Error("no Chrome today"); } }), /no Chrome today/);
    assert.equal(voicesInUse(), 0, "a demo that did not start still counts as one that speaks");
    ok("kept sounds are their owner's only; a cut-off sound is made again; a demo that must speak does not start without a voice, and one that fails to start lets the voice go");
  }
  // The set-up for the voice downloads nothing until it is told to: it says what is missing and stops.
  if (process.platform === "darwin" && process.arch === "arm64") {
    const empty = join(scratch, "no-voice-yet");
    const asked = spawnSync(process.execPath, [fileURLToPath(new URL("./voice-setup.mjs", import.meta.url))], { encoding: "utf8", env: { ...process.env, BROWSER_DEMO_HOME: join(empty, "home"), HF_HUB_CACHE: join(empty, "hub") } });
    assert.equal(asked.status, 0, asked.stderr);
    assert.equal(asked.stdout.split("\n").filter((line) => line.trim().startsWith("missing")).length, 2, asked.stdout);
    assert.match(asked.stdout, /about 0\.45 GB, from PyPI/);
    assert.match(asked.stdout, /about 0\.9 GB, from Hugging Face/);
    assert.match(asked.stdout, /Nothing was downloaded/);
    assert.equal(existsSync(empty), false, "the set-up made a folder without a yes");
    // --forget removes every kept sound, and nothing else: the voice itself stays.
    const kept = join(scratch, "to-forget");
    mkdirSync(join(kept, "sounds"), { recursive: true });
    mkdirSync(join(kept, "voice-env"), { recursive: true });
    writeFileSync(join(kept, "sounds", "abc.wav"), "a sound");
    const forgot = spawnSync(process.execPath, [fileURLToPath(new URL("./voice-setup.mjs", import.meta.url)), "--forget"], { encoding: "utf8", env: { ...process.env, BROWSER_DEMO_HOME: kept } });
    assert.equal(forgot.status, 0, forgot.stderr);
    assert.match(forgot.stdout, /1 kept sound was removed/);
    assert.deepEqual([existsSync(join(kept, "sounds")), existsSync(join(kept, "voice-env"))], [false, true]);
    // Half a download looks whole from outside (the folders are there). The set-up tries the voice, and says how to repair it.
    const half = join(scratch, "half-a-voice");
    mkdirSync(join(half, "home", "voice-env", "bin"), { recursive: true });
    writeFileSync(join(half, "home", "voice-env", "bin", "python"), "");
    for (const folder of modelFolders(join(half, "hub"), JSON.parse(readFileSync(fileURLToPath(new URL("../voice/models.json", import.meta.url)), "utf8")).revisions)) mkdirSync(folder, { recursive: true });
    const broken = spawnSync(process.execPath, [fileURLToPath(new URL("./voice-setup.mjs", import.meta.url))], { encoding: "utf8", env: { ...process.env, BROWSER_DEMO_HOME: join(half, "home"), HF_HUB_CACHE: join(half, "hub") } });
    assert.equal(broken.status, 1, broken.stdout);
    assert.match(broken.stdout, /could not speak[\s\S]*--yes/);
    assert.doesNotMatch(broken.stdout, /Narration is ready/);
    ok("the set-up for the voice says what is missing, how large, and from where, and downloads nothing without a yes");
  }
  // A signed-in window is not recorded unless asked; keepOpen is for that Chrome only.
  await assert.rejects(() => openDemo({ ...quick, signedIn: true, record: join(scratch, "a.mp4") }), /is not recorded unless that is asked for/);
  await assert.rejects(() => openDemo({ ...quick, keepOpen: true }), /keepOpen goes with signedIn/);
  await assert.rejects(() => openDemo({ ...quick, signedIn: true, keepOpen: true }), /keepOpen needs a window/);
  ok("a signed-in window is not recorded unless that is asked for by name");
  // A place for each session that has a window.
  {
    const places = join(scratch, "places");
    const [a, b] = [claimSlot(places), claimSlot(places)];
    assert.deepEqual([a.slot, b.slot], [0, 1]);
    a.release();
    const c = claimSlot(places);
    assert.equal(c.slot, 0);
    b.release();
    c.release();
    ok("each session takes a place of its own, and a place that is given back is taken again");
  }
} catch (error) {
  failed = true;
  console.error(`FAIL  ${error.message}`);
} finally {
  await new Promise((done) => setTimeout(done, 800));
  rmSync(scratch, { recursive: true, force: true });
}
console.log(failed ? "The deep check failed." : "The deep check passed.");
process.exit(failed ? 1 : 0);
