---
name: release
description: Release what is on the working branch to prod, with a version number, a tag, a GitHub release, and a check of prod. Use this whenever the developer says to release, ship, promote, "push to main", "put this on prod", or "let's go to prod", and whenever they ask what a release needs or what is waiting on dev. Also use it to roll a bad release back.
---

# Release to prod

A release is the one step that the people who use the product can see, so it has a fixed order and the developer's go every time. The order exists because each step has been forgotten once: a setting that prod did not have, a check that ran on the wrong commit, a release with no record of what was in it.

Project facts (the branches, the sites, the commands) are in `CLAUDE.local.md` and `memory-bank/notes/howto.md`. This skill names the steps.

What this skill needs from a project is in the project's `docs/working/skills.md`, under `release`:

- who uses the product: the people a release is for;
- each place where the version number is written;
- where a site shows the version and the commit it was built from;
- the check of prod: what to read, the one made-up record to save and remove, what to count, and what must never change;
- how to put the deployment before this one back;
- the command that publishes a recording;
- the command that checks that each change in a release names its demo.

A fact that is not there: ask the developer, then write the answer there. Do not guess one.

## 1. Look before anything else

- The working tree is clean, and the working branch equals its remote.
- The memory check that `CLAUDE.md` names passes. Read `memory-bank/notes/status.md`: what is waiting, what is unverified.
- Every check on GitHub passed for the head of the working branch: `gh run list --commit $(git rev-parse HEAD) --json name,status,conclusion`. Each run must be completed with success. No run for that commit is not a pass: wait for one.
- No open pull request is half merged, and no worktree's work is on the working branch by accident.
- The demo check passes over what the release carries, with the command the project's facts name. A missing demo stops the release. The link or the reason goes into that pull request's body, and then the check runs again. A reason that clears a stop comes from the developer or the pull request's author, not from an agent alone. Do not narrow the range to get past it: only the developer can decide that.

Stop and say so if any of these is not true.

## 2. Say what is in it

List what is on the working branch and not on prod: `git log --oneline <prod-branch>..<working-branch>`. Then write it for a person, in three groups:

- **New:** what a person who uses the product can now see or do.
- **Fixed:** what was wrong and is right now.
- **Behind the scenes:** tools, tests, notes. One line.

Each line names its pull request. A release with nothing in the first two groups is still a release; say that nobody who uses the product will see a change.

## 3. Name what prod needs first

Read the spec of each feature in the release (`memory-bank/notes/specs/`), under "Ask-first items". Prod must have each of these before the code that needs it:

- **A database change.** Apply it to prod's schema, on the developer's yes for that change. Test and dev first. It must work with the code that is on prod now as well as with the new code: add, do not rename or remove, in the same release. If it cannot, write down how to undo it before you apply it. A rollback of the code (step 10) does not undo the database.
- **A migration on a prod that has real data.** In this order, on the developer's yes:
  1. Read prod first: the migration plan with prod's address, the counts, and whatever the migration moves.
  2. Run it with every setting it reads set to prod's own value, never printed. A local settings file fills in what is missing with another site's value. The project's facts name the settings.
  3. Verify what it wrote from a setting, in the database, by a comparison that prints no value.
  4. Migrate before the push in step 7, never after.
  5. Make the first record that the code before this release cannot live with only after step 8. A rollback is not safe after that.
- **A setting or a secret.** The developer loads secrets himself; give him the exact command. Do not look for a way to write a secret yourself.
- **Anything else a spec lists.**

Code that arrives before its setting must fail safe. Say what a person who uses the product will see until the setting is there.

Before the push in step 7, look again: read each thing where it can be read (the names of prod's settings, a row or a column in prod's schema). If one is missing, do not push on the strength of a plan. Either wait for it, or tell the developer what will be seen without it and get their word that the code goes first.

## 4. Choose the version

Three numbers, read loosely: this is a site, not a library.

- A release with something under **New** raises the middle number: `0.1.0` to `0.2.0`.
- A release with fixes only raises the last: `0.2.0` to `0.2.1`.
- The first number stays `0` until the developer says the app is settled.

Write the number in each place that holds it; the project's facts name them. When there is more than one place, a test must fail if they differ. Commit that on the working branch as "Release v<number>", push, and wait for every check on that commit, as in step 1. Then run the demo check again. That commit must change nothing but the places that hold the number, or the check stops on it.

## 5. Run the full check pass

The whole pass, from the how-to (`memory-bank/notes/howto.md` is its index), on the commit to be released, and the demo check of step 1 again on that commit. It includes the full browser run on every engine and size, with the command the project's facts name, at that commit: a pull request runs only the browser tests for what it touched. Report each command and its result. Do not release with a failing check.

## 6. Stop for the go

Show the developer: the version, the three groups from step 2, what prod needs from step 3, and what is still unverified. Then wait for an explicit go for this release.

A go given before, for another list of changes, does not count. A reply that only answers a question is not a go.

## 7. Release

Move the prod branch to the working branch, as a fast-forward, and push:

```sh
git checkout <prod-branch> && git merge --ff-only <working-branch> && git push origin <prod-branch> && git checkout <working-branch>
```

A fast-forward keeps the two branches on the same commit, so what was checked is exactly what is released. If it is refused, the prod branch has a commit the working branch does not: stop and say so.

## 8. Check prod

Wait for the deployment. Read the version and the commit where the site shows them: it must be the one just released.

Check prod the way the project's facts, `CLAUDE.local.md`, and `memory-bank/notes/howto.md` describe:

- Read only, at phone and desktop size when the product has pages: what is new, and that each kind of person sees what that person should, and no more.
- One made-up record, saved and removed, to prove that the product's main save still works. The project's facts say which record, and how it is named so that nobody takes it for real.
- Count the real data before and after. The project's facts say what to count. The counts must be equal.

Never change real data on prod. Say plainly what you could not check.

## 9. Record it

Tag the released commit, which is the prod branch's head after step 7, and write a GitHub release:

```sh
git tag -a v<number> -m "v<number>" "$(git rev-parse origin/<prod-branch>)" && git push origin v<number>
gh release create v<number> --title "v<number>" --notes-file <scratch>/notes.md
```

The notes have one form:

```markdown
## New
## Fixed
## Behind the scenes
## Demos
## How it was checked
## Not verified
```

Take the first three from step 2. Under **Demos**, list the recordings of the features in this release (each feature's pull request holds their addresses), and the release's own demo when there is one. For that demo, follow the `demo` skill, "Record it", in its order: make the files to watch, the developer watches each one and says yes, and only then attach them to this release (the project's command that publishes a recording, with this release's tag, once the release exists) and add the addresses to the notes. Never attach a recording the developer has not watched; with no yes, the notes say that the demo was shown and not recorded. Take "How it was checked" from steps 5 and 8, and the last from the specs and from what step 8 could not cover. The GitHub releases are the changelog; do not keep a second one.

## 10. If prod is wrong

Roll back first, then find the cause. Put the deployment before this one back, the way the project's facts say. Where the service that runs the site keeps earlier deployments, that takes seconds and needs no new build.

A rollback does not undo a database change or a setting. That is why step 3 asks for a database change that the older code can live with. Say what state the data is in, and undo the database change only by the way written down in step 3.

Then fix on the working branch, through the normal steps, and release again as the next version. Do not repair prod by hand, and do not skip the checks because prod is down.

## 11. Update the notes

Run `memory add "..." --kind event --basis seen` once: the version, the commit, the developer's words of go, what the prod check touched. Rewrite `memory-bank/notes/status.md`. Add a decision (`memory add "..." --kind decision`) only if one was made. Run the memory check.

## What to tell the developer at the end

1. The version, and what a person will notice.
2. The prod check: what ran, what it showed, what it touched and removed.
3. The link to the GitHub release.
4. What is waiting on them.
