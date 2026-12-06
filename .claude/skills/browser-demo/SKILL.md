---
name: browser-demo
description: Show something happening in a real Chrome window, step by step, with a caption for each step - a demo of a piece of work, or a walk-through that shows the user how to do a thing on any site. Use this when the user asks for a demo, a walkthrough, a screen recording, or "show me how to ..." on a site, wants a pull request or a feature shown, or asks whether demos work on this machine. It checks the setup, runs a small test demo, drives the page, can speak its captions with a voice that runs on this machine, and can record a video.
---

# A demo in a browser

A demo lets a person see a thing happen, in the order they would meet it, in a real browser. A caption in a strip of its own under the page says what is happening; then a ring shows what the caption is about; and the demo stops with a plain message when a step does not happen. It is not a test, and it is the user's window to watch: it runs at the pace of a teacher, not of a machine.

Everything this skill needs is in its own folder (`<skill>` below is that folder). It reads nothing from the repo around it, so the folder can be copied into any repo as it is.

| File | What it is |
|---|---|
| `scripts/check.mjs` | The setup check. It installs nothing. |
| `scripts/selftest.mjs` | The test demo, on a small page that is part of the skill. |
| `scripts/demo.mjs` | The helper a demo script imports: `openDemo()`. |
| `scripts/deep-check.mjs` | The helper's own checks that need a real Chrome (no window). Run it after a change to the helper. |
| `package.json` | Names the browser library, for a repo that does not have it. |
| `scripts/voice-setup.mjs` | Says what the voice for narration needs, and downloads it after a yes. |
| `voice/` | The voice for narration: one speech package at one exact version, its lock file, the list of its models at fixed revisions, and the runner. |

## 1. Check the setup, every time

```sh
node <skill>/scripts/check.mjs
```

It prints one line for each need, and a verdict. A live demo needs the browser library (`puppeteer-core`), the Node that this library asks for (22.12 or newer for the one named here; the check reads the request from the library it finds, and says so when it cannot read its form), and a Chrome or Chromium. A recording also needs `ffmpeg`.

- The browser library is looked for in the skill's folder, then in the folder the command runs from. In a repo that already has it (for its browser tests, say), run the check and every demo **from that folder**, and no second copy is needed. Otherwise `npm install` in `<skill>` gets it.
- Chrome is looked for in `CHROME_PATH`, then in the usual places. A `CHROME_PATH` that points at nothing is reported as a fault: fix the setting.
- When something is missing, tell the user what, and the command that gets it. **Ask before you install anything**: it is their machine. A missing `ffmpeg` only matters when they want a video.

Do not go on to a demo with a failing check. Say what is missing and stop there.

## 2. Offer the test demo

When the user wants to see that demos work here (a first use, a new machine, a fix to the setup), run the test demo. It needs no app.

```sh
node <skill>/scripts/selftest.mjs --rehearse     # no window: every step must happen
node <skill>/scripts/selftest.mjs                # a window opens, at desktop size
node <skill>/scripts/selftest.mjs --size=phone
```

Rehearse first. Before the window opens, tell the user: a window will open; do not click in it; it takes about a minute. `--speed=0.5` is slower, `--speed=2` faster.

## 3. Make a demo of the user's work

When the project has demo rules of its own (a `demo` skill, a wrapper round this helper, a line in its notes), read them first: they say what may be shown, on which copy of the app, and at which sizes.

1. **Ask what to show, and for whom.** One feature, a change, a whole flow? Who watches: the user now, a reviewer later? Say back, in two or three lines, what was asked for and what the watcher will see, in order. Each item is something on the screen, not a file.
2. **Find how the app starts, and where it is safe to run.** Read the README, the project's notes, and its scripts. Use a local copy with made-up data. Never demo against a live site with real people's data unless the user says so in plain words; then change nothing there.
3. **Write a short script** in a scratch folder, not in the repo. It is disposable.

   ```js
   import { openDemo } from "<skill>/scripts/demo.mjs";
   const demo = await openDemo({ headed: !process.argv.includes("--rehearse") });   // the project's size, or a desktop
   const { page } = demo;
   try {
     await page.goto("http://127.0.0.1:3000/");
     await demo.say("You open the sign-up page.");
     await demo.say("Type a name here.", "#name");
     await page.type("#name", "Ada");
     await demo.say("Then press Join.", { text: "Join" });
     await (await demo.find({ text: "Join" })).click();
     await demo.expect("#welcome", "the welcome line");
     await demo.say("The page greets the new member.", "#welcome");
   } finally {
     await demo.close();
   }
   ```

   - Always `try` and `finally` with `demo.close()`: when a step throws, Chrome is closed and a recording is ended, not left running. `close()` never throws, so it cannot hide the error that stopped the script; it prints what went wrong at the end, and the script then exits with a failure. It gives the recording's path, or nothing when none was made.

   - `say(text, target)` is one step at a teacher's pace: the page comes to rest, the caption shows and is read, then the ring goes round the target and there is time to look. One idea for each caption, in plain words: short sentences, active voice, the same word for the same thing. Say what to look at, not which file made it. `say(text, target, { hold: 3000 })` looks 3 seconds longer.
   - A target is a selector (`"#name"`) or the words a person sees (`{ text: "Join" }`). Of several things with those words it takes the one that is seen and holds the least other text; of equals, the first on the page. Prefer words: they are what the watcher reads. A caption about a thing that is not on the page stops the demo.
   - `find(target)` gives the thing itself, to click or to type in.
   - `expect(selector, what)` stops the demo when the thing is not on the screen. Use it after every step that matters, so the demo cannot show a step that did not happen. A value that must be right (a total, a name) is checked in the script and stops the demo with `throw` when it is wrong.
   - Set the scene first, before the first caption: sign in, add the made-up data, skip an intro.
   - The order a person meets it.
   - **The size is the project's.** Use the sizes and the order that the project's own demo rules name. With none: a desktop (`openDemo()`), and a phone (`{ size: "phone" }`) only when the user asks or the work is for phones.
4. **Rehearse with no window** (`headed: false`, fast: `--speed=3`) until it ends without a stop.
5. **Show it.** Tell the user first: a window will open; do not click in it; about how long it takes.
6. **Clean up.** Stop what you started (your own process, by its number). Remove what the demo saved.
7. **Say what the demo did not show:** what only tests cover, and what is not verified at all. Then ask what to change. "Nice" is not a go for anything.

## 4. Show the user how to do a thing on a site

"Show me how to make a post on X." "Walk me through the settings of this dashboard." No repo is needed, and nothing is built: the demo is the answer.

1. **Say back the task** in one line, and the steps you expect, before a window opens.
2. **Look first, with no window** (`headed: false`): open the site, find each step's target by its words, and make sure every step is there. A site you cannot read without a sign-in needs the window of the next section.
3. **Write the script as in section 3,** one caption for each thing the user must do or notice.
4. **Stop before the step that changes something for other people or for the user's account:** a post, a message, a payment, a delete, a change of settings. Walk to the button, ring it, say what it does, and end there. Go further only when the user has said, for this step, to do it.
5. **Show it,** then say what you did not do and why.

## 5. A window that stays signed in

The demo never touches the user's everyday Chrome. When a site needs a sign-in, the demo uses a Chrome of its own whose profile is kept, so a sign-in made once in that window is there for the next demo:

```js
const demo = await openDemo({ signedIn: true, keepOpen: true });
await demo.page.goto("https://example.com/");
await demo.waitFor({ text: "Your account" }, "Sign in in this window. The demo goes on when you are in.");
```

These three rules are yours to keep; no tool can keep them for you:

- **Type no password and no code, ever.** At a sign-in page, `waitFor()` says what is needed and waits for the user to sign in themselves. Do not read a password from a file, the keychain, the clipboard, or the user's message.
- **Stop before a step that publishes, sends, buys, or deletes,** as in section 4. In this window such a step is done as the user.
- **Record nothing here unless the user asks for a recording of it.** `openDemo` refuses `record` with `signedIn`; `recordSignedIn: true` allows it, after their yes.

Use it only when the user asks for it or the site cannot be shown without it.

- **That Chrome has no address to join.** This program drives it through a channel of its own; there is no port and no file with an address that another program could use. That is not a wall against a hostile program that already runs as the user: such a program can do what the user can. A second script cannot use that Chrome while the first runs: put the signed-in sessions of one piece of work in one script.
- The profile is in the user's home folder (`~/.browser-demo/`, or where `BROWSER_DEMO_HOME` says), never in a repo; the helper refuses a folder inside one, also when a link leads there.
- `keepOpen: true` is for a demo with a window. When the demo ends, its Chrome ends too, and a plain Chrome window opens on the same profile, with nothing that drives it, at the front page of the site the demo was on. Only the front page: the rest of an address can hold a code or a token, and it would go on a command line. The user is still signed in there.
- Tell the user that the window is the demo's own, and how to remove what it keeps: close that Chrome, then delete the folder.

## 6. Several sessions at once

Each `openDemo()` is a session with a window of its own. A session has its own page, its own recording, and its own scratch files, and each window takes a place of its own on the screen (the places are noted in small files in the system's temporary folder). Signed-in sessions share the kept profile. `openDemo({ name: "search: pricing" })` writes those words in the corner of the strip and in front of the session's lines in the terminal, to tell the windows apart.

- One script can open several sessions (`await Promise.all([...])`) and drive them in turn. That costs what one demo costs.
- Sessions with a fresh profile are each a Chrome of their own, in one script or in several. Signed-in sessions share one Chrome, a window each, and must be in one script; a session that ends closes its own window and leaves the others.
- **Do not start more agents to drive more windows unless the user asks for that.** Each agent starts with none of this conversation and is paid for apart.
- Four windows on one screen are small, and nobody reads four captions at once. Say so when the user asks for many.

## 7. Record it, only when asked

```js
const demo = await openDemo({ headed: false, record: "<scratch>/demo.mp4" });
// ... open the page and set the scene ...
await demo.startRecording();
```

- The recording is the page and the caption's strip under it, not the address bar. It comes out as an `.mp4` that a plain player reads. It has no sound, unless the demo speaks (section 8).
- Start it only when nothing private is on the page. A project can name addresses that must never be recorded: `openDemo({ refuse: /[?&]token=/ })` makes `startRecording()` refuse while the address matches.
- A page can still print a secret (a link, a key, a real name). Look for that when you write the script.
- **The user watches every recording before it goes anywhere.** Open the file for them and wait for a yes. No yes: delete it. A recording is work they have not seen, and what is shared may be copied before it is taken back.
- Keep recordings out of the repo: a scratch folder, never a branch.

## 8. Narration, only when asked

A demo can speak its captions: `openDemo({ narrate: true })`. The voice runs on this machine. Nothing is sent to a service, and nothing is paid for. The captions stay on the screen, so a demo with the sound off loses nothing.

- **Offer it** for a recording that will be shared, and for a walk-through that the user wants to follow without reading. Do not turn it on unasked: a window that starts to talk is a surprise.
- **The voice.** On a Mac with Apple's own chip and `uv`, it is Chatterbox (MIT licence), once it is downloaded. Otherwise it is the Mac's own voice (`say`), which is part of every Mac. The setup check has a line that says which voice this machine has, and the demo says it again at its start.
- **Get Chatterbox: offer, and wait for a yes.** When the check's line says that Chatterbox is not downloaded, run `node <skill>/scripts/voice-setup.mjs`. With no option it downloads nothing: it says what is there, what is missing, how large it is, and where it comes from. Tell the user those facts and ask. On a yes, run it again with `--yes`; it downloads what is missing and speaks one test sentence into a file. With `--yes` it also repairs a download that was cut short. A demo downloads nothing by itself: without Chatterbox it speaks with the Mac's own voice.
  - From PyPI, through `uv`: the speech package and what it needs, about 0.45 GB, into `~/.browser-demo/voice-env`.
  - From Hugging Face: two models, about 0.9 GB together, into the Hugging Face cache in the home folder (`~/.cache/huggingface/hub`). This is a download that stays; "cache" is only that folder's name.
  - To remove it all: delete `~/.browser-demo/` and the two `models--mlx-community--…` folders in that cache.
- **Every version is fixed.** `voice/pyproject.toml` names the speech package at one exact version, `voice/uv.lock` fixes every package under it with a checksum, and `voice/models.json` fixes the revision of each model; the runner refuses a model that is not listed. Nothing is taken at "whatever is newest". To take a newer version: change the number, run `uv lock` in that folder, make a recording, and have the user listen to it before the change is kept.
- **How fast it is.** The model is loaded once, when the demo starts (about 3 seconds), and stays loaded until the demo closes. A new caption then takes about 1 second to make, for 2 to 6 seconds of speech. The Mac's own voice takes less.
- **A rehearsal is not needed for the voice, and it helps.** A demo is rehearsed in any case (section 3). With a voice, the rehearsal also makes each caption's sound, and a sound is kept. In the shown run and in the recording each voice then starts at once, with no pause before a caption. A demo that was not rehearsed still speaks: each new caption comes about a second late.
- **Why a sound is kept.** This model does not say the same words the same way twice. A kept sound is what makes the recording sound like its rehearsal.
- **Kept sounds hold what the captions said.** They are in `~/.browser-demo/sounds/`, in a folder and in files that only the user's own account can read, under a number made from the words, not the words. A sound that was not used for thirty days is removed.
- **To delete a demo is to delete every part of it**: the recording, the pictures taken from it, the kept sounds (`node <skill>/scripts/voice-setup.mjs --forget`), and the demo's script. Do this when the user asks to delete a demo, and when a demo of a signed-in or private page is done. Then say what was removed, and from where.
- **A step lasts as long as its sound.** The caption shows and the voice starts together; the ring and the look come when the voice has finished. A faster `--speed` does not cut a voice off.
- **Write a caption for the ear, in plain English.** Whole, short sentences. One action in each. Active voice. Common words, and the same word for the same thing all through the demo. No symbols that a voice reads badly (`#name`, `{ text }`, a file's path). A name of a button as its words: "the button that says Save".
- **A caption is spoken as written.** A name, a code, or an address in a caption is said aloud, is in the recording's sound, is in a kept sound, and is printed in the terminal (every caption is, with or without a voice). The rule for captions holds: nothing private.
- **In a recording the voice is in the `.mp4`,** each caption's sound at the moment its caption showed. The user hears a recording before it goes anywhere, as they watch it.
- Not here: a voice made from a person's recording. The model can do that; this skill does not use it.


## What goes wrong

- **A tap lands beside the button.** The ring scrolls the page smoothly. After a `say()` with a selector at high speed, wait about 0.7 s before a click, and check that the click did what it should.
- **The window is there but nothing happens.** A fresh Chrome can drop requests in its first seconds. Wait a few seconds after the start before the first page, or pass the project's own `launch` to `openDemo()`.
- **The ring is on the wrong thing.** The words are on the page more than once, and a larger thing holds them too. Name more of the words, or use a selector.
- **"The demo's own Chrome did not start".** It is still open from an earlier demo (a window that was left for the user), or another script is using it. Close its windows, then run again.
- **A window is not where the others are not.** A Chrome that a project starts in its own way may refuse to be moved; it keeps the place it has.
- **"The browser library is missing".** Run from the folder that has it, or `npm install` in `<skill>`.
- **Another program holds the port.** Start the app on a port of its own, and stop only what you started.
- **There is a pause before a caption.** The demo was not rehearsed, so each sound is made when its caption comes (about a second). Rehearse, and the shown run has every sound kept.
- **"No voice could speak", or "the voice could not speak a caption".** The demo did not start, or it stopped: it was asked to speak. With Chatterbox, the Mac's own voice takes over first, and the demo says so. Look at the message, then run `node <skill>/scripts/voice-setup.mjs`: it says what is missing.
- **A recording will not start.** `ffmpeg` is missing (the check says so), or the address matches `refuse`.
- **"The recording could not be made into an .mp4".** The message names the raw recording, which is kept. A demo that asked for a recording and never called `startRecording()` says so at the end and exits with a failure, not with a silently missing file.

## At the end, tell the user

1. What was asked for, in two lines.
2. The check's verdict, and each rehearsal's result.
3. What the demo showed, and where it stopped if it stopped.
4. What it did not show.
5. Where a recording is, when there is one, and that nothing was shared.
