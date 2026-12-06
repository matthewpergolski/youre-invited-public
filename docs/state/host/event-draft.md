---
id: event-draft
title: The Event draft
kind: statechart
status: implemented
summary: The host's changes to the event go into a draft that the server checks and guests do not see, until Save saves all of them or none.
parent: host
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - frontend/src/components/EventPanel.tsx
  - frontend/src/components/HostMode.tsx
  - frontend/src/components/EventPicture.tsx
  - frontend/src/kept-draft.ts
  - frontend/src/when.ts
  - frontend/src/App.tsx
  - backend/events/shell.py
  - backend/events/record.py
  - backend/events/api.py
  - backend/events/picture.py
  - backend/tests/test_event_record.py
  - frontend/src/components/EventPanel.test.tsx
  - frontend/e2e/host.spec.ts
diagramLinks: {}
diagramDetails:
  - diagram: 0
    node: NoDraft
    section: No draft
  - diagram: 0
    node: Empty
    section: A draft with nothing in it
  - diagram: 0
    node: Changed
    section: A draft with changes
  - diagram: 0
    edge:
      from: Empty
      to: Changed
      label: a box is left, the server takes it
    section: A change goes into the draft
  - diagram: 0
    edge:
      from: Changed
      to: Changed
      label: a box is left [taken or refused]
    section: A change is refused
  - diagram: 0
    node: Saving
    section: Save changes
  - diagram: 0
    edge:
      from: Saving
      to: Changed
      label: the server refuses
    section: Save changes
  - diagram: 0
    edge:
      from: Changed
      to: NoDraft
      label: Discard changes
    section: Discard changes
  - diagram: 0
    edge:
      from: NoDraft
      to: Changed
      label: the page reloads [a draft is kept in this tab]
    section: After a reload
  - diagram: 0
    node: Kept
    section: A kept draft that did not come back
  - diagram: 0
    edge:
      from: Kept
      to: NoDraft
      label: Discard them
    section: A kept draft that did not come back
  - diagram: 0
    edge:
      from: Kept
      to: Changed
      label: Try again, or a saved fix [the kept draft can be checked]
    section: A kept draft that did not come back
---

# The Event draft

The host changes the event's words, dates, theme and picture in a draft. The
server checks each change as if it were saved, and saves nothing. The host's
own page shows the event as the draft has it. Guests see the event as it is
until the host taps "Save changes". Then every change is saved together, or
none is.

```mermaid
stateDiagram-v2
    [*] --> NoDraft
    NoDraft --> Draft: Edit
    state Draft {
        [*] --> Empty
        Empty --> Changed: a box is left, the server takes it
        Changed --> Changed: a box is left [taken or refused]
    }
    Empty --> NoDraft: the panel closes
    Changed --> Saving: Save changes
    Saving --> NoDraft: the server takes all
    Saving --> Changed: the server refuses
    Changed --> NoDraft: Discard changes
    NoDraft --> Changed: the page reloads [a draft is kept in this tab]
    NoDraft --> Kept: the page reloads [the kept draft cannot be checked]
    Kept --> Changed: Try again, or a saved fix [the kept draft can be checked]
    Kept --> NoDraft: Discard them
```

## No draft

The panel shows the event in use, as rows, in the words a guest reads. Edit
starts a draft.

## A draft with nothing in it

Edit was tapped and no change has been taken yet. When the panel closes, the
draft ends quietly.

## A draft with changes

At least one change was taken. The host's page shows the event as the draft
has it; guests do not. While the panel is closed, a bar over the card says
"Guests still see the saved version. Save to show them this one.", with "Save
changes". "Add to calendar" still gives the event in use. A practice run and a
household's view keep the draft.

## A change goes into the draft

A box is sent when the host leaves it or presses Enter; a list (the time zone,
the theme) when the host picks. Changes go one after the other, in the order
the host made them. The server checks each one together with the draft's
changes before it (`/api/host/event/try`), and answers with the event as it
would be. The host's card follows at once. The row says "changed".

A change put back as it is in use is no change: the draft does not keep it.

### The day brings the other dates

When the host leaves the Day box with a new day, reply by and the last day
move by the same number of days, in one change, from the draft's dates. A line
under the box names the new days. The time and the time zone move nothing
else. After that the host can change reply by or the last day by hand.

Example: an event on November 26 with reply by November 1 and last day
November 27, moved to December 24, gets reply by November 29 and last day
December 25.

## A change is refused

The server's words appear beside the box the change was about, and the box
keeps what the host typed. Nothing goes into the draft. Examples: the reply-by
day after the event, the last day before it, a time the clocks skip, an empty
name. A day moved so far back that the last day would be past is refused at
the Day box. A tap on another row waits for the change on its way. When that
change is refused, the row stays open with the reason.

## Save changes

While the server answers, the bar's buttons wait; two taps send one draft.
The bar over the card offers "Save changes" while the draft differs from the
event in use. It sends every change of the draft, and the draft's picture,
in one request (`/api/host/event/use`). The server checks them again against
the event as it is now, under the event's lock, and saves all or none. After a
save, guests see the new event at their next visit.

When the server refuses, the bar says why and the draft stays.

## Discard changes

The draft ends and nothing is saved. A change still on its way is answered
into no draft.

## After a reload

The draft is kept in this browser tab: the words in the tab's session
storage, the picture in the browser's own database. A reload in the same tab
asks the server to check the kept changes again and brings the draft back,
with "Your unsaved changes are back". A new tab, or another device, starts
with no draft. Safari on a phone can reload a tab by itself, for example while
a picture is chosen in Photos; this is why the draft is kept. While the page
looks for a kept draft and asks the server, the Event panel has no Edit.

When the server refuses a kept change and names that change's field (for
example, a theme that no longer exists), the change is no longer valid. It
leaves the draft, and the panel opens at that box with the reason. The rest of
the draft comes back, and what is kept is now what came back. The reason shows
also when the panel is open already, because the host opened it while the page
looked for the draft.

## A kept draft that did not come back

Any other failure says nothing about the draft, and the kept draft stays as it
was, words and picture. The failures are: no network, no answer in 15 seconds,
a server fault, a refusal that names no kept change, a browser database that
cannot give the picture just now, and a picture that the page cannot decode
just now. This also holds when the server refused one kept change and then
stopped answering: the refused change stays kept too.

An answer that comes after the 15 seconds goes nowhere: the page has stopped
that request, and has moved on.

The page has one record of where the kept draft is: `looking`, `trying`, `held`,
or `settled`. A request to bring it back runs only in `looking` and `trying`. Each
move out of those two stops the request and its time limit together. So after
"Discard them" no answer can bring the draft back, and no time limit can speak.
`settled` is the end: nothing starts a new attempt from it.

Above the panels, the page says "Your unsaved changes could not be brought
back. They are still kept in this tab." Then it says why:

| What happened | What the page adds |
|---|---|
| No answer, or an answer with no words | "Check your connection, then try again." |
| The server blames a field of the saved event (a last day that is past) | That field's name, the server's words, and how to fix it or discard |
| The server refuses with words about no field (a stale tab: another tab opened a different invitation) | The server's words, and that the host can also discard |
| The browser database cannot give them just now | That the browser could not read them, and to try again |
| The picture cannot be decoded | That the picture could not be read, and that a host can only discard when this does not change |

"Try again" asks once more, in place. It avoids the browser's error page on a
bad connection. "Discard them" asks first. Then it forgets the kept draft, words
and picture, says so, and gives Edit back. A picture that the page can never
decode has this way out only, and its words go with it.

"Discard them" also works while Try again is on its way, and after the Save of a
fix. It ends that attempt.

When the kept draft comes back, the bar names what it changes: "Your unsaved
changes are back. They change: Name, Picture." Each time the page is drawn, it
names only a kept field that the draft still holds apart from the saved event.
Another device may have saved the same words since, or the host may set a field
back. Then the bar names that field no more. When no kept field and no kept
picture is left, the bar does not say that changes came back. Save still sends
every kept field, also one that equals the saved event. When that draft ends with
nothing in it, the bar says no more that it came back.
After the Save of a fix, the page says "Your fix is saved... Your kept changes
are not saved." The kept draft goes over the fix when both hold the same field. The saved event keeps the fix until
the host saves the kept draft, and the bar names that field.

### When the host's data is late

The first read of `/api/host` has no time limit, because nothing is lost by
waiting. After 15 seconds the page says "Host mode is taking long to load. This
page keeps waiting." When a draft is kept, it says so first, and "Discard them" is
there. "Try again" sends one more read and stops none: the first answer that comes
is the one the page takes. A kept draft then comes back, unless the host discarded
it. After Try again, the page says "Host mode loaded.", and the cursor goes there.

A read that fails says "Host mode did not load", with Try again. While another
read is still on its way, a failed read blames nothing: the page keeps waiting,
and that read's answer can still load it. "Discard them"
on this page shows "Your kept changes are discarded." above that note, and the
cursor goes to that line. Try again then loads host mode, with no draft. The line
stays, and the cursor stays on it. A late answer after that discard does the same,
and no note says that a draft is still kept.

A stale tab's words say "Tap Your invitations and choose X again". Following
them brings the draft back. A reload moves the page to the other invitation,
and the draft waits under X.

The Event panel has no Edit, and it says why: a new draft has no use yet. The
one exception is a refusal that blames a field. The host can then tap Edit,
change that field, and save, because nothing else can fix the cause. That draft
is a second one: the kept draft stays as it was underneath it, and this second
draft is not kept through a reload. After its Save, the kept draft comes back
by itself. The other panels work as usual.

The way to the list keeps the draft: the page tries again when the invitation
opens again in this tab. A new tab has no kept words. It starts with no draft,
it can edit, and it leaves the kept picture alone. See [gaps](../gaps.md) for a
second tab that chooses a picture of its own.

## When the host's data does not come

When `/api/host` fails, or gives no answer in 15 seconds, the page has no bar
and no panels. It says "Host mode did not load. Open the host link again."
"Try again" asks once more. When a draft is kept in this tab, the page also says
that it is still kept, and offers "Discard them".

## The theme in a draft

The draft's theme is worn by the host's page only. Guests keep the saved
theme until Save. See [gaps](../gaps.md) for a theme that has no own event yet.

The host's page has a small script in its head, with the event's id. A guest's
page and a stranger's page do not have it. The script reads the kept words of
that event in this tab, before the first paint. When they name a theme that the
server lists, the page wears that theme and its tab icon from the first paint,
on a reload and when the host opens the invitation from the list. Any other
value leaves the theme that the server drew.

The page's code starts from what the script left in the page's root. Host mode
names no theme until it has looked for a kept draft. Then it names the draft's
theme. When the draft does not come back, it names the saved theme.
