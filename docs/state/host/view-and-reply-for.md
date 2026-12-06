---
id: view-and-reply-for
title: Viewing and replying for a household
kind: statechart
status: implemented
summary: From the card, the host sees the page as one household sees it, replies for a household, or does a practice run that saves nothing.
parent: host
sourceRevision: "6c8fc4eee6a1d48f1052f98965db27b707252bb3"
sources:
  - frontend/src/components/HostMode.tsx
  - frontend/src/components/HouseholdsPanel.tsx
  - frontend/src/components/ReplyForm.tsx
  - frontend/src/components/Thanks.tsx
  - backend/events/api.py
  - backend/events/replies.py
  - frontend/src/components/HostMode.test.tsx
diagramLinks: {}
diagramDetails:
  - diagram: 0
    node: Table
    section: The table
  - diagram: 0
    node: Viewing
    section: Viewing as a household
  - diagram: 0
    node: Replying
    section: Replying for a household
  - diagram: 0
    node: Practicing
    section: A practice run
  - diagram: 0
    node: Previewing
    section: The form of a household not replied yet
---

# Viewing and replying for a household

The card under the host's bar shows the dinner table and three buttons:
"Reply for a family", "View as a family", and "Practice run". What the card
shows is one of a few states. "Back to the table" returns from every one of
them, so the chart draws it once, from the box around them.

```mermaid
stateDiagram-v2
    [*] --> Table
    Table --> Replying: Reply for a family
    Table --> Viewing: View, a household that replied
    Table --> Practicing: Practice run
    Table --> Previewing: View, an invited household not replied yet
    state Away {
        Replying --> Viewing: the reply is saved
        Viewing --> Changing: Change your reply
        Changing --> Viewing: saved, or Keep my reply as it is
        Practicing --> Practiced: Reply, nothing saved
        Practiced --> Practicing: Change your reply
        Previewing --> Replying: Reply for the household
        Previewing --> Practiced: Reply, nothing saved
    }
    Away --> Table: Back to the table
```

## The table

The host's card: a countdown, the dinner table with the host's own dishes
marked as the host's, and the three buttons. "View as a family" opens a list
of households under them.

## Viewing as a household

The card as that household sees it on a return visit: its thanks, its count,
and the table with its own dishes marked. A line says "You are seeing what the
Birch family sees." The page scrolls to that line and puts the cursor on it,
because on a phone the card is below the panels. Nothing is saved. The host
cannot answer the household's own questions here.

The host reaches it from the list under "View as a family", or from View on a
household's card in Replies.

## Replying for a household

The reply form, empty, for the host. Saving it is a real reply, through the
host's own route. The host's browser is tied to no reply. With a last name
that has a reply, the save replaces that reply (see
[a household's reply](../guest/reply-lifecycle.md)). After the save, the card
shows that household's view.

## A practice run

The form a guest gets, with the questions, the order and the menu as they are
now. A reply in it is checked as a real one and saved nowhere: the host sees
the thanks a guest would get, under a line that says nothing is saved.

## The form of a household not replied yet

The list under "View as a family" also has the invited households that have not
replied, marked "not replied yet", after those that have. A tap shows the form
that household gets, as a practice run, under the line "The Cedar family has
not replied yet. This is the form they get. Nothing you do here is saved."
"Reply for the Cedar family" opens the real form with "Cedar" in the last name
box. In Replies, the card of such a household has View too.

With no household on the list and no reply, the list says "No family has
replied or been invited yet." (pull request #82)
