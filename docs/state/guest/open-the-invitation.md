---
id: open-the-invitation
title: A guest opens the invitation
kind: statechart
status: implemented
summary: The page asks once for the invitation, then shows the form, the thanks, or why it cannot.
parent: guest
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - frontend/src/App.tsx
  - frontend/src/flight.ts
  - frontend/src/components/Flight.tsx
  - frontend/src/themes/index.ts
  - backend/events/shell.py
  - backend/events/pages.py
  - backend/events/api.py
diagramLinks:
  Form: reply-lifecycle
  Thanks: reply-lifecycle
diagramDetails:
  - diagram: 0
    node: Asking
    section: Asking for the invitation
  - diagram: 0
    node: Refused
    section: Refused
  - diagram: 0
    node: Form
    section: The form
  - diagram: 0
    node: Thanks
    section: The thanks
  - diagram: 0
    edge:
      from: Form
      to: Thanks
      label: the reply is saved
    section: After a reply
  - diagram: 0
    edge:
      from: Thanks
      to: Form
      label: Change your reply
    section: Changing the reply
---

# A guest opens the invitation

The page asks the server for the invitation once. While it waits, the house
and the falling leaves are drawn, with no card. Then the page shows the
event's card with the reply form, or the thanks when this browser has replied
before. When the server refuses, the page shows its words and nothing else.

A guest's first visit to each invitation opens with a flight from far above
down to the house, at the same time. The card comes up when the flight ends.

```mermaid
stateDiagram-v2
    [*] --> Asking
    Asking --> Refused: the server refuses
    Asking --> Form: the invitation comes, no reply from this browser
    Asking --> Thanks: the invitation comes, with this browser's reply
    Asking --> HostMode: the invitation comes, for the host
    Form --> Thanks: the reply is saved
    Thanks --> Form: Change your reply
    Form --> Thanks: Keep my reply as it is
```

Host mode is the host's page: see [the host](../host/README.md).

## Asking for the invitation

The page has asked `/api/invite` and has no answer yet. The scene around the
card is drawn already. The page wears the invitation's theme, so a Christmas
invitation does not flash Thanksgiving's colours. The server draws the theme
into the page, so it holds from the first paint. A host's page with a kept
draft wears the draft's theme: see [the Event draft](../host/event-draft.md).

The page's code asks `/api/invite` as it starts. It then draws the scene when
the theme's art lands, for 1 second at most. Art later than that joins the
page when it comes, and the crosser's first walk follows it by 1.5 seconds. A
visit that opens with the flight does not wait: the flight covers the scene.
The page never shows another theme's art.

The flight plays on a first visit to this invitation, unless the person asked
for less motion. A page with no theme, such as the host's list, has no flight.
A later visit to the same invitation goes straight to the card.
`?flight=1` in the address plays it again, once ("Watch the flight again").

The browser keeps one mark for each invitation, `flight:<id>`. The mark holds an
id and no name. The page must decide before the invitation comes, so the server
draws the names of the marks into the head (`flight_marks`). A browser that keeps
nothing plays the flight each time.

A browser from before each invitation had its own mark holds one mark, `flight`.
That mark counts only for the invitation that the site's `INVITE_CODE` opens, the
one invitation there was. It is read and never rewritten.

Host mode writes no guest's mark, so a visit in host mode does not use up a
guest's opening. The host of one invitation has a mark of its own,
`flight-host:<id>`: see [the host](../host/README.md).

"See it as a guest" asks first, then ends host mode and opens a true guest view.
The first time a host leaves by it on an invitation, its flight plays and writes
its mark, so that browser has then used up that opening.

## Refused

The server said no, or gave no answer. The page shows the words and no event.
No invitation is behind it, so it wears no theme: the neutral look, the
envelope in its tab, and no scene. A page that the server drew in an
invitation's theme leaves that theme.

The refusal does not wait for art. The page's head and code may have asked for
the art of the theme that the server drew, and nothing shows it. The locked
page and the ended page are pages of one line: they ask for no art. The host's
list asks for none either.

## The form

The household's reply form, in the host's order of questions. "Can you make
it?" comes first. A No asks only for the last name. A Yes goes on, one
question at a time, to how many, who, which dish, and a note for the cook, as
the host has set each question.

The dishes that another household has taken are crossed out, with that
household's name.

## The thanks

The thanks shows the household's reply and the table: what every coming
household brings. A household that is coming can answer the host's own
questions here. On a return visit, the page first shows the house with
"Welcome back", then the card.

## After a reply

The card dips away, the house shows with a few words over it, and the thanks
takes the form's place. The browser now holds the cookie that makes this
reply its own.

## Changing the reply

"Change your reply" opens the form again, filled in. "Keep my reply as it is"
goes back to the thanks without saving. Only the browser that sent the reply
can change it: see [a household's reply](reply-lifecycle.md).
