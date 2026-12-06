# 0007. An event's things are its own rows, and its changes take the event's lock

Status: Accepted (2026-12-03)
Decided: 2026-10-06

## Context
Records 0003 and 0004 described the one-event app. The menu was one row of settings, and two SQL functions saved a reply or a menu under an advisory lock, so each dish rule was written twice, in Python and in SQL. The new app (0005) left both designs, and a site now holds several events (0006).

## Decision
- An event's things are rows that point at the event: its dishes (its menu), its questions, its invited list, its replies and their answers (`backend/events/models.py`). Django's migrations own the tables (0005). No row of settings holds a list.
- A reply, and each change that reads before it writes, is one transaction that holds the lock on the event's own row while it decides. It takes the lock first (`select_for_update`), then reads under the lock everything it decides on.
- No email goes out while the event's lock is held. A change sends its email before its transaction starts or after it ends (`hosting.tell` in `backend/events/hosting.py`), so nothing waits for the mail server under the lock. A delete for good is the one exception: it sends its copy under the lock (`backend/events/hidden.py:146`).
- A change that writes without reading first (hide or show the event, a new host link, the picture's removal) is one statement and takes no lock of its own. It decides on nothing it read.
- The site's email counts lock the site's own row, `SiteMail`, after the event's row. Every caller keeps that order.
- Each rule is written once, in Python. The menu's rules are in `backend/events/menu.py`. The app's schema holds no function and no trigger.

## Consequences
- A dish goes to the first household that picks it, also when several reply in the same instant. A change to the menu and a reply cannot cross.
- Changes to one event wait their turn. Changes to two events wait for each other only while the site's emails are counted. At this size nobody sees the wait.
- A new change that reads before it writes must take the lock first. One that does not can give one dish to two households.
- A test holds the lock and sees a reply and a change to the menu wait for it (`OneChangeAtATimeTest` in `backend/tests/test_menu.py`). Either one fails there when it does not take the lock, whatever the timing. A new kind of change needs a test of the same kind.
- A second event on the site needs no new schema and no new table.
