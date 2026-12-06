---
name: architecture-map
description: Read a codebase and draw its architecture - a clickable page of its parts and how they talk, a diagram in the README that GitHub draws, and a fuller doc - all from one model file in which each part names the files it stands for. Use this whenever the user asks for an architecture diagram or map, asks how a system is put together, wants to agree an architecture before a build or a refactor, wants the README's diagram brought up to date, or after a change that added, moved, or removed a part of the system.
---

# An architecture map

A map of a system that a person can agree to: what it is made of, what talks to what, and which parts are built to be swapped. It is drawn from one **model file**, so the page, the README's diagram, and the doc cannot say different things. Each part in the model names the files it stands for, and a check refuses a part that points at nothing. That is what keeps the drawing honest.

Everything this skill needs is in its own folder (`<skill>` below). It can be copied into any repo as it is. It needs Node, and nothing else.

| File | What it is |
|---|---|
| `MODEL.md` | The form of the model file. Read it before you write one. |
| `assets/example.json` | A small made-up model, to copy the form from. |
| `scripts/build.mjs` | Checks a model, and makes the page, the doc, and the README block. |
| `scripts/model.mjs` | The rules, the layout, and the text for GitHub. `build.mjs` uses it. |

## 1. Settle the level and the views

If the repo already has a model (look for `docs/architecture.json`), read it first: you are bringing it up to date, not starting again.

Otherwise ask the user only what you cannot find out:
- **The level.** The whole system, or one part of it? One drawing cannot show both well. A view holds 8 to 16 parts; more than 24 is refused.
- **The views.** Only what is there now ("from the code"), or also what is planned? A planned view is a second view in the same model.
- **What is meant to be swapped,** if they have a view on it. Otherwise you find it in the code (step 3).

## 2. Read before you draw

Read the code, not only what is written about it. A README can be out of date; say so when the code disagrees with it.

- **What is deployed, and where:** the deploy settings, a container file, the scripts that start things. Each deployed unit becomes a frame.
- **Where a request comes in, and what it passes through** on its way to the data and back. This gives the lanes, left to right, and most of the wires.
- **What decides who may do what.** Is it one place, or spread about?
- **The data:** which store, reached how, and where the rules about the data live.
- **Outside services:** the names of settings tell you (mail, payments, analytics).
- **The people:** who uses it, in which roles.
- **The project's own words:** a glossary, decision records, the README. Use their words for the parts.

## 3. Write the model

Follow `MODEL.md`. What makes a model good:

- **A part is something a newcomer must know exists.** Name it by what it does, in the project's words.
- **Every part of a view that is read from the code names its files.** If you cannot name a file for a part, you do not know that the part exists.
- **Mark what you are not sure of** (`"unsure": true`). The page shows a question mark. An honest question mark is worth more than a confident guess.
- **Lanes run in the order a request travels:** people, the browser, the server, the data and outside services.
- **The order of the parts in a lane is yours, and it decides whether wires cross.** The layout gives each wire its own place on a box's side and tries the orders of the wires in each gap, but it does not move a box. Put a part next to what it talks to. When the build says that wires cross, try another order of the parts, or two columns, before you accept it.
- **A wire means "talks to", and it has a direction:** from the part that starts the talk to the part it calls. The page shows that direction on every wire, with an arrow and with dashes that move the way it runs, and says under the drawing that the answer comes back along the same wire. So write `from` and `to` the way the call goes, not the way the data comes back. When either side can start the talk, write two wires. Label a wire with what passes, in a word or two, or leave the label out.
- **"Built to be swapped" is a claim about the code.** Give a part a `swap` line only when the code has a real joint there: one module that everything else goes through, or one setting. Say how the swap is done. A part that could be swapped in theory, with work everywhere, is not built to be swapped.

## 4. Check, and build

```sh
node <skill>/scripts/build.mjs docs/architecture.json --html <scratch>/architecture.html
```

The options are read, the model is checked, and everything is worked out before anything is written. A fault is printed in plain words, nothing is written, and the exit code is 1: fix it and run again. Do not weaken a check to get past it; a part that names a file that is not there is a part to look at again.

For the repo itself, when the user wants the diagram kept there:

```sh
node <skill>/scripts/build.mjs docs/architecture.json --doc docs/architecture.md --readme README.md
```

- `--doc` writes the markdown doc: each view as a diagram that GitHub draws, and a table of its parts with their files.
- `--readme` rewrites only what is between two markers in the README. Put the markers in once, where the user wants the diagram (ask them), each on a line of its own, the first above the second:

  ```
  <!-- architecture-map:start -->
  <!-- architecture-map:end -->
  ```

- Both files are generated. Do not edit them by hand: change the model and build again.

## 5. Show it, and ask

The page is one file that needs nothing else, not even a connection. Open it for the user (`open <scratch>/architecture.html` on a Mac), or publish it privately when the environment has a way to (build it with `--fragment` when that place adds its own document round a page). Keep the page out of the repo: it is made on demand.

Then tell them what you were not sure of, and ask whether the map is right. A map is not finished until the person who knows the system has looked at it. The check proves that the files exist. It cannot prove that a description is true.

## 6. Keep it current

- After a change that adds, moves, or removes a part: change the model, and build again.
- Let the repo's checks run this, so a stale diagram fails them:

  ```sh
  node <skill>/scripts/build.mjs docs/architecture.json --doc docs/architecture.md --readme README.md --check
  ```

  With `--check` nothing is written; the exit code is 1 when the doc or the README block no longer matches the model, or when the model has a fault (a file it names was moved, for example).

## What goes wrong

- **"names X, which is not there".** The file moved, or the part was guessed. Look at the code again.
- **"The README has no pair of markers".** Put the two marker lines in, once.
- **A wire's label is not drawn.** There was no room for it beside its wire. It is still in the part's detail on the page ("Goes to", "Comes from"), and in the diagram for GitHub.
- **A name is cut short with "…".** It is too long for a narrow box. The full name is in the detail. Shorter names read better.
- **"wires cross" after a build.** No order of the wires could part them. Change the order of the parts in a lane: a part beside or right above what it talks to gets a straight wire. `node <skill>/scripts/build.mjs <model.json> --suggest-order` looks for a better order for a few seconds and prints it; it writes nothing. Do not write a search of your own. When some wires still cross, a wire that says little can go: its meaning stays in the part's words.
- **The drawing is crowded.** Fewer parts, or two views. A lane with `"cols": 2` holds two narrow boxes side by side. Two parts that a third leans on in the same way can be one part that names both sets of files.

## At the end, tell the user

1. What level and which views you drew, and from what.
2. The check's result, and each part you marked unsure.
3. Where the code disagreed with what was written about it.
4. What was written (the doc, the README block) and where the page is.
5. That the map waits on their own look.
