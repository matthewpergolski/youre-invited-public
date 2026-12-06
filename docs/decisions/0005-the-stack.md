# 0005. The stack: Django with a typed API, React built by Vite, one deployment

Status: Accepted (2026-10-05)
Decided: 2026-10-05

## Context
The app was one Python handler and one HTML page that held every screen. Host mode and the host's own questions outgrew that shape. The goal is also wider now: this repo is to be a template that another person can copy for an event of their own, and change in parts.

## Decision
- **Backend:** Django, in `backend/`, as its own uv project. The routes the browser calls are typed (Django Ninja). The API's description is written to a file, and the frontend's types are made from that file.
- **Database:** Postgres, reached through one address (`DATABASE_URL`). Django's migrations own the tables. Supabase is the Postgres behind the sites; no code names it.
- **Frontend:** React and TypeScript, in `frontend/`, built by Vite. Bun installs the packages and runs the scripts and the tests. Each component has a Storybook story.
- **One deployment:** the backend serves the page and the API. The frontend's built files are public, on the host's CDN, and hold nothing of an event. Data and pictures stay behind the link check.
- **No accounts** (record 0001 stands). Django's accounts, admin site, and sessions are not installed. One package, `backend/access/`, answers "who is this request from?"; no other code reads the cookie or a link's code.
- **The host:** what is special to Vercel is in two places: `backend/config/env.py` for the code, and the `[tool.vercel]` table in `backend/pyproject.toml` for the build. Whether the app is a site or a developer's machine comes from how it was started (`backend/config/wsgi.py` or `backend/manage.py`), not from a flag of the host.
- **Tests:** the backend's on a local Postgres; the components' with Bun; the browser's with Playwright.

## Consequences
- Built to be swapped, each held by a test in `backend/tests/test_shape.py`: who may open what; the database's address; the host. A different backend that serves the same API description needs no change in the frontend.
- Not built to be swapped: Django, and Postgres as the kind of database.
- A change to a route is two steps: change it, then `bun run api`. The check command fails until both are done.
- A developer needs Postgres, uv, and Bun on their machine.
- The app before this one was removed; 0007 and 0008 supersede 0002 to 0004.
