---
id: invitation
title: The invitation
kind: system
status: implemented
summary: One event's invitation, opened by a secret link, where households reply and the host runs the event.
parent: null
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - backend/config/urls.py
  - backend/events/api.py
  - backend/events/pages.py
  - backend/events/models.py
  - backend/access/__init__.py
  - backend/events/hosting.py
  - backend/events/mail.py
  - backend/vercel.json
  - frontend/src/App.tsx
  - frontend/src/components/HostMode.tsx
  - frontend/src/counting.ts
diagramLinks:
  Access: access
  GuestSide: guest
  HostSide: host
diagramDetails:
  - diagram: 0
    node: Page
    section: The page in the browser
  - diagram: 0
    node: Server
    section: The server
  - diagram: 0
    node: Postgres
    section: The database
  - diagram: 0
    node: Mail
    section: The email to the host
  - diagram: 0
    node: Umami
    section: Counting visits
  - diagram: 0
    node: Daily
    section: The daily call
---

# The invitation

This site is one event's invitation. A guest opens it from a secret link,
sees the event's card, and replies for their household: coming or not, how
many, who, and which dish they bring. The host opens the same site from a
second secret link and gets host mode: the replies, the menu, the questions,
the event's words and dates, and the links to send.

There are no accounts. The link is the key. Any household that has the guest
link can reply under any last name. The host's invited list gates nothing.

Two sites run this code: dev and prod. Each has its own codes, its own
database schema, and its own event.

```mermaid
flowchart LR
    Guest([Guest]) --> Page[The page]
    HostPerson([Host]) --> Page
    Page -->|asks with its cookie| Server[Django on Vercel]
    Server --> Access{Who is this browser}
    Access -->|a guest| GuestSide[The invitation and the reply]
    Access -->|the host| HostSide[Host mode]
    Access -->|nobody| Locked[The locked page]
    Server -->|reads and saves| Postgres[(Postgres on Supabase)]
    Server -->|after a reply, when switched on| Mail[Mail server]
    Page -->|a guest's visits only| Umami[Umami]
    Daily[Vercel's daily call] --> Server
```

What to notice: every request goes through one check of who the browser is.
The guest's page and the host's page are the same page; the server gives the
host's browser more data.

## The page in the browser

One React page. It asks the server for the invitation once, then shows the
event's card with the reply form, or the thanks when this browser has
replied. A guest's first visit to each invitation opens with a flight from far
away down to the house.
For the host, the page shows host mode over the card. See
[a guest opens the invitation](guest/open-the-invitation.md).

## The server

One Django app, run by Vercel as one function. It serves the page, the
pictures, and a typed API under `/api/`. Every route asks the access check
first. A route that changes something also checks that the request came from
this site's own page.

## The database

Postgres on Supabase, used as plain Postgres. Each site has its own schema
(`invites_dev_2`, `invites_prod_2`). It holds the event, its menu, its
questions, the invited list, the replies and their answers, and the host's own
picture. A reply is saved under a lock on the event, so two households cannot
take one dish in the same instant.

## The email to the host

When the host has switched it on, the host gets an email after a guest saves
or changes a reply. The guest never waits on the mail server for more than a
few seconds, and a mail failure is never shown to the guest. At most 30 emails
go out in an hour. See [the email to the host](guest/email-to-host.md).

## Counting visits

Umami, the host's own analytics service, counts a guest's page opens and a few
taps. The server gives the host's page no counting settings, so host mode is
never counted. With no settings, the page loads nothing from Umami.

## The daily call

Vercel calls `/api/keepalive` once a day. A free Supabase project is paused
after about a week with no activity. Whether Supabase counts this call as
activity is not verified (see [gaps](gaps.md)).

## Where to go next

- [Who a browser is](access.md): the two links, the cookies, and the locked page.
- [The guest](guest/README.md): opening the invitation, and a household's reply.
- [The host](host/README.md): the Event draft, and viewing or replying for a household.
- [Gaps and things not verified](gaps.md).

Source checked: `dev` at `429b225`. Tests were read as evidence of intent; this
review ran none of them.
