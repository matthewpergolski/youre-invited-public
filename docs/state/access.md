---
id: access
title: Who a browser is
kind: statechart
status: implemented
summary: A browser is nobody, a guest, or the host, by the link it came by and the cookie that link left.
parent: invitation
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - backend/access/__init__.py
  - backend/events/pages.py
  - backend/events/invitation.py
  - backend/events/models.py
  - backend/events/api.py
  - backend/tests/test_access.py
  - backend/tests/test_shape.py
diagramLinks: {}
diagramDetails:
  - diagram: 0
    node: Nobody
    section: Nobody
  - diagram: 0
    node: Guest
    section: A guest
  - diagram: 0
    node: Host
    section: The host
  - diagram: 0
    edge:
      from: Nobody
      to: Guest
      label: opens the guest link [event open]
    section: Opening a link
  - diagram: 0
    edge:
      from: Nobody
      to: Host
      label: opens the host link [event open]
    section: Opening a link
  - diagram: 0
    edge:
      from: Host
      to: Guest
      label: Leave host mode [guest cookie held]
    section: Leaving host mode
  - diagram: 0
    edge:
      from: Guest
      to: Nobody
      label: the code is changed, or 200 days pass
    section: When a cookie stops working
---

# Who a browser is

Every request asks one question first: is this browser nobody, a guest, or
the host? The answer comes from the link the browser came by, and the signed
cookie that link left behind. Nothing else in the app reads the cookie or the
code. A test (`backend/tests/test_shape.py`) fails if another part does.

Nobody sees nothing: the page says "This invitation opens from its link." A
guest sees the invitation and can reply. The host sees the same page with host
mode over it.

```mermaid
stateDiagram-v2
    [*] --> Nobody
    Nobody --> Guest: opens the guest link [event open]
    Nobody --> Host: opens the host link [event open]
    Guest --> Host: opens the host link [event open]
    Host --> Guest: Leave host mode [guest cookie held]
    Host --> Nobody: Leave host mode [no guest cookie]
    Guest --> Nobody: the code is changed, or 200 days pass
    Host --> Nobody: the code is changed, or 200 days pass
```

The host cookie wins: a browser that holds both cookies is the host.

## Nobody

A browser with no valid cookie. The page answers with the locked page, and
every API route answers as it answers a stranger. A host route never says that
host mode exists. When the event's last day has passed, a browser that was
known before sees a page that says the invitation is over, in place of the
locked page.

The locked page wears no theme: the neutral look and the envelope in its tab.
It must not suggest any occasion. The page that says the invitation is over
has the same neutral look, and the tab of the event's own theme, because it is
about one known event.

## A guest

The browser came by the guest link (`/?k=<code>`). It can read the invitation,
the menu, the table, and its own reply, and it can save a reply. Which reply is
its own is a second cookie, one for each invitation, given when it saves one (see
[a household's reply](guest/reply-lifecycle.md)).

## The host

The browser came by the host link (`/?host=<code>`). It gets everything a guest
gets, plus the host's routes: the replies, the invited list, the menu, the
questions, the event, the picture, and the email switch. The host's browser is
tied to no reply, because the host replies for many households.

The host link always opens on the list of invitations. A tap on a row selects that
invitation, in a cookie that ends with the browser's session, and loads the page
again. Each change names the invitation its tab was loaded for, in the header
`X-Hosting-Event`, and the server refuses a change whose id is not the selection
(409; nothing is written). The reason: the selection is one cookie for the whole
browser, so another tab can move it, and the same families reply to each
invitation. `the_host_who_changes` in `backend/events/api.py` holds the check, and
a guest route in the host's browser needs the same id. A tab's first `GET /host` names no id, and
that answer sets the id for the whole page load.

A guest's page sends the same header on each write (`/reply`, `/answers`, `/feedback`), with `invitation` from `GET /invite`. One browser holds one guest cookie, and a family can hold two links, so a tab can show one invitation after the cookie moves to another. A write with no id, a bad id, or another id gets a 409, and nothing is written. The server's words name no invitation, because a request can name any id. The page says the name it shows, and says to open that invitation's link. It does not say to reload, because a reload follows the cookie to the other invitation. A page from before this check gets the server's words once, and its guest opens the link again. A stranger gets the same 403 as before, because the cookie is checked first.

## Opening a link

The server checks the code against the site's setting, with a comparison that
does not leak timing. A wrong code, two codes, or both kinds of code on one
link give the locked page. A right code, while an event is open, gives the
browser its cookie and sends it to `/`, so the code does not stay in the
address bar. With no event open, a right code shows that the invitation is
over.

An event is open from now until its last day, in its own time zone. With
several events, the next one that is still open counts.

## Leaving host mode

"Leave host mode" deletes the host cookie in this browser. The browser is then
a guest if it also holds the guest cookie, and nobody if it does not. This is
read from the cookie rules; the "nobody" path after Leave was not traced in a
test.

## When a cookie stops working

A cookie holds a mark made from the code, not the code. When the deployer
changes a code on Vercel, every cookie of the old code stops working at once:
a link that leaked is closed by a change of its code alone. A cookie also ends
after about 200 days.

## Requests from another site

A route that changes something also checks the request's `Origin` header. A
request that another site's page makes a guest's browser send is refused. A
request with no `Origin` at all (a program that holds the cookie itself) is let
through; the cookie is still needed.

## Browsers from the app before this one

The app before this one gave browsers other cookies. When a site holds the old
app's key, a browser with those cookies is still known, and gets this app's
cookies at its next visit. Its old reply stays its own.
