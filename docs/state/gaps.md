---
id: gaps
title: Gaps and things not verified
kind: guide
status: reference
summary: What this map does not cover, what the code does that may surprise, and what no check has shown.
parent: invitation
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - backend/events/replies.py
  - backend/events/names.py
  - backend/events/api.py
  - backend/events/models.py
  - docs/architecture.md
diagramLinks: {}
---

# Gaps and things not verified

This page lists what the map leaves out, behavior that may surprise a
newcomer, and what no check in this review has shown. Each item says its
effect and what evidence would close it.

## How this map was made

The source of `dev` at `429b225` was read: the server's routes and rules, the
access check, and the page's main components. Tests were read as evidence of
what was meant. None was run for this map. Each page records that revision.

## Behavior that may surprise

- **Two households with one last name are one household.** The last name is
  the household's key, folded ("Birch" and "birch" are one). The second
  household to reply is refused: "The Birch family has already replied."
  Effect: two related households cannot both reply under their plain last
  name. Today's way round: a different name, such as "Birch (Tom)", which
  folds to another key. Evidence: `_whose` in `backend/events/replies.py`;
  `key` in `backend/events/names.py`.
- **The host's reply replaces a reply sent meanwhile.** "Reply for a family"
  saves by the last name. A reply that the household sends while the host has
  that form open is replaced, with no warning. Effect: a guest's answers can be
  lost. The window is the time the host's form is open. Evidence: `_whose` with
  `as_host`; the review of pull request #82.
- **A changed last name makes a second reply.** Read from the code, not
  verified by a test: when the browser that sent a reply changes the last name
  in "Change your reply", the server saves a new reply under the new name, and
  the first one stays. The form does not lock the name box. Evidence needed: a
  server test that changes the name from the same browser.
- **Tabs share one slot for the kept picture.** The words of a kept draft belong
  to one tab, and the picture's slot in the browser's database belongs to the
  invitation. A tab whose words name no picture leaves the slot alone. Two tabs
  that each choose a picture for one invitation use the same slot: the last one
  wins, and a Save or a Discard in one takes the picture from the other. A
  browser's "duplicate tab" copies the words, and makes the same case. Effect: a
  reload brings the words back with the other tab's picture, or with none. A
  picture left by a closed tab stays until the next chosen picture of that
  invitation replaces it. Evidence: `keep` and `forget` in
  `frontend/src/kept-draft.ts`.
- **A kept picture can leave with no word to the host.** When the words name a
  picture and the slot is empty, for example after another tab's Discard, the
  draft comes back without the picture, and the bar does not say so. Effect: the
  host can save a draft with no new picture. A picture-only draft ends there.
  Evidence: `read` in `frontend/src/kept-draft.ts`. A picture that the page cannot
  decode is no longer this case: the draft is held, whole, and "Discard them" is
  the way out when the decode never works. The words go with that discard.
- **A fix for a held draft is not kept through a reload.** When a refusal blames a
  field of the saved event, the host can edit while the kept draft is held. That
  second draft lives on the page only: the page writes nothing over the kept one.
  The browser asks before a reload, where it asks at all. Effect: Safari on a phone
  can lose that one fix when it reloads a tab by itself. The kept draft stays.
  Evidence: the keep step in `HostMode`.
- **The cursor is lost after the Discard of a draft.** The Discard button of "Your
  changes" goes away, and the cursor goes to the top of the page. A keyboard or
  screen reader host must find the place again. This is also so when a kept draft
  is held under a fix, and Try again comes back in the note. Evidence: `discard`
  in `HostMode`; a browser test read the focus on this path.
- **A kept draft can undo a saved fix on its next Save.** When a fix and a kept
  draft change one field, the saved event has the fix, and the draft holds its
  own value. The bar names that field ("They change: Name."), and it does not say
  that the fix has a different value. A Save then replaces the fix. Evidence:
  `restored` in `HostMode`; the browser test "a fix that changes a field the kept
  draft also holds".
- **Art that failed stays failed in Chrome until a reload.** Measured in
  Chromium 153: a failed `import()` of a file does not ask the server again in
  that page, also when the file is back. WebKit 26.6 asks again. Effect: a host
  in Chrome who picks a theme whose file has failed (a lost network, or an old
  tab after a deploy) has that theme's colours and no art, and the page says
  nothing. The panel goes on working. A guest's page is the same for its own
  theme. A reload clears it, in both engines: the browser test "a reload clears
  a failed fetch". The page does not reload by itself: that could interrupt a
  guest's form.
- **One event per site.** The site shows the event that is open now. Saving a
  new theme or name on prod changes the live invitation for every guest.
  Several invites at once are planned, not built.

## Not verified

- Delivery of the email to the host through a real mail server, with a
  household's answers in it.
- That Supabase counts the daily call as activity, so a free project is not
  paused.
- A real phone and Safari on dev and prod: the keyboard, the scroll, the copy
  buttons, the reveal, the calendar links, and the date boxes.
- The Christmas tree in the corner that looks dim on a phone after Santa's
  sleigh passes (the host's report of 2026-10-21). Not reproduced at phone
  size in Safari's engine.

## Not mapped yet

- The Links, Menu and Questions panels, the host's picture, the email switch,
  the invited list's Edit, and the host's own household count.
- The opening flight, the scene around the card, the themes, and the sounds.
- The calendar file, the pictures served after the link check, and the page
  that says the invitation is over.
- The app before this one (`invite/`, `api/`, `server.py`): removed in slice 6 part E. Prod left it at v0.3.0.
  With several invitations there is no way back to it.

## Stale documentation

`docs/architecture.md` was generated before the move. Its "Today" section
describes the app before this one (one hand-written page, Supabase's web
interface), and its "Planned" section says the new app is not built. Both
sites run the new app since v0.3.0. Effect: a newcomer reading it first gets
the wrong system. It is generated from `docs/architecture.json` by the
`architecture-map` skill and should be rebuilt there, not edited by hand.
