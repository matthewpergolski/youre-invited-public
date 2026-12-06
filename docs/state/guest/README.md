---
id: guest
title: The guest
kind: feature
status: implemented
summary: A guest opens the invitation, replies for their household, and can change the reply later from the same browser.
parent: invitation
sourceRevision: "429b225486b1b67617c15935a5e545a147993544"
sources:
  - frontend/src/App.tsx
  - frontend/src/components/ReplyForm.tsx
  - frontend/src/components/Thanks.tsx
  - backend/events/api.py
  - backend/events/replies.py
diagramLinks:
  Open: open-the-invitation
  Reply: reply-lifecycle
  Email: email-to-host
---

# The guest

A guest has one goal: tell the host whether their household is coming, and
what it brings. Three pages explain the parts of that.

```mermaid
flowchart LR
    Open[Open the invitation] --> Reply[Save or change the reply]
    Reply --> Email[The host is emailed]
```

- [A guest opens the invitation](open-the-invitation.md): what the page shows
  from the first moment to the form or the thanks.
- [A household's reply](reply-lifecycle.md): how a reply is saved, changed,
  answered, and refused.
- [The email to the host](email-to-host.md): when the host is told, and when not.

A theme's words call a household a "family". The code and these pages say
household.
