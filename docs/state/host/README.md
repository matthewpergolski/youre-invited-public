---
id: host
title: The host
kind: feature
status: implemented
summary: Host mode, over the invitation's own page, where the host runs the event and the replies.
parent: invitation
sourceRevision: "6c8fc4eee6a1d48f1052f98965db27b707252bb3"
sources:
  - frontend/src/components/HostMode.tsx
  - frontend/src/components/HostBar.tsx
  - frontend/src/components/EventPanel.tsx
  - frontend/src/components/HouseholdsPanel.tsx
  - frontend/src/components/MenuPanel.tsx
  - frontend/src/components/QuestionsPanel.tsx
  - frontend/src/components/LinksPanel.tsx
  - backend/events/api.py
diagramLinks:
  Event: event-draft
  Replies: view-and-reply-for
  Card: view-and-reply-for
---

# The host

The host link opens on a list, **Your invitations**. A tap on a row opens host
mode for that invitation, and a full page load makes one page show one invitation
([who a browser is](../access.md) has why). A new invitation is a copy, or a theme's
menu with the dishes the host kept. Its guest link stays locked until its name is
saved and its dates are set by a saved day or by **Use these dates**.

The list holds invitations of many themes, so it wears none: the neutral look,
the envelope in its tab, no scene, no flight, and no "Watch the flight again".
An invitation opened from it wears its own theme, as it does for a guest.

The admin's list also has **Practice**: a page of its own (`/practice`) that plays
the guest's whole path with made-up data, in any look, and saves nothing. The
client sends each request to save to the page itself there, and the page answers
it as the server would (`frontend/src/practice.ts`). Its bar is apart from the
card: the look, light or dark, less motion, sound, **See the email**, and **Start
over**. Any browser that is not the admin's gets the locked page.

Each page load in host mode opens on the house with "You're in host mode" and
the count of families, then the card. The host of one invitation also sees its
flight once in a browser, the first time its host link opens there; the welcome
comes after the flight. That flight has its own mark, `flight-host:<id>`. The
admin's host mode has no flight. "Watch the flight again" ends on the card, with
no welcome, as for a guest. A guest's "Welcome back" uses the same motion, only
after a reply, and only when no flight plays. Host mode writes no mark of a
guest's flight. "See it as a guest" asks first, then ends host mode: the first
time a host leaves by it on an invitation, its flight plays and writes its mark,
because it is a true guest view.
See [a guest opens the invitation](../guest/open-the-invitation.md).

Host mode is the invitation's own page with a bar over the card. The bar has
five panels. The card under it shows the dinner table, and from there the host
can reply for a household, view the page as one, or do a practice run.

```mermaid
flowchart LR
    Bar[The bar] --> Event[Event]
    Bar --> Links[Links]
    Bar --> Replies[Replies]
    Bar --> Menu[Menu]
    Bar --> Questions[Questions]
    Card[The card] --> Table[The dinner table]
```

- **Event:** the event's name, day and time, place line, host, reply by, last
  day, theme and picture. Changes go into a draft that guests do not see until
  "Save changes". See [the Event draft](event-draft.md).
- **Links:** the message to send, with the guest link; this site's two links;
  the other site's two.
- **Replies:** the counts, then one card per household: invited or not,
  replied or not. Edit changes the invited list. A card with a reply has View
  and Delete; the card of an invited household not replied yet has View. See [viewing and replying for a household](view-and-reply-for.md).
- **Menu:** the dishes. Each change is saved at once. A dish that a household
  has picked cannot be removed.
- **Questions:** the built-in questions and the host's own, in order, each
  required, optional, or not asked. Each change is saved at once.

Every host route answers a guest as it answers a stranger, and checks that the
request came from this site's own page.

The pages for Links, Menu and Questions are not written yet: see
[gaps](../gaps.md).
