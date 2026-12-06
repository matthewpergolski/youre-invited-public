---
id: email-to-host
title: The email to the host
kind: operation
status: implemented
summary: After a reply is saved, the host may get one email; the guest never waits long for it and never sees it fail.
parent: guest
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - backend/events/hosting.py
  - backend/events/mail.py
  - backend/events/api.py
  - frontend/src/components/EmailSwitch.tsx
  - backend/tests/test_mail.py
diagramLinks: {}
diagramDetails:
  - diagram: 0
    node: NoEmail
    section: No email
  - diagram: 0
    node: Held
    section: Held back for the hour
  - diagram: 0
    node: Sent
    section: Sent
---

# The email to the host

After a guest saves or changes a reply, or an answer, the server may email
the host. The reply is saved first, in its own transaction. The email comes
after, and nothing about it can undo the save or reach the guest.

```mermaid
flowchart TD
    Saved[The reply is saved] --> Write{Is an email due}
    Write -->|switch off, no mail account, a Zztest name, or nothing changed| NoEmail[No email]
    Write -->|yes| Count{Fewer than 30 this hour}
    Count -->|no| Held[Held back for the hour]
    Count -->|yes| Send[Send, waiting a few seconds at most]
    Send --> Sent[Sent, or still on its way]
```

## No email

No email is written when any of these is true:

- the host has not switched it on in host mode, or the switch cannot be read;
- the site has no mail account in its settings;
- the household's name starts with "Zztest", the name used to check a site;
- the save changed nothing.

The host's own replies from host mode send no email (they do not call it).

## Held back for the hour

The site sends at most 30 emails in an hour. The 30th says so. Every reply is
still in host mode, under Replies.

## Sent

The server sends from a second thread and waits a few seconds at most. When
the mail server is slow, the guest is answered anyway and the email may still
arrive. A failure is written to the server's log, never shown to the guest.

Not verified here: delivery through a real mail server with a family's
answers in it (see [gaps](../gaps.md)).
