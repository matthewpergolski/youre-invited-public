---
name: domain-modeling
description: Build and sharpen a project's domain model. Use when discussing codebase terminology, writing or editing a GLOSSARY.md, or proposing a decision record.
---

<!-- From mattpocock/skills at commit 4588b32 (MIT; see ../THIRD-PARTY.md). Changed for this repo: decision records follow this repo's rules and folder (docs/decisions/, CLAUDE.md) in place of docs/adr/ and ADR-FORMAT.md, which is not copied. -->

# Domain Modeling

Actively build and sharpen the project's domain model as you design. This is the *active* discipline: challenging terms, inventing edge-case scenarios, and writing the glossary and decisions down the moment they crystallise. (Merely *reading* `GLOSSARY.md` for vocabulary is not this skill: that's a one-line habit any skill can do. This skill is for when you're changing the model, not just consuming it.)

## File structure

Most repos have a single context:

```
/
├── GLOSSARY.md
├── docs/
│   └── decisions/                    ← this repo's decision records (rules: CLAUDE.md, "Decision records")
└── src/
```

If a `GLOSSARY-MAP.md` exists at the root, the repo has multiple contexts. The map points to where each one lives:

```
/
├── GLOSSARY-MAP.md
├── docs/
│   └── decisions/                    ← one place for every decision record
├── src/
│   ├── ordering/
│   │   └── GLOSSARY.md
│   └── billing/
│       └── GLOSSARY.md
```

Create files lazily: only when you have something to write. If no `GLOSSARY.md` exists, create one when the first term is resolved.

## During the session

### Challenge against the glossary

When the user uses a term that conflicts with the existing language in `GLOSSARY.md`, call it out immediately. "Your glossary defines 'cancellation' as X, but you seem to mean Y. Which is it?"

### Sharpen fuzzy language

When the user uses vague or overloaded terms, propose a precise canonical term. "You're saying 'account': do you mean the Customer or the User? Those are different things."

### Discuss concrete scenarios

When domain relationships are being discussed, stress-test them with specific scenarios. Invent scenarios that probe edge cases and force the user to be precise about the boundaries between concepts.

### Cross-reference with code

When the user states how something works, check whether the code agrees. If you find a contradiction, surface it: "Your code cancels entire Orders, but you just said partial cancellation is possible. Which is right?"

### Update GLOSSARY.md inline

When a term is resolved, update `GLOSSARY.md` right there. Don't batch these up: capture them as they happen. Use the format in [GLOSSARY-FORMAT.md](./GLOSSARY-FORMAT.md).

`GLOSSARY.md` should be totally devoid of implementation details. Do not treat `GLOSSARY.md` as a spec, a scratch pad, or a repository for implementation decisions. It is a glossary and nothing else.

### Offer decision records sparingly

This repo has its own rules for a decision record (an ADR), and they win over any other format: `CLAUDE.md`, "Decision records". In short:

1. Write one only when the choice is costly to reverse, and a person who clones the repo would undo it without the reason.
2. Only for how the system is built (architecture). That section's two tests decide, not this summary.
3. It goes in `docs/decisions/`, in that section's form, as `Status: Proposed`. Only the developer accepts it, after reading it. Never write `Accepted` yourself.

A decision that does not pass goes in the memory as a fact, with its reason: `memory add "..." --kind decision` (`--basis told` only for the developer's own words).
