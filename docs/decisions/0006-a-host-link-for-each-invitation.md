# 0006. A host link for each invitation, and one admin link

Status: Accepted (2026-11-03)
Decided: 2026-11-02

## Context
Record 0001 gave the site one host link, and said: "If several people ever host events, the step up is a host login, not more codes." The site now holds several invitations, and a person who hosts one of them must not see the others. The developer chose links over a login: no accounts (0001 stands).

## Decision
- The site's `HOST_CODE` link is the admin link. It opens every invitation, the list, and new ones, as before.
- Each invitation can have a host link of its own: `/?host=<that invitation's code>`. The code is in the database (`Event.host_code`), empty until the admin first shares the link.
- Its cookie holds the invitation's id and a mark of its code, as a guest's does. It admits only while the invitation keeps that code. A browser that holds the admin's cookie too acts as the admin.
- `backend/access/` parses the cookie; `backend/events/invitation.py` (`host_of`) checks it against the row. The routes ask that one function.
- The server decides. Each host route names a rule (#104). The list, a choice from it, a new invitation, and the host links are the admin's rules. A host of one invitation whose tab names another is answered as a stranger.

## Consequences
- A new code closes one invitation's host link at once, from host mode, with no redeploy.
- More hosts mean more codes, not more settings. A login is still the step after this one, if a host ever needs several invitations.
- A missed route opens another invitation. The route table and the refusal test (`backend/tests/test_refusals.py`, the caller "the host of Winter Tea only") are the guard.
- 0001's last consequence no longer holds once this is accepted.
