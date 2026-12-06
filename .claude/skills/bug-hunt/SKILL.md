---
name: bug-hunt
description: Hunt the app for bugs, relentlessly, on a throwaway local copy - every kind of visitor, every look, both sizes and engines, odd input and odd use - keep each bug as a failing test, and stop when rounds find nothing new. Use when the developer asks for a bug hunt, to "crawl the app for bugs", "find every bug", or "relentless testing". Not for fixing a known bug (use tdd).
---

# Bug hunt

A hunt tries the product the way many different people would, keeps each bug it can repeat as a failing test, and stops when it finds nothing new. Then the developer reads the list and marks each find. The hunt fixes nothing.

What this skill needs from a project is in the project's `docs/working/skills.md`, under `bug-hunt`:

- the visitor kinds, the looks, the sizes, and the engines;
- the hunt's tool (its commands: start, plan, sweep, confirm, drop, round, end) and the page-wide checks it runs;
- the kit a find's test imports: each way in, late and failed answers, and the picture guard;
- how to set up the hunt's worktree, and where its list and the list of what is on purpose live;
- what a hunt may never touch.

A fact that is not there: ask the developer, then write the answer there. Do not guess one.

## The words

- **A lead**: something that looked wrong. It is not yet a find.
- **A find**: a lead with a test of its own that shows the one fault and fails 3 runs in 3. Only the tool's `confirm` makes a find, and it commits the test on the hunt's branch. A lead whose test passes or fails only sometimes is not kept.
- **A round**: one pass over part of the plan. The tool's `round` closes it, records what it tried, and says what the next round starts with.
- **Quiet**: a round with no new find.
- **The list**: one line for each find, newest first, with its test, its picture, and a place for the developer's mark. The tool writes it.

## 1. Set up a throwaway copy

The hunt runs on this machine only, on a local copy of the app with its own ports, its own test databases, and made-up data. Never on a shared site or a shared database. Mail and other outside services are stand-ins.

1. Run the project's load gate (the project's facts name it, under "The load"), and start when it opens. The gate does the waiting.
2. Make the hunt's worktree on a branch `hunt/<name>`, from the commit to hunt, as the project's facts say. The branch holds the finds' tests and nothing else. It is never merged as it is.
3. Run the tool's `start`, with the time limit (2 hours unless the developer set another). It builds the app and starts the list.
4. Read the list of what is on purpose. A lead that matches a line there is dropped, not kept.

## 2. The plan

Each item, for each visitor kind, at phone and desktop size, in each engine the project names:

- **The page-wide checks** on every page each visitor can reach, in every look, light and dark: no page error, no server error (5xx), no sideways scroll, words at 4.5:1, focus rings at 3:1 (the browser's own ring, `outline-style: auto`, is not measured: the repo's notes say why), every image loads, every control has a name. The tool's `sweep` runs them on each cell; a failing cell is a lead.
- **Odd input:** long and one-letter names, emoji, accents, other alphabets, blank lines, only spaces, pasted text with tabs and line breaks, one name typed twice.
- **Odd use:** a double tap on each button that sends, Back and reload in the middle of an edit, two tabs, a slow answer, an answer held while the person goes on, a failed answer, no network, an old tab after a change from elsewhere, the keyboard alone, 320 px wide.

The tool's `plan` prints the items and which rounds tried each. The first round is the sweep. Each later round starts with what no round has tried, then tries each item again in another visitor, size, or engine.

## 3. A round

1. Pick the round's items from `plan`. Write a try for each: a throwaway browser script in the hunt's folder that the project's facts name, which does what a person would and runs the page-wide checks after each step. A try is not committed.
2. Run the tries. Read each failure, each picture, and each odd thing in the output. Each is a lead.
3. For each lead, in turn:
   1. Read the list of what is on purpose. A match: `drop <slug> --why "on purpose: <line>"`.
   2. Ask whether a person would call it wrong. A measuring error, a check that is too strict, or a choice the code states on purpose: `drop <slug> --why "<what it is>"`.
   3. Otherwise, write the find's test: one test, in `<hunt folder>/<slug>.spec.ts`, with the kit's `test`. It takes the shortest path to the fault and asserts what a person should see, so it is red now and goes green when the fault is fixed. Its title says the right behavior.
   4. `confirm <slug> --project <size and engine> --what "<what a person meets>" --steps "<the steps>"`. Not kept: make the test fail every time, or drop the lead with why.
4. One fault, one find. A fault seen in several cells is one find; the test takes the simplest cell, and `--what` names the others.
5. `round --tried <items>`. Do what it says: go on, or stop.

Hunters run side by side under the load gate (`implement-feature`, "Running agents"), each in a worktree of its own on the same commit, so each has its own ports and databases. The lead takes each kept test onto the hunt's branch, and keeps the one list.

## 4. The stop rule

The hunt stops after 3 quiet rounds in a row, or at its time limit, whichever comes first. The tool's `round` says which. Do not stop early because a round felt thorough. Then run `end`: it writes what the hunt cost.

## 5. The hand-off

Show the developer the list: the count of finds, one line each, and what the hunt cost. Ask them to mark each find **fix**, **on purpose**, or **later**. Nothing is fixed before that.

- **On purpose:** add one line to the list of what is on purpose, so the next hunt drops it.
- **Fix:** one pull request for each area, through the project's normal path for a feature (the `implement-feature` skill), with the find's failing test first.
- **Later:** it stays on the list, and its test stays on the hunt's branch.

## What a hunt never does

- Touch a shared site, a shared database, real people's data, or a setting's value. Send mail.
- Keep a picture or a line that shows a secret, a code, a real name, or an address. The kit's picture guard refuses such a picture; a line says the kind of thing, never the value.
- Fix a find, or merge the hunt's branch.
