# 0008. One Supabase project, with a schema and a login for each site

Status: Accepted (2026-12-03)
Decided: 2026-10-09

## Context
Dev and prod need separate data. Supabase's free plan allows two projects, and the second one is kept free for other work. Record 0002 kept the sites apart by a schema name that the server chose from a list, with one secret key for every schema, a SQL template, and Supabase's own API. The new app (0005) reaches Postgres through one address, with no Supabase API, so that design is gone.

## Decision
- One Supabase project holds every site. Each site has its own schema: `invites_dev_2` for dev and `invites_prod_2` for prod.
- Each site connects as its own database login, which owns its schema. The script that made each login, kept outside the repo, grants it nothing else. The site's `DATABASE_URL` holds it (`backend/config/env.py`).
- The project's admin login, `postgres`, is granted each site's login, so it reaches each site's schema.
- The code uses the project as plain Postgres. No code of the backend names Supabase (`backend/tests/test_shape.py`).
- Django's migrations make the tables. A developer applies them from a developer's machine to each site's schema in turn, dev then prod, before the code that needs them is deployed.
- The tables of the app before this one stay in `invites_dev` and `invites_prod`, for a way back.

## Consequences
- The sites' data stay apart only as far as their logins do. Seen as each site's login: on 2026-10-09, the dev login may use `invites_dev_2` and none of `invites_dev`, `invites_prod`, `invites_next`, `invites_test`, `umami`. On 2026-10-18, a note says the prod login may use its own schema only, and does not say which schemas were asked.
- Not verified: whether the dev login may use `invites_prod_2`, which was made after dev's check; either login's use of `public`, which Postgres opens to every login by default; any grant made since. The logins are inferred to stay apart, because the script grants each one nothing else.
- The admin login reaches each site's schema, and a wrong `DATABASE_URL` looks like a right one, so a command run by hand must name its schema every time.
- A new site needs a new schema and a new login, which a developer makes as the admin login, and then its migrations.
- Each site calls the project once a day (`backend/vercel.json`, `/api/keepalive`), which keeps the free project awake.
- The backend's tests and the browser tests run on a local Postgres, not on Supabase.
