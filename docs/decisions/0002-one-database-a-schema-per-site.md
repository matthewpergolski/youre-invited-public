# 0002. One Supabase project, a schema per site

Status: Superseded by 0008
Decided: 2026-10-03

## Context
Dev and prod need separate data. Supabase's free plan allows two projects, and the second one is kept free for other work. Other projects may share this one later.

## Decision
- One Supabase project holds every site. Each site has its own schema: `invites_dev` and `invites_prod`. The database tests use `invites_test`.
- `SUPABASE_SCHEMA` tells a site which schema to use. `invite/store.py` refuses a name that is not on its list. It does not guess one.
- `supabase/schema.sql` is a template. It is applied once per schema, with the schema's name put in. `supabase/config.toml` lists the schemas the API exposes.
- The server uses the secret key. Row level security is on with no policies, so the public key can read nothing.
- The `invites_` prefix leaves room for the schemas of another project.

## Consequences
- One secret key opens every schema, so the dev site's key can write prod's replies. A command run by hand must name its schema every time.
- A schema cannot be renamed, because the text of its functions names it. To move one: copy, compare, then remove the old one.
- A change to the schema is applied to each schema in turn: test, then dev, then prod.
- Both sites call the one project each day, which keeps it awake.
- Two events at the same time need a new answer: more schemas, or an event column. That is not decided.
