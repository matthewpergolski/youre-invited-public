# 0001. A secret link, not accounts

Status: Accepted (2026-10-04)
Decided: 2026-10-02

## Context
The site is a family invitation. A guest must be able to open it and reply with no sign-up. The site holds no address, so a leaked link shows a menu and first names, and no more.

## Decision
- One shared secret in the link opens the invite: `/?k=<INVITE_CODE>`. A second secret link opens host mode: `/?host=<HOST_CODE>`.
- After the check, the server sets signed, HttpOnly cookies. The signing key is `COOKIE_SECRET`, which only the server holds. It is not the link code, because every guest has the link code.
- Files in `backend/events/private/` are served only after the link check.
- A typed last name is not proof of who someone is. Only the browser that sent a reply, or the host, can change that reply. Another browser that types the same name is refused.
- There are no accounts, no roles, and no gate on who may reply. The host's list of invited families is a checklist only.

## Consequences
- Anyone who has the link can open the invite and reply under any name. That is accepted.
- To shut out a leaked link, change the code. Every guest then needs the new link.
- The code is in the request logs of the hosting service. Only the account owner reads them.
- The host's markup and script are in the page for every visitor. They do nothing without the host code.
- If several people ever host events, the step up is a host login, not more codes.
