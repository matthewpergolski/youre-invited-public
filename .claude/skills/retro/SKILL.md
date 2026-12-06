---
name: retro
description: "Conduct a retrospective on a coding session."
disable-model-invocation: true
---

<!-- From mattpocock/skills at commit 4588b32 (MIT; see ../THIRD-PARTY.md). Changed for this repo: step 2 says where a session's record is; step 4 says what happens to a candidate; step 2 also says to quote nothing from a record; the section "In this repo" is new. Nothing was taken out. -->

The user has asked for a **retrospective**. You are suggesting improvements to the coding agent's **environment** to improve future runs.

## Steps

1. Call the Skill tool with `writing-for-agents` for the writing style guide.

2. Read the primary sources for the session the user specifies. This may mean searching through session logs on this machine. If the user doesn't specify a session, default to the current one.

   Claude Code keeps each session's record as one file of JSON lines under `~/.claude/projects/`, in a folder named after the path of the checkout the session ran in. Do not build that name: list the folders and take the one that ends with the checkout's own name (slashes, and some other characters, are written there as dashes). A session that ran in a worktree is under that worktree's name, not the main checkout's. A long record is too large to read whole: first measure it with a short script (the commands that failed or timed out, the edits that were refused, what was tried more than once, the largest outputs), then read the moments that the numbers point at.

   A record holds whatever the session saw: the codes of links, the values of settings, an address, names, what a person typed into the product. None of that leaves the record, in any form: not as a quote, not in your own words, not in part, and not as a hint of how a value is made. This holds in the chat and in every file, the memory bank included. Let the script print counts and the kind of each event, not the text of a command or its output. Name only the kind of thing and that it happened: "a link's code was printed", never the code; "a reply was read", never what it said or whose it was.

3. Look for candidates for improvement in these categories.

- **Navigation**: how easy was it for the agent to find the right files? Are there hidden dependencies between files? Would a **navigation pointer** make it easier? _Use when_ the session took a long time to find a piece of information.
- **Automated checks**: are there automated checks that could catch errors the agent made? Linting, typing, tests, filesystem linters? Read the repo's own check command first (its `package.json`/build-tool `lint`/`check` scripts, its CI workflow), so a check that already exists but sits unwired or silently broken is the finding, not a reinvention. A repo with no **guardrail** (no pre-commit hook and no CI job running its lint/typecheck/test command) is itself a finding: an un-linted repo is a standing missed opportunity, not a neutral default. _Use when_ the agent made a mistake an automated check could have caught, or the repo has no guardrail at all.
- **Coding standards**: should the **reviewer agent** be given a new rule to enforce? Should an existing rule be removed or clarified? Classify the violation first: a **mechanical** one (a fixed syntactic pattern, a banned API, an import shape, a file-location rule) gets a deterministic check, full stop: a custom rule in the repo's own linter, a new pre-commit hook, or a new CI job, whichever the repo's language and existing guardrail make cheapest. Default to building the check over writing the rule. Reserve `CODING_STANDARDS.md` for genuine **judgement calls** (cross-file consistency, "matches the surrounding style," anything no guardrail could ever substitute for). _Use when_ the reviewer agent failed to catch a mistake.
- **Global AGENTS.md**: are there any steering instructions that should be moved to coding standards (or automated checks) instead? _Use when_ the AGENTS.md file is particularly large - in the repo OR the user's global scope.
- **Tool economy**: did the agent make expensive tool calls that could be streamlined? Is there any custom tooling (CLI's, MCP's) that is particularly token-inefficient? _Use when_ the agent made an expensive tool call.
- **No-ops**: look for instructions in steering files that don't modify the agent's behavior. _Use when_ the steering files are large and unwieldy.
- **Information access**: look for opportunities to increase the agent's access to information. Teeing dev server logs, readonly access to third-party services. _Use when_ a crucial piece of information was not available to the agent.

4. Present these candidates to the user, in order of severity.

   Change no code, no check, and no rule. A candidate that the user picks goes through this repo's normal path: a small change, or a feature with its spec. A hook, a CI job, and a new dependency each need a yes of their own (`CLAUDE.md`, "Ask first"). The one thing you may write is a note: after the user has seen the candidates, list the ones not yet decided in the memory bank's roadmap, so the next session finds them. The memory bank is local and is not tracked.

## In this repo

- **The checks that exist.** Read them before you propose a new one. The project's `docs/working/skills.md` lists them under `retro`. With no such list, read the repo's own check commands, its push hook, and the workflows in `.github/workflows/`, show the user the list you found, and write it there only after they have said it is whole. Do not treat your own list as the project's.
- **What every session reads.** Claude Code loads `CLAUDE.md`, `CLAUDE.local.md`, the user's own global rules, and the index of the agent's own memory. It does not load `AGENTS.md`, which is for other agents' tools and points at `CLAUDE.md`. The reference below says that `AGENTS.md` is pushed into every agent's context: for this repo, this list is the one that holds. The memory bank's notes that are read by default (`CLAUDE.md`, "Memory bank") are read by rule, not by the tool. Count both kinds when you judge the size of the steering files, and look for no-ops in both.
- **The reviewer.** There is no reviewer agent with a standards file here. The reviewer is the independent review of `implement-feature` (step 8), which works from a prompt written for each feature. A rule for the reviewer is a candidate to add to that step, or to start a `CODING_STANDARDS.md` with: say which, and let the user choose.
- **Roles.** Name roles in what you write ("the developer", "the lead agent"), not people.

## Reference

### Implementation vs Review

Remember that all work goes through two stages: implementation and review. The implementation agent has the most **context pressure**. They are responsible for exploration, writing code, and debugging failures.

The review agent has the least context pressure - it receives a diff, so no exploration needed. It often does not need to write code or debug.

This means that the review agent should be responsible for imposing coding standards, not the implementation agent.

### Files

You have access to several files in the repo:

- `CLAUDE.md`/`AGENTS.md`: these files are pushed to the context window of any agent working in this repo. They should be used incredibly sparingly, usually only for **navigation pointers** to other files.
- `CODING_STANDARDS.md`: this file is read during review, not implementation. Add **navigation pointers** to docs folders if the standards file gets more than 1,000 lines long.
- Docs: use docs as references files, pointed to by other files. Look for existing docs before writing new ones.
- Skills: use skills for docs (since their description goes into the agent's context window), or for user-invoked commands. Follow the advice in the `writing-for-agents` skill.
