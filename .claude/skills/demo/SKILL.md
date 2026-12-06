---
name: demo
description: Show the developer a finished piece of work - the ask, the need, what was built, the checks, and then a browser-driven walk through it in a visible window. Use this whenever the developer says "demo", "show me", "walk me through it", "let me see it", or "what did we build", and offer it after a feature lands on dev and before a go for prod, also when they did not ask.
---

# Demo a piece of work

A pull request says what changed. A demo lets the developer see it happen, in the order a person would meet it, and decide with their own eyes. It answers three things in turn: what was asked, why it was needed, and whether it does that.

A demo is not a test. The tests prove the edges; the demo shows the middle. But a demo must not lie: if a step does not happen, it stops and says so.

Project facts (how to start the local preview, the ports, what may be touched on which site) are in `CLAUDE.local.md` and `memory-bank/notes/howto.md`.

What this skill needs from a project is in the project's `docs/working/skills.md`, under `demo`:

- who uses the product, and the order in which they meet it;
- the project's wrapper on the `browser-demo` helper, when it has one, and the folder that has the browser library;
- where a demo may run, and where never;
- the made-up people and data that may be on the screen;
- what a recording must never show;
- the command that publishes a recording, and the command that removes one.

A fact that is not there: ask the developer, then write the answer there. Do not guess one.

## 1. Find what to show

Name the work: a feature, a pull request, or "everything on dev that is not on prod". Read its spec in `memory-bank/notes/specs/` and its pull request. If several features are waiting, demo them one at a time, in the order a person who uses the product would meet them.

## 2. Say the ask and the need, before anything moves

In the chat, in plain words, short:

- **The ask.** The developer's own words, quoted from the spec.
- **The need.** What was wrong or missing before, in one or two sentences. What a person had to do, or could not do.
- **What you will see.** Three to five things, in the order of the show. Each is something on the screen, not a file.

This is the part the developer asked for most: understand the ask and the need first.

## 3. Run the checks that need no eyes

Run them now, not from memory, and give one line each with the real result:

- the unit tests;
- the smoke and integration checks that fit the work (the local server answers; the test schema of the database; a stand-in for an outside service);
- the feature's own browser test, headless.

Say which behaviors these cover that the show will not: the refusals, the limits, the races. A failing check stops the demo: say what failed and do not go on to the show.

## 4. The show

How a browser demo works (the setup it needs, the helper, the traps) is the `browser-demo` skill, which can be used in any repo. Run its setup check when a demo has not run on this machine yet, from the folder that has the browser library: `node <skill>/scripts/check.mjs`. This skill adds what is this project's own: what to show, where, and with whom.

A script for a window is disposable. A recording comes from a story when the project has stories ("Record it", below).

Write a short script for this demo in the scratch folder. It is disposable: do not commit it. Import `openDemo` from the project's wrapper on that skill's helper, when the project has one. A wrapper holds what is the project's own: its start of the browser, its standard size, and the addresses that must never be recorded. With no wrapper, import it from the helper itself (`<skill>/scripts/demo.mjs`).

```js
import { openDemo } from "<the project's wrapper, or the helper>";
const demo = await openDemo();   // the project's standard size; run again at the other size
await demo.say("You are signed in. This is your own page.");
await demo.page.goto(startAddress);
await demo.say("Press Try it. Nothing you do next is saved.", "#try-it");
await demo.page.click("#try-it");
await demo.expect("#trial-banner", "the banner that says nothing is saved");
await demo.close();
```

- `say(text, selector)` puts a caption on the screen, rings the thing it is about, and waits long enough to read it.
- `expect(selector, what)` stops the demo, with a plain message, when the thing is not on the screen. Use it after each step that matters, so the demo cannot show a step that did not happen.
- The window is visible and slow on purpose. `--speed=0.5` in the command makes it slower, `2` faster.

Rules for the show:

- **Where.** The local preview by default. The dev site when the work needs something only it has (real email, the database). Never prod.
- **Who.** Made-up people and made-up data only; the project's facts name them. Leave the site as you found it: remove what the demo saved.
- **Sizes.** A phone first, then a desktop. Both looks when the work has a look of its own.
- **Order.** The order a person meets it. Start from the link they would open.
- **One idea per caption.** Say what is happening and what to look at. No file names.
- **Before it starts**, tell the developer: a window will open; do not click in it; it takes about so long.

### Record it, and keep the recording on GitHub

A demo of a feature or of a release is also recorded, so the pull request and the release can link to it and the developer can watch it later.

**When the project's facts name a command that records a story, use that command, and write no script.** A story is a browser test with captions, kept beside the tests, so a story that breaks fails the suite. The facts say where a story lives, and which commands record it and attach it. A story's opening (a spoken TL;DR, who it is for, and how it works) comes first and is required, and the tool sets the pace: write the words and the plain actions, and no set times. The command records both sizes, speaks the opening and the captions, and checks the screen at each caption. It prints the files and the command that attaches them. **Run that command at once.** The tool's privacy checks pass before anything is sent, and a recording that fails one is not attached. The developer watches the video on the pull request. On a no, run the project's command that removes a video, and record again. Do not wait for a watch before you attach a pull request's demo, and do not leave a recording on this machine with no attachment. A builder without this machine's voice owes the recording to the lead. A release's own demo keeps the order below: the release skill holds it. For a pull request's demo, this rule wins over the `browser-demo` skill's rule that a person watches first.

With no such command, write a script. A script has no automatic privacy checks, so the order below holds for it. Recording needs no window:

```js
const demo = await openDemo({ headed: false, record: "<scratch>/phone.mp4", narrate: true });
await demo.page.goto(startAddress);   // an address that holds a secret is in the address bar here: not recorded
// ... wait until the page has taken the secret out of the address bar ...
await demo.startRecording();          // refuses while the address matches the project's pattern
```

Record at phone size and at desktop size, at the speed a person can read.

**A recording speaks its captions** (`narrate: true`), with the voice that runs on this machine: the `browser-demo` skill, "Narration". Do this without being asked; the developer expects it. Rehearse the demo once first, with the voice and no window, so that each caption's sound is made and starts with its caption. Write each caption for the ear: whole, short sentences, and no sign that a voice reads badly. The show in a window does not speak unless the developer asks for it: a window that starts to talk is a surprise.

Then, for a script or a release's own demo, in this order:

1. **The recorder gives the files to watch:** each recording is an `.mp4` that a plain player reads, in the folder it prints. Nothing has gone to GitHub.
2. **The developer watches them and says yes.** Open each `.mp4` for them (`open <folder>/phone.mp4`) and wait. Silence, or "nice", is not a yes. On a no, delete the files; nothing was published.
3. **Only after the yes, attach them** to a release on GitHub, with the script when a script made them. Use the project's command that publishes a recording, when its facts name one. With none:
   ```sh
   gh release upload <tag> <scratch>/phone.mp4 <scratch>/desktop.mp4 <scratch>/demo.mjs
   ```
   A feature's recordings go to the one release that the project keeps for demos. A release's own demo goes to that release, after it exists. Then confirm that GitHub shows each file, remove the files from this machine, and put the address of each file in the pull request ("How to test", "End to end") or in the release notes ("Demos").

Why the yes comes first here: a recording with no automatic check is published work that nothing has looked at, and what is sent to GitHub may be copied before it is deleted.

The release's files are kept by GitHub, outside the repo's history, and each one can be deleted on the release's page at any time. Keep the local file until GitHub shows the copy. Do not put a recording on a branch: a branch is history, and history is copied to every clone and is hard to take back. A click on a release's address downloads the video; it does not play in the page. Only a file uploaded for the page plays there (`gh pr edit --attach`, alone in its paragraph), and GitHub gives no command that deletes such a file: removing it takes it off the page, and the file stays at its address until GitHub Support deletes its bytes. A person with write access may be able to delete a revision of the body in the web page, which takes the address out of the edit history; this was not checked.

A recording shows only what the show may show: the local preview, made-up people, no secret, no real name. The project's facts name the pages and the values that must never be in one: do not open such a page in a recording. A tool can refuse a file that holds a secret, but it cannot see the picture; the developer's own watch, on the pull request, is the last guard. Watch for the address bar: the page's own address is not in the picture, but a caption or a page that prints an address would be.

When the work has nothing to see (a tool, a check, a rule), there is no show. Say so, and run the tool in front of them in place of it: the command, and its output.

## 5. Say what the show did not show

- What is covered by tests only.
- What is not verified at all.
- What is switched off, and what it waits for.

## 6. Ask

End with the choices that are the developer's: what to change, and whether it may go further (to dev, or to prod with the `release` skill). Do not take silence, or "nice", as a go.

## What to tell the developer at the end

1. The ask and the need, in two lines.
2. Each check and its result.
3. What the show covered, and where it stopped if it stopped.
4. What was not shown or not verified.
5. What is waiting on them.
