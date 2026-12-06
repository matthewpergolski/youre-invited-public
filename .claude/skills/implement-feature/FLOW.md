# The flow of one feature

A picture of `SKILL.md`, for a person who wants to see the whole path at once. The steps in `SKILL.md` win if the two disagree. Most boxes name their step. The yellow diamonds are the developer's own decisions.

```mermaid
flowchart TD
    ask([The developer asks for a change]) --> small{"0. Small change?<br/>one or two files, no rule,<br/>schema, secret, or security"}
    small -- yes --> short["Small-change path: no spec, no builder.<br/>A pull request, then the same review"]
    short --> review
    small -- no --> spec["1, 3. The lead reads the notes,<br/>adds a draft queue line,<br/>and writes the spec"]
    spec --> yes{"4. The developer<br/>says yes to the spec?"}
    yes -- "not yet" --> spec
    yes -- yes --> slot{"No open feature<br/>on the same files?"}
    slot -- no --> waits["Waits until that<br/>feature merges"] --> slot
    slot -- yes --> tree["2. The lead makes a separate<br/>copy of the code (a worktree)"]
    tree --> build["5-7. A fresh builder (or the lead):<br/>tests first, logged checks, the picked<br/>browser run when the load gate opens,<br/>merges the working branch in and runs<br/>the checks again, a draft pull request,<br/>a recording when the lane asks"]
    build --> read["7. The lead's read:<br/>the change against the spec"]
    read --> review["8. A fresh reviewer, as deep as the lane:<br/>reads the change and the logs,<br/>one check per area, mutants; a security review when access,<br/>cookies, codes, or mail change"]
    review --> verdict{"Verdict"}
    verdict -- "only lows" --> later["9. Each low goes to<br/>the memory (memory add)"] --> ready
    verdict -- "fix first" --> fix["9. The lead answers each finding,<br/>a fresh agent does the fixes<br/>(a small round: the builder's agent)"]
    fix --> recheck["9. A fresh check of only what<br/>the round or the merge-in changed"]
    recheck --> verdict
    verdict -- merge --> ready["10. The lead marks it ready<br/>(gh pr ready): GitHub runs the checks"]
    ready --> gate{"10. GitHub's checks pass<br/>on the last commit?"}
    gate -- no --> fix
    gate -- yes --> moved{"10. The working branch<br/>moved since the review?"}
    moved -- yes --> mergein["10. A fresh agent merges it in<br/>and runs the picked browser run"] --> recheck
    moved -- no --> askyes{"Ask-first item (migration,<br/>package, secret)?<br/>The developer says yes"}
    askyes -- "not yet" --> waityes["Waits for the developer"] --> askyes
    askyes -- "yes, or none" --> merge["10. The lead applies any migration on dev,<br/>then merges it as one commit,<br/>pinned to the commit that the last<br/>review or fresh check passed"]
    merge --> devsite["10. The lead checks the dev site<br/>after it deploys"]
    devsite -.-> batch["6. After a batch of merges:<br/>the batch run, every engine<br/>and size, on dev's head"]
    devsite -- "small-change path" --> shortdone(["Stops: on dev"])
    devsite -- "full path" --> hand["12. Hand back: the spec gets its landed line,<br/>the copy is removed, status and log updated"]
    hand --> prod{"11. The developer's<br/>go for prod?"}
    prod -- "not now" --> stays(["Stays on dev"])
    prod -- go --> release(["The release skill: the full<br/>browser run at the release commit first"])

    classDef dev fill:#fde68a,stroke:#b45309,color:#111
    class yes,askyes,prod dev
```

What to notice: the developer decides three things, the yellow diamonds: the spec, each ask-first item, and the go for prod. They can also say no to a recording on the pull request at any time. Every other step is the lead's or an agent's. A pull request stays a draft until its review says "merge", so GitHub runs no checks on the work in between. Each round of work goes to a fresh agent (a small fix round may go back to the builder's), and no change merges until a reader who did not write it has said "merge" about its last commit. Each change gets a lane (step 0) that sizes its review, recording, and browser run. A verdict with only low findings merges without a fix round, and a fresh check reads only what its round changed. A pull request runs only the browser tests it picks; the full run of every engine and size runs once per batch on dev, and before each release.
