---
id: reply-lifecycle
title: A household's reply
kind: statechart
status: implemented
summary: A reply is saved by one browser, changed only from that browser or by the host, and refused when its name or a dish is taken.
parent: guest
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - backend/events/replies.py
  - backend/events/api.py
  - backend/events/names.py
  - backend/events/menu.py
  - backend/events/questions.py
  - backend/access/__init__.py
  - backend/events/models.py
  - frontend/src/components/ReplyForm.tsx
  - frontend/src/components/AnswersCard.tsx
  - backend/tests/test_replies.py
diagramLinks: {}
diagramDetails:
  - diagram: 0
    node: NoReply
    section: No reply yet
  - diagram: 0
    node: Coming
    section: Coming
  - diagram: 0
    node: NotComing
    section: Not coming
  - diagram: 0
    edge:
      from: NoReply
      to: Saved
      label: a browser sends it [name free]
    section: The first save
  - diagram: 0
    edge:
      from: NoReply
      to: Refused
      label: a browser sends it [name taken by another browser]
    section: Refused
  - diagram: 0
    edge:
      from: Coming
      to: NotComing
      label: the same browser changes it
    section: Changing a reply
  - diagram: 0
    edge:
      from: Coming
      to: Coming
      label: answers to the host's questions
    section: Answers to the host's own questions
  - diagram: 0
    edge:
      from: Saved
      to: NoReply
      label: the host deletes it
    section: Deleted by the host
  - diagram: 0
    edge:
      from: Saved
      to: Saved
      label: the host replies for the household
    section: The host replies for a household
---

# A household's reply

A reply belongs to one household of one event. Its household is found by the
last name, folded so that "Schröder", "Schroeder" and "schroder" are one
household. The browser that sends a reply gets a signed cookie that names it.
From then on only that browser, or the host, can change it.

Every save runs under a lock on the event's row. Two households that pick the
last free dish in the same instant cannot both get it: the second is refused.

```mermaid
stateDiagram-v2
    [*] --> NoReply
    NoReply --> Saved: a browser sends it [name free]
    NoReply --> Refused: a browser sends it [name taken by another browser]
    Refused --> NoReply: the guest reads why
    state Saved {
        [*] --> Coming
        [*] --> NotComing
        Coming --> NotComing: the same browser changes it
        NotComing --> Coming: the same browser changes it
        Coming --> Coming: answers to the host's questions
    }
    Saved --> NoReply: the host deletes it
    Saved --> Saved: the host replies for the household
```

`Refused` is not stored. It is the answer the guest gets; the database does
not change.

## No reply yet

The household has no reply for this event. It may be on the host's invited
list or not: the list gates nothing.

## The first save

A browser sends a reply with a last name that no reply has yet. The server
checks every answer against the host's settings for each question, checks the
dishes against the menu, saves the reply, and gives the browser its cookie.
Then, outside the lock, it may email the host.

A reply with no last name, when the host lets the name be left empty, is saved
as "Guest", then "Guest 2", "Guest 3".

## Coming

The household is coming: how many, who, which dishes, and a note for the
cook, as the host asks them. Its dishes are its own on the table: every other
guest sees them crossed out, with the household's name.

## Not coming

A No holds nothing else: no count, no names, no dishes. Answers to the host's
questions are refused for a household that is not coming.

## Refused

The server refuses a reply and says why, beside the box it is about. Nothing
is saved. The cases:

- **The last name has a reply from another browser.** "The Birch family has
  already replied. To change that reply, use the phone or computer that sent
  it, or ask" the host. A guest can never overwrite another household's reply.
- **A dish is taken**, by another household or by the host. The page gets the
  table as it is now, so the guest can pick again.
- **The host changed the menu or the questions** after the page was opened. The
  page gets them as they are now.
- **An answer breaks a rule:** a required question left empty, a number out of
  range, a text too long.

Two different households with one last name are one household to the site.
The second is refused. See [gaps](../gaps.md).

## Changing a reply

The browser that sent the reply sends it again. The server finds the reply by
its last name, and the browser's cookie must name that reply. It replaces the
reply's answers. Answers to the host's questions that the form leaves out stay
as they were.

Read from the code, not verified by a test: a browser that changes the last
name in that form makes a second reply under the new name, and its first reply
stays. The form does not lock the name box. See [gaps](../gaps.md).

A browser that cleared its cookies, or another phone in the same household, is
"another browser". It is refused, and the household asks the host.

## Answers to the host's own questions

A coming household answers the host's own questions on the thanks, one at a
time, after the reply. Each answer is saved by itself, from the browser that
sent the reply.

## Deleted by the host

The host deletes a reply in Replies, after a confirmation. Its dishes are free
again. The browser that sent it sees the form again at its next visit.

## The host replies for a household

The host saves a reply for a household from host mode. With a last name that
has a reply already, the host's save replaces that reply. This is on purpose,
so the host can fix a reply. It also means a reply that a guest sends while
the host has that household's form open is replaced without a warning. See
[gaps](../gaps.md).

A practice run checks a reply as a real one and saves nothing.
