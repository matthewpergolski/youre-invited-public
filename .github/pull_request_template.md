<!--
The standard form of a pull request here. Keep every heading, in this order.
Plain words. One action per sentence. Say what a person sees, before you say what the code does.
How it is filled in: .claude/skills/implement-feature/SKILL.md, "Open a pull request".
-->

## TL;DR
<!-- Two or three plain sentences. What a person can see or do after this merges, and why it was asked for. No file names. -->

## Why
<!-- Open with the goal of the person who asked, and the problem it solves. Quote the ask, with its date. -->

## How it works
<!-- One Mermaid diagram of the idea: a sequence, the states, or the structure. Real names on the arrows. Then one sentence that says what to notice. -->

```mermaid
flowchart LR
    A[Before] --> B[After]
```

## Summary
<!-- What changed and why, as a short list. Then what was left alone on purpose. -->

## Subjective calls
<!-- Each choice that no check settles and a person could make another way (a word, a size, a design pick), with its reason. "None." where there is none. -->

## Files changed
<!-- Grouped by purpose, not one row per file when several serve one purpose. -->

| File | What changed |
|---|---|
|  |  |

## How to test

### Unit tests
<!-- The command, what the new tests cover, and the result of the last run. -->

### Smoke and integration
<!-- Checks that cross a border: the local server, the test schema in the database, a stand-in for an outside service. The command and its result, or "not needed, because ...". -->

### End to end
<!-- The browser tests, with the sizes they ran at, and their result. Then the demo's recordings (phone and desktop): `tools/demo.py publish` puts them here as soon as the automatic privacy checks pass, and the developer watches them on this page. A change to the site with no recording has the line `Demo: none, because <reason>`, on a line of its own; tools/check_demo.py looks for one or the other. Then the steps a person can do by hand on the site that has this change, in order, with what they should see. -->

## Review
<!-- Each finding of the independent review, with its answer: fixed, accepted, or rejected, and the reason. Nothing else. If no review was run, one line that says why. Do not name AI tools, models, or agent links here or anywhere else in the body. -->

## Not verified, and what needs a yes
<!-- What no check covered. Then the ask-first items: a new dependency, a database change, a secret, CI or deploy. "None." where there is none. -->

<!-- Merge: prefer squash (`gh pr merge --squash`). Never leave AI / bot Co-Authored-By trailers or Cursor/Codex committer lines. CI runs tools/check_merge_attribution.py; see docs/working/merge-attribution.md. -->
