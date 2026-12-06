# Start a new project from this template

**Not ready for strangers.** This repo still holds private data, and removing it comes first. This guide is a draft for that work.

This repo is an invitation site for one gathering: Django in `backend/`, React and TypeScript in `frontend/`, one deployment (`docs/decisions/0005-the-stack.md`).

## 1. Get the code

Start from a copy of the files with no git history. Do not push this repo's history to your own repo: it holds the history of the project this template came from.

1. Get the files. On GitHub, use "Use this template", which makes a new repo with no history. Or copy the files out of a clone, without its `.git` folder:

   ```sh
   git archive dev | tar -x -C <your new folder>   # run in the clone; the new folder must exist
   ```

2. If you copied the files, start a new history in your new folder. (A "Use this template" repo has one: clone it.)

   ```sh
   git init -b main
   git add . && git commit -m "Start from the template"
   ```

3. Make the working branch, and switch to it. Your main checkout stays on `dev` from now on. `main` is what prod runs, and it changes only at a release.

   ```sh
   git switch -c dev
   ```

4. Push `main` and `dev` to your own new repo.

## 2. Install the tools

You need uv, [Bun](https://bun.sh), Node (with `npm` and `npx`), the GitHub command (`gh`, for section 7), and Postgres 17 on your machine. Node runs the JavaScript lint in `tools/check.py`. Homebrew does not put this Postgres on your `PATH`, so add it, and start the server:

```sh
brew install postgresql@17 gh
echo 'export PATH="$(brew --prefix postgresql@17)/bin:$PATH"' >> ~/.zshrc && source ~/.zshrc
brew services start postgresql@17
```

Run each command in this guide from the repo's root folder, unless the step says otherwise. A command in parentheses, such as `(cd backend && ...)`, goes into a folder and leaves the shell in the root.

```sh
uv sync                                   # the repo's own tools and tests
createdb invitations                      # the local database (backend/config/env.py, LOCAL_DATABASE)
echo "INVITE_CODE=<a code of your own>" > backend/.env.local   # git ignores every .env* file
(cd backend && uv run python manage.py migrate)
(cd backend && uv run python manage.py loaddata harvest_supper)   # a made-up event, with its menu and its questions
(cd frontend && bun install && bun run build)
```

To see the site, run the preview, then open `http://127.0.0.1:8000/?k=<the code>`. Stop it with Ctrl-C.

```sh
(cd backend && uv run python manage.py runserver)
```

## 3. Switch on the git hooks

```sh
git config core.hooksPath .githooks
uv run tools/check_hooks.py               # says "git hooks: on"
```

- `pre-push` runs `tools/check.py` before a push (`tools/push_check.py`). It stops a push when the folder holds a change that is not committed.
- `pre-commit` and `post-checkout` belong to the `memory` command (step 4). Where it is not installed yet, they do nothing.

## 4. Set up the memory

The memory is required. `CLAUDE.md` reads it at the start of each session, and `tools/hand_back.py` finds each feature's spec in it (`memory-bank/notes/specs/`). The notes live outside the repo, in a folder that the `memory` command manages.

1. Install the `memory` command, from the package `cairnkit`, as a uv tool:

   ```sh
   uv tool install git+https://github.com/matthewpergolski/cairnkit
   memory --version
   ```

2. Run these once in your new folder:

   ```sh
   memory init            # makes the memory folder beside this one, and links it in as memory-bank/ (git ignores it)
   memory hooks install   # adds the session hooks of each agent tool it finds
   ```

- The session hooks start each agent session with what `memory load` prints, and remind the agent to record what it learned. For Claude Code they go in `.claude/settings.local.json`, which git ignores.
- `memory hooks install` says that it skips the git hooks: `core.hooksPath` points at `.githooks/`, whose `pre-commit` and `post-checkout` already call `memory`. The tool's other git hooks stay off in this setup.
- `docs/working/memory.md` says what each note holds.

## 5. Rename the app and make it yours

- The project's name is `invitations`. `git grep -n -i invitations` lists each place: the package names (`backend/pyproject.toml`, `frontend/package.json`), the local database (`backend/config/env.py`), the CI database (`.github/workflows/stack-checks.yml`), and the switch that `backend/manage.py` sets (`INVITATIONS_LOCAL`). Change them together, or keep the name.
- The foot of the card names who built the site: `frontend/src/components/MadeBy.tsx`. Put your own name and link there, or remove the line.
- The built-in house picture is `backend/events/private/house.jpg`, drawn by `tools/make_house_art.py`. Replace it with your own picture, or let the host upload one in the Event panel.
- `backend/events/fixtures/thanksgiving_dinner.json` holds the Thanksgiving starter menu, and `backend/tests/test_replies.py` loads it. Change both together if you change the menu. `harvest_supper.json` is the made-up event the tests and the browser tests run on: keep it, and add your own event beside it.
- The README describes this repo's event and sites. Rewrite the sections "The example event" and "Deploy" for yours.
- The event's words, dates, menu, and questions are rows in the database. The host changes them in host mode, with no deploy.

What to keep:

- Keep `backend/`, `frontend/`, `tools/`, `tests/`, `docs/`, `.github/`, and `.githooks/`.
- Keep `CLAUDE.md`, `AGENTS.md`, `GLOSSARY.md`, and `.claude/` if you work with a coding agent. `CLAUDE.md` asks for a `CLAUDE.local.md` with the project's own rules: git ignores that file, so write your own.

## 6. Run the checks

```sh
uv run tools/check.py                                # every check, in one list
uv run tools/check.py --browser                      # and the browser tests (first, once: (cd frontend && bunx playwright install chromium webkit))
```

GitHub runs the same list on each pull request that is ready (not a draft), and on each push to `dev` and `main` (`.github/workflows/`). A draft starts no job, so it uses no Actions minutes. The backend and frontend checks run there only when their folders change. They need no secret.

## 7. Work in branches

1. Start one feature in its own worktree, from `dev`. Git ignores `.worktrees/`. Do the feature's work in that folder, not in the main checkout.

   ```sh
   git worktree add .worktrees/<slug> -b feature/<slug> dev
   ```

2. Write the spec and agree it before you build.
3. Build with tests first. Run the checks in the worktree.
4. Open a draft pull request into `dev` (`gh pr create --draft`). Its form is in `.github/pull_request_template.md`.
5. Have a reviewer who did not write the code read the diff. When the review passes, mark the pull request ready (`gh pr ready <number>`). That starts the checks. Wait for them on the last commit.
6. Run `uv run tools/check_merge_ready.py <number> --head <full SHA the reviewer passed>`. Run `uv run tools/check_merge_attribution.py --base origin/dev --pr-body-file <body>` on the final description. Then merge as one commit (a squash).
7. In the main checkout, run `uv run tools/hand_back.py <slug> --changed "<what changed after approval, or nothing>" --dry-run`, then the same without `--dry-run`. It removes the worktree and the branch. It writes a line into the feature's spec in `memory-bank/notes/specs/<date>-<slug>.md`, in the memory of step 4. With no spec, it says so and goes on.

The full steps are in `.claude/skills/implement-feature/SKILL.md` and `docs/working/several-features.md`. A release moves `main` to `dev` as a fast-forward, with a tag `v<number>` and a GitHub release: `.claude/skills/release/SKILL.md`.

## 8. The accounts, and where each secret goes

All of these have a free plan.

| Service | Used for | Where its secrets go |
|---|---|---|
| GitHub | The repo; the checks; a push starts a deploy | No secret: the checks need none |
| Vercel | Hosting: one project per site | The project's environment variables. `uv run tools/site_settings.py` saves `DATABASE_URL`, `SECRET_KEY`, `INVITE_CODE`, and `HOST_CODE`; with `--daily-call-only`, `CRON_SECRET`. It needs the Vercel command-line tool, signed in. |
| Supabase | The Postgres behind the sites. No code names it: the code knows only the address (`docs/decisions/0005-the-stack.md`) | The database address goes in `.env.sites.local` as `<NAME>_DATABASE_URL`. `tools/site_settings.py` reads it from there. |
| Your mail account (optional) | An email to the host on each reply | `uv run tools/mail_settings.py --project <Vercel project>` asks for the `SMTP_*` settings, tries them, and saves them to the project. The host's help page is `backend/events/private/email-setup.html`. |
| Umami (optional) | Counting visits | `UMAMI_SCRIPT_URL`, `UMAMI_WEBSITE_ID`, and `UMAMI_DASHBOARD_URL`, in the project's environment variables. |

- Locally, settings go in `backend/.env.local`. Git ignores every `.env*` file except `.env.example`.
- `tools/site_settings.py` writes each site's guest link and host link to `.env.sites.local`. That file is their only copy.
- A free Supabase project with no activity for about a week is paused. The daily call to `/api/keepalive` (`backend/vercel.json`) prevents that; it needs `CRON_SECRET`.
- The flight's map pictures come from NASA GIBS and the USGS National Map. They need no account.

## 9. Deploy

1. Make a Postgres database for each site, and put its address in `.env.sites.local`.
2. Make one Vercel project for each site, linked to the repo, with its root folder at `backend/`. The dev site builds from `dev`, and prod from `main`. Vercel builds the frontend in the same deployment (`[tool.vercel]` in `backend/pyproject.toml`).
3. Give the site its settings: `uv run tools/site_settings.py --project <Vercel project> --name <NAME> --site https://<the site>`. This makes the site's `INVITE_CODE`. The site does not start without `DATABASE_URL`, `SECRET_KEY`, and `INVITE_CODE`. Without `HOST_CODE` it has no host mode.
4. Run the migrations from your machine, never during a request: `(cd backend && DATABASE_URL=<the site's> INVITE_CODE=<the code from step 3> uv run python manage.py migrate)`. Do this before you deploy the code that needs it.
5. Push. A push to `dev` deploys the dev site; a push to `main` deploys prod. A changed setting takes effect at the next deployment.
