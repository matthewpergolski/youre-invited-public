# You're invited

A one-page invitation site for one gathering, with a potluck reply form. A guest opens one shared secret link: no
account, no app, no guest list. The host has a second link that shows every reply and edits the menu.

It runs as one small Python function on Vercel with one Postgres database (Supabase's free plan works), both on free
plans. The event it ships with is a made-up one, [Harvest Supper](#the-example-event).

- **A guest's visit.** A short flight from the stars down to the host's town, then one card that asks "Can you make
  it?", one question at a time. After a yes, a countdown, a drawn dinner table with every dish so far, and calendar
  links for Apple, Google, and Outlook.
- **Potluck without the group chat.** Dishes come from a menu the host edits. A dish another family has is crossed out
  with their name; a dish several families may bring stays open.
- **A host link, not an account.** Replies, headcount, allergies, who has not answered, and a switch that emails the
  host on each new reply.
- **Many occasions.** A look for each (Thanksgiving, Christmas, birthday, baby shower, and more), light and dark, and
  less motion for people who ask for it.
- **Private by default.** No street address anywhere, pages that ask not to be listed, and personal details that go
  after the event.

To start a project of your own from this template, follow [docs/new-project.md](docs/new-project.md).

## Try it

You need [uv](https://docs.astral.sh/uv/), [Bun](https://bun.sh), and a Postgres on your machine.

```sh
uv sync
createdb invitations
cd backend
echo "INVITE_CODE=made-up-code-for-the-browser-tests" > .env.local   # never committed; add HOST_CODE=<16+ characters> for host mode
uv sync
uv run python manage.py migrate
uv run python manage.py loaddata harvest_supper        # the made-up event
cd ../frontend && bun install && bun run build && cd ../backend
uv run python manage.py runserver                      # then open http://127.0.0.1:8000/?k=made-up-code-for-the-browser-tests
```

## What a guest sees

1. The first visit to each invitation opens with a short flight: a turning globe, then down to the host's city. Clouds part to show the house. A later visit goes straight to the card; "Watch the flight again" at its foot replays it. A browser without WebGL gets a flat-map planet in place of the globe.
2. The invitation card asks "Can you make it?". A sun or moon button in its corner switches between the cream look and a dark one. The first look follows the device; a choice is kept on that device.
3. "No" asks for the last name only.
4. "Yes" asks one question at a time: last name, headcount, who is coming, dishes, allergies.
5. A blank box says what is missing when Next is pressed, and a box that is full says so. The dishes come from the menu, which the host can change. A family can pick more than one. A dish another family has is crossed out, with that family's name under it. A dish several families may bring stays open and lists who has one so far; so does "Other". One line names the host's dishes.
6. After a "Yes", a large countdown runs to the start of the gathering. Below it a drawn dinner table shows every dish so far, with the family's own plates ringed, and calendar links for Apple, Google, and Outlook. Tapping a dish names who is coming from that family.
7. Right after a reply the card steps aside for a moment, so the house shows with a few words over it, then comes back at the thanks. A tap ends it early.
8. A later visit from the same browser opens on the house with "Welcome back", then shows the reply and lets the family change it. "Keep my reply as it is" leaves a change without saving.

## Host mode

The host has a second secret link, `https://<site>/?host=<HOST_CODE>`. Opening it makes that browser the host for 60 days.

- The host link opens on **Your invitations**. A tap on a row opens that invitation, and the bar names it. **+ New invitation** copies one that has a name, or starts from a theme's menu, where the host keeps the dishes he wants. A new invitation's guest link stays locked until its name and dates are set; **Use these dates** in Links keeps the dates it started with.
- **Practice**, on the admin's list, opens a practice invitation (`/practice`): the guest's whole path, from the flight to the thanks and "Welcome back", with a made-up event and made-up families. A bar at the top changes the look, light or dark, less motion, and sound, at once. **See the email** shows the reply email of that look, from a sample reply. **Start over** goes back to the welcome. Nothing is saved or sent, and a reload starts it fresh. Only the admin's browser opens it; any other gets the locked page.
- The bar names the site: dev, prod, or local. Beside it, the version and the commit the site was built from, such as `v0.2.0 · 68f7a0c`. A guest sees neither.
- The card shows the host's own view: the countdown and the dinner table, with the host's plates glowing. The host is not asked "Can you make it?". **Reply for a family** opens the form; **View as a family** shows the card as a family that has replied sees it; **Back to the table** returns to the host's view.
- **Links** starts with **Send the invitation**: a ready message with the guest link and no address. Send opens the phone's share sheet (Messages, Mail, and the rest); Email and Text open the device's own app with the message filled in; Copy message copies it. A share sheet does not say who a message went to, so the host writes that down: **Who you have invited** takes last names, and shows each family as coming, not coming, or no reply yet.
- **Links** also shows this site's two links, the guest link to share and the host link to keep. Each has a Copy button. The guest link's Open shows it as a guest sees it; the host link has no Open. When the site was given the other site's links as settings, those show below, each with Copy and an Open that opens another tab.
- **Replies** also has a line with an **Analytics** link, only when the site has `UMAMI_DASHBOARD_URL`. It opens Umami's numbers in another tab. Host mode itself is never counted.
- **Replies** lists every reply with headcount, names, dishes, and allergy notes, with the totals, the dishes nobody has taken, and the invited families that have not replied.
- **Replies** also has the switch **Email me when a family replies**. On: each new or changed reply from a guest sends one email to the host. Turning it on sends a test email first, and **Send a test email** sends one at any time. A reply saved in host mode sends none. The reply is saved before the email is tried, so a failed email never reaches the guest. The switch is locked on a site with no mail settings. A link under it, always there, opens the host's help page (`/host/email-setup`): how to get an app password, and how to load the settings. A made-up reply under a name that starts with "Zztest" (the name a check of the site uses) sends no email, also in a practice run.
- That switch is the admin's: it mails the site's own address. The host of one invitation gets an address box in its place, under the same words. Saving an address sends one email there, with a **Confirm** button, and nothing else goes there until its owner presses it. Then each reply to that invitation goes there too, in the same email, and each one counts in the invitation's 30 emails an hour. The confirm link works once, for 24 hours, and its page has **No, this was not me**. A new address starts the confirm again, and the old one gets one line: "Replies to … no longer come here." Confirm emails have a limit of their own for each invitation: one an hour and three a day, kept through a stop or a change, and apart from the 30 an hour, so they never hold back a reply email. The confirm email's subject holds no word of the invitation's name. The line to an old address always goes, outside the 30. The admin sees the host's address in Links, mostly hidden, and can stop it. A new host link keeps the address, and its question in Links names it, beside **Stop the host's emails**.
- The host can reply for any family, one after another, and can delete a reply.
- **Menu** shows the dish buttons a guest sees; the host taps the ones he is bringing. Below them the host adds, renames, hides, and reorders dishes (the arrows on each row), and marks the ones several families may bring. A save changes what guests see at once. A dish a family is bringing cannot be hidden.
- One panel shows at a time. A look at the replies keeps menu changes not saved yet; closing the menu with its own button drops them.
- A guest link cannot reach any of this. A site with no `HOST_CODE` has no host mode.

Anyone who has the host link is the host. To take it back, change `HOST_CODE` and deploy.

## What is deliberately not here

- **No address.** The street address and the house's exact location are not in any file. Guests get the address from the host directly. The flight lands on the city, not the house.
- **No photo of a real house.** The built-in picture behind the card is a drawing made by `tools/make_house_art.py`. A host may set a picture of their own; the server strips its place and camera data.
- **No guest gate.** One shared link opens the invite, and any last name can reply. Only the browser that sent a reply can change it; another
  browser that types the same last name is refused. To free a name, the host deletes the reply.
  The host may keep a checklist of who was invited. It shows who has not replied; it gates nothing.


## The example event

The site is set up for one gathering at a time. The one in the repo is made up: Harvest Supper, at the Alder home in
Cane Creek, on Friday, October 3, 2031, at 6 pm Central (`backend/events/fixtures/harvest_supper.json`). Replies are
asked for by September 20. The invite closes itself after October 4, 2031. Cane Creek is made up; the flight lands on
Decatur, Alabama, the built-in town, until the host picks another in the Event panel.

What names the event, and where:

| What | Where |
|---|---|
| The wording on the card, the date, the place line, the reply-by day, the last day | The host's Event panel (saved in the database) |
| The starting list of dishes and questions | A fixture under `backend/events/fixtures/`, then the host's Menu and Questions panels |
| The town the flight lands on | The host's Event panel, "Place on the map" (any US town); the server fetches its pictures after Save |
| The built-in picture behind the card | `tools/make_house_art.py` → `backend/events/private/house.jpg`; or the host's own picture in the Event panel |
| The link preview pictures, and the emails' moving ones | `tools/preview-card.html` and each theme's colours, mascot, and `motion`, then `node tests/browser/preview.mjs` (needs `ffmpeg`) → `backend/events/open/themes/<key>.png` and `<key>.gif` (add `--neutral` to remake `open/preview.png` too; name keys to make only theirs) |

## Run it

The steps are under [Try it](#try-it). Two fixtures load an event with its starting menu and questions:

```sh
uv run python manage.py loaddata harvest_supper        # the made-up event, with a guest code for the browser tests
uv run python manage.py loaddata thanksgiving_dinner   # a plain Thanksgiving menu with no guest code
uv run python manage.py stamp_guest_code               # after thanksgiving_dinner: copies INVITE_CODE onto it; skip for harvest_supper
```

## Test it

```sh
uv run tools/check.py             # root + stack: lint, tests, types, stories, the build
uv run tools/check.py root        # repo-root checks only (CI's checks.yml)
uv run tools/check.py --browser   # then the browser tests too (first: cd frontend && bunx playwright install chromium webkit)
uv run tools/check.py --browser --affected   # only the browser specs the changes since origin/dev need, and a smoke set
uv run tools/affected_specs.py    # say which specs those are, and why, with the commands to run them in frontend/
```

A pull request runs the browser specs for what it changed (`--affected`). The full browser run, with `--safari`,
happens once per batch on `dev` and before each release.

A browser test runs in setups: an engine (Chrome's, or Safari's) at a size (phone, or desktop). The layout, look, and
screen-size specs run in each setup of the run: Chrome's two, and all four with `SAFARI=1`. The data-flow specs
(replying, cookies, links, the host saving, the email) run only in the setups that `DATA_TEST_SETUPS` names. With
nothing set, that is `safari-phone`, because guests open the link on iPhones. `DATA_TEST_SETUPS=all` runs them in every
setup of the run again, and a list such as `DATA_TEST_SETUPS=chrome-desktop,safari-phone` runs them in exactly those.
The default and the list of data-flow specs (`DATA_SPECS`) are in `frontend/playwright.config.ts`. A spec that also
checks a layout, a size, or one engine is not on that list. The batch run (`--safari`) runs every spec in all four
setups, whatever `DATA_TEST_SETUPS` says. A data-flow spec run by hand with `--project=chrome-phone` finds no tests; run
it there with the setup named, as in `DATA_TEST_SETUPS=chrome-phone bunx playwright test e2e/email.spec.ts`. A file that
shapes every page (the page's root, its styles, the server), and a file the picker cannot map, ask for the full run.

This computer runs one browser run at a time, from any checkout: a run that finds another one going waits its turn, and
says who holds it (`frontend/e2e/run-lock.mjs`, from Playwright's global setup). A turn left by a run that died is taken
over, also after a reboot. The runs that wait take the turn in the order they came; a waiting run that stops looking for
its turn (Ctrl-Z, a debugger) loses its place after 30 seconds. A run holds the turn for 90 minutes at most; then it
stops. A run that holds the turn but is stopped or hung loses it 92 minutes after it took it. CI skips the lock;
`BROWSER_RUN_LOCK=off` skips it for a run in parallel on purpose.

A browser run has 6 workers, which run tests side by side. Each worker has its own server, port, and copy of the
run's database (`backend/config/checkout.py`, `frontend/e2e/starting-points.sh`). Each test starts from the made-up
event (`frontend/e2e/fresh.ts`), so the workers can take the tests in any order. `BROWSER_WORKERS=1` to `8` sets the
count; Playwright's own `--workers` does not, because each worker needs a server. A run that was killed hard leaves its
servers up; the next run in that checkout stops them first (`frontend/e2e/stale-servers.mjs`), and only those.

A push runs `tools/check.py` (the single check list) before it leaves this machine (`.githooks/pre-push`;
what it decides is in `tools/push_check.py`). It stops when the folder holds a change that is not committed, or a
file that git does not track. Switch that on once in a new clone. When `tools/check.py` (all parts, with or without
`--browser`) already passed in this checkout on the files that the push carries, the push says when, and does not run
it again. `PUSH_CHECK_FULL=1 git push` runs it anyway.

**First, look in `.git/hooks`.** `core.hooksPath` turns off every hook there. If `memory hooks install` wrote hooks
there, do not set it. Add these lines to the end of each of those hooks (`pre-commit`, `post-checkout`, `pre-push`),
so that it also runs its file in `.githooks/`:

```sh
_in="$(mktemp)"; cat > "$_in"
_top="$(git rev-parse --show-toplevel 2>/dev/null)"
if [ -n "$_top" ] && [ -x "$_top/.githooks/$(basename "$0")" ]; then
  "$_top/.githooks/$(basename "$0")" "$@" < "$_in" || { _rc=$?; rm -f "$_in"; exit $_rc; }
fi
rm -f "$_in"
```

With no hooks there, set the folder instead:

```sh
git config core.hooksPath .githooks
```

`uv run tools/check_hooks.py` runs each hook in a throwaway repo and says whether it really calls its file in
`.githooks/`. `tools/check.py` runs it too, and a session start warns when it fails. Do not skip it (`--no-verify`).

## Architecture


What the app is made of today, and what talks to what. The diagram is made from `docs/architecture.json` by the `architecture-map` skill; do not edit it here.

<!-- architecture-map:start -->
```mermaid
flowchart LR
  subgraph L_people["People"]
    n_guest(["Guest"])
    n_host(["Host"])
  end
  subgraph L_browser["In the browser"]
    n_react["React app"]
    n_umami("Umami")
    n_flight["The flight"]
  end
  subgraph L_vercel["On Vercel"]
    n_cdn["The app's code"]
    subgraph F_django["Django, one function"]
      n_access["Access"]
      n_api["API"]
      n_pictures["Private pictures"]
      n_rules["Models, rules"]
      n_ping["Daily call"]
      n_mailer["Email sender"]
    end
  end
  subgraph L_data["Data and outside services"]
    n_db["Postgres"]
    n_smtp("Mail server")
  end
  n_guest --> n_react
  n_host --> n_react
  n_react -->|"loads its code"| n_cdn
  n_react -->|"requests"| n_access
  n_react -->|"visits"| n_umami
  n_access --> n_api
  n_api --> n_rules
  n_rules -->|"address"| n_db
  n_flight --> n_pictures
  n_mailer --> n_smtp
  classDef swap stroke:#a8690a,stroke-width:2px,stroke-dasharray:6 3;
  class n_react,n_umami,n_access,n_api,n_db,n_smtp swap;
```

The parts, the files each one stands for, and what is built to be swapped: [docs/architecture.md](docs/architecture.md).
<!-- architecture-map:end -->

## The stack

Django in `backend/`, React and TypeScript in `frontend/`. The reason and the shape are in
`docs/decisions/0005-the-stack.md`. How to run and check it is under **Run it** and **Test it** above.

It needs uv, [Bun](https://bun.sh), and a Postgres on this machine (`brew install postgresql@17`).

A browser test has no keyboard on screen, so it cannot show a box that a phone's keyboard covers. An iPhone
simulator can. With the preview running on a made-up event (never a real site: the recording shows the page):

```sh
uv run tools/phone_walk.py "http://127.0.0.1:8000/?k=<the code>"   # needs Xcode and an iOS simulator
```

It opens the address in the simulator's Safari, answers the reply form as a guest's fingers do
(`frontend/simulator/`: the steps, and the Apple UI test that taps and types), and writes a recording and one
picture of the whole walk to `data/phone-walk/`. It is not part of `tools/check.py` or of GitHub's checks. A
simulator is milder than a phone: a real iPhone has the last word. What the page must know about a phone's
keyboard is in `frontend/src/keyboard.ts`.

After a change to a route in `backend/events/api.py`, run `bun run api` in `frontend/`: it writes the API's
description and makes the frontend's types from it. `bun run storybook` shows each component by itself.

An event's menu and its questions are rows in the database. `loaddata <fixture>` loads an event with its
starting ones (`backend/events/fixtures/`). The host removes a reply in host mode; from a terminal,
`uv run python manage.py remove_reply <last name>` does the same, on the site's one event; with more than one event, add `--event <id>`. The rules of a reply are in `backend/events/replies.py`,
and only there.

The host changes the event's own words and dates in the Event panel: its name, the day and time with the time
zone, the place line, the host's name and family name, the day to reply by, and the invitation's last day. It
is edited as Questions is: Edit, then a tap on a row opens its boxes under it, one row at a time; each change
is saved at once, with no deploy; then Done. A change that is refused saves nothing, and the words say why
beside its box. The rules are in `backend/events/record.py`, and only there. Each change, and each
refusal, leaves one line in the site's log with the names of the fields, never what was typed.

The host can put a picture of their own behind the card, in the same panel. The host's browser shrinks it and
paints in what the host chose (an evening look, and spots hidden with the colour around them: a house number,
a licence plate); the file itself never leaves that browser. The server reads what is sent in full and makes
it anew as a JPEG with nothing beside its pixels (no place, no camera), of 350 KB at most, and keeps it in one
row beside the event (`backend/events/picture.py`). `/api/photo` answers it, behind the link as before; an event
with no picture of its own shows the built-in one. This needs Pillow. Before a chosen picture is used, the host
can try it on the page ("Try it on the page"): the host's own browser shows it behind the card, through a
practice run too, and nothing is sent until "Use this picture" (`HostMode.tsx` holds the trial).

The host changes the questions in the Questions panel: the words of each one, whether it is asked, and whether
it must be answered; and, for a question of the host's own, its kind (yes or no, a short answer, multiple choice).
"Can you make it?" stays first, because a No ends the form there; every other question, built in or the host's
own, has a place in one order that the host changes (`questions._in_order`), and the form asks them in it.
What each setting means for a reply is in `backend/events/replies.py` (`cleaned`): a question that is not asked,
or that was left empty, has no value. A reply with no last name is saved as "Guest", with a number of its own. A
page sends back the mark of the questions it has (`questions.stamp`); a reply from a page with older questions
is refused whole, and the page gets the new ones.

The host can be told of each new or changed reply by email: a switch at the foot of Replies. The site sends
through the host's own mail account, named by the `SMTP_*` settings (`backend/config/env.py` reads them; a
site without them starts, and has the switch locked). The reply is saved before the email is tried, a guest
waits 8 seconds at most, and a mail failure never reaches a guest (`backend/events/mail.py`). In the tests a
folder stands in for the mail server (`MAIL_STAND_IN`, honoured on a developer's machine only).

The card has two looks, cream and dark. A script in the page's head (`backend/events/shell.py`) sets the look
before anything is drawn: the choice saved on the device, or else the device's own setting. The button in the
card's corner changes it (`frontend/src/look.ts`). The dark look changes the card's colour variables in
`frontend/src/styles/base.css` and nothing else; a browser test measures the contrast of every text in both looks
(`frontend/e2e/contrast.ts`). A household that is coming, and the host, see a countdown to the event's start
(`Countdown.tsx`), and the date has a small label of the days to go, counted in the event's own time zone.

Around the card is a scene, for the eye only (`frontend/src/components/Scene.tsx`): the house picture, served
behind the link (`/api/photo`, `backend/events/pages.py`); leaves and treats that fall; a pumpkin; and a large
turkey that walks, and bumps the pumpkin at the end of its walk: the pumpkin is lobbed off the screen, behind the card,
and a new one falls from the sky into the corner (not while a guest types, and not where the card is over
the corner: the bump could not be seen there). The turkey calls at its first walk, then at most once in two
minutes. The card has a button that switches its sound off and on; the browser remembers the choice, and a tap
that switches it on calls at once. After a reply the card dips away, the house shows with a line over it, and the card comes
back at the thanks; a family that comes back, and the host, open on the house (`frontend/src/scene.ts`). A
person who asked for less motion gets none of the motion. The browser tests and the page tests run that way
too, except the tests of the motion itself (`e2e/scene.spec.ts`, `scene.test.ts`).

A first visit to a guest's invitation opens with the flight (`frontend/src/flight.ts`, `components/Flight.tsx`): the
stars, Earth, the way down to the city, the clouds, the house; then the card. It plays once for each invitation in a
browser; "Watch the flight again" at the foot of the card plays it once more; a tap or a key skips it; a person who
asked for less motion gets none. Its pictures are this site's own, behind the link and kept by no cache (`/api/map/<size>/<level>.jpg`, The host of one invitation sees it once too, with a mark of its own, then host mode's welcome. The admin's host mode, the host's list, and the locked page have no flight.
`/api/earth.jpg`; the files live in `backend/events/private/`).
Its tests ask for motion (`e2e/flight.spec.ts`, `flight.test.ts`).

Every page says in its head what a guest's page should (`backend/events/shell.py`, `card`): that it must not be
listed, the tab's icon, and the lines that an app reads to show a texted link as a card. The icon is the emoji of
the invitation's theme. A page with no invitation behind it has an envelope: the locked page, the host's list, and the
page that an old tab's calendar link opens. The card's picture
(`/preview.png`) and `/robots.txt` are open to anyone. A guest's link answers with its event's card (its name, its
day, and its theme's picture at `/preview/<key>.png`), then a script takes a person on to `/`: a fetcher that shows a
link as a card keeps no cookie and runs no script, so it stays on that answer. Every other page has the plain card, with
no occasion, date, hour, or place in its words or its picture: the locked page, a closed event, the host's pages, and
an event with no name. A day that the host has not set stays off the card. The tab's title is the event's name and
"Invitation". Every answer says that no other site may show it in a frame, and that it must not be listed
(`backend/config/middleware.py`). After the event's last day, a browser that came by a link is told that the
event has come and gone, and is thanked; a stranger still gets the locked page.

A browser that replied on the earlier app is still known (`backend/access/`): this app reads that app's three
cookies, checks each with `COOKIE_SECRET`, and gives its own. Those cookies stay beside this app's. The earlier
tables stay read only in `invites_dev` / `invites_prod`. Several invitations cannot go back to the one-event app,
so the commands that copied replies to and from those tables are gone; git's history holds them.

A guest's page counts visits with Umami, the host's own counting tool, when the site has the two settings
`UMAMI_SCRIPT_URL` and `UMAMI_WEBSITE_ID` (`backend/config/env.py`). The server gives the two values to a
guest's page only (`/api/invite`, `counting`); the page then loads the script (`frontend/src/counting.ts`).
It counts the page view, `reply-started`, `reply-sent`, `reply-not-saved`, `calendar-tapped`, `plate-tapped`, and
`sound-switched` (to off or to on),
with no name and nothing a guest typed. `reply-not-saved` is a reply that was not saved; it carries the number the
server answered with (`409` a dish just taken or the questions changed, `400` an answer missing, `0` no answer at
all), so that a guest whose reply failed can be seen the day after. The host's page gets no values and is never counted. With `UMAMI_DASHBOARD_URL`, the
Links panel has an **Analytics** link. In the browser tests the test answers for the tool's address.

The admin's host bar names the site: `prod` for the branch `main`, the branch's own name for any other, `local` on a
developer's machine, with the version beside it. The admin's Links panel names it too, and shows the version and the
browser under each feedback note. The host of one invitation sees neither: its Links panel says "Your links". A site
that has the two settings `OTHER_GUEST_LINK` and `OTHER_HOST_LINK` (both, as `https://` addresses) shows the admin the
other site's two links under that site's name, so the admin copies them from either site. Only the admin is sent them.

The host of the site calls `/api/keepalive` once a day (`backend/vercel.json`) with the site's `CRON_SECRET`.
The address reads one row, which keeps a free database from being paused. Without the secret it refuses
everyone. `uv run tools/site_settings.py ... --daily-call-only` saves a new secret, and nothing else.

The same call then cleans up after old events (`backend/events/cleanup.py`). It measures the whole database. Past
the line (75% of 500 MB), it removes what no one needs, oldest first: town pictures that no event names, then the
personal details of events 90 days over, then those events' own pictures. With `FORGET_DETAILS=after-90-days`, it
forgets the details of each event 90 days over, whatever the size. It never removes an event, a household's name, its
answer, its headcount, or its dishes. It warns first: an email to the admin, with the copies (a CSV for each event,
the picture as a JPEG), and it removes an item only on or after the date that email names, 7 days on. No copy, no delete. In `watch`, the
default, it only writes its plan to the log each day, and emails it on a day the size is at or over the line.
`uv run python manage.py cleanup` prints today's plan; `--apply --schema <name>` does the day's work at once. It
refuses while `MAIL_STAND_IN` is set, and it prints the database's host and the admin's address, mostly hidden.
Then it asks for a typed yes. With no terminal it refuses, unless `--yes` is given.

A dish's picture is one of thirteen drawings. The words of the dish's present name pick it, so a renamed dish
gets the picture of its new name; a dish that no word fits gets the covered dish. The host can pick another in
the Menu panel, and that pick stays. The rule is in `backend/events/drawings.py`; the page only draws the
picture the server names (`frontend/src/components/dishArt.tsx`).

Dev and prod both run this stack: two Vercel projects (`<your-dev-project>` and `<your-prod-project>`), each with root
`backend/`, schemas `invites_dev_2` and `invites_prod_2`. The earlier app's tables stay in `invites_dev` and
`invites_prod` (read only) for a way back.
Vercel builds the frontend in the same deployment (`[tool.vercel]` in `backend/pyproject.toml`). The
site needs three settings and does not start without them: `DATABASE_URL`, `SECRET_KEY`, `INVITE_CODE`. A
fourth, `HOST_CODE`, is the code of the host link: a site without it has no host mode. A site does not start
with an `INVITE_CODE` or a `HOST_CODE` shorter than 16 characters; a developer's machine accepts any code.
`uv run tools/site_settings.py` makes and loads them, and writes the guest link and the host link to
`.env.sites.local`; its first lines say how. With `--host-code-only` it gives a site that has its other
settings the host code alone, and signs no browser out. To close a leaked guest link, run
`DATABASE_URL=<the site's> uv run python manage.py new_guest_code [--event <id>]` in `backend/`: the old link and every browser it let in stop, and the Links panel shows the new link. Run a migration from a developer's machine, never during a request:
`DATABASE_URL=<the site's> INVITE_CODE=<the site's> uv run python manage.py migrate` in `backend/`. Without the site's own code, `backend/.env.local` supplies another one.

## Layout

| Path | What it holds |
|---|---|
| `backend/` | The Django app: routes, rules, mail, pictures, migrations. Vercel root for both sites. |
| `frontend/` | The React page (Vite, Bun), Storybook, and Playwright checks. |
| `backend/events/private/` | The built-in house picture, earth picture, map tiles, and the host's email-setup page. |
| `backend/events/open/` | The link preview pictures (`preview.png`, and `themes/<key>.png` for each theme). |
| `docs/decisions/` | The few decisions that shape the code, and why. Read them before you change how the system is built. |
| `.github/` | The form of a pull request, and the checks GitHub runs on each one that is ready (not a draft) and on each push to `dev` and `main`. |
| `tests/` | Root tools' unit tests, and `tests/browser/` helpers for demos and the preview picture. |
| `tools/` | Scripts that make the house picture, the map pictures, and the preview picture; site and mail settings; `check.py`; the export used for a way back. |
| `originals/`, `data/` | Local only; git ignores both. Unedited pictures and local scratch. |
| `.worktrees/` | Local only; git ignores it. One folder for each feature that is in work (a git worktree). |

## Settings

Both sites read these from the Vercel project (and the local preview from `backend/.env.local`):

| Name | Meaning |
|---|---|
| `INVITE_CODE` | Finds the invitation the site had before each invitation got its own guest code (migration `0012` copied it onto that row). By itself it opens no link: a guest link is `https://<site>/?k=<that invitation's code>`, and `manage.py new_guest_code` makes a new one. |
| `HOST_CODE` | The secret on the end of the host link: `https://<site>/?host=<HOST_CODE>`. Blank means no host mode. |
| `SECRET_KEY` | Signs Django's cookies. Each site needs its own. |
| `COOKIE_SECRET` | Today's app's cookie key; kept so a browser that replied before the move is still known. |
| `DATABASE_URL` | Postgres for this site's schema (`invites_dev_2` or `invites_prod_2`). |
| `CRON_SECRET` | Vercel sends it with the daily keep-alive call. Blank means the address refuses everyone. |
| `OTHER_GUEST_LINK`, `OTHER_HOST_LINK` | The other site's two full links, so the host can copy them from either site. Optional; both or neither. |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD` | The mail account that emails the host on each reply. Optional. `uv run tools/mail_settings.py` loads them; `backend/events/private/email-setup.html` has the steps. |
| `SMTP_PORT`, `SMTP_FROM`, `SMTP_TO` | Optional. Port (587 when blank; 465 also works), from address, and to address. |
| `UMAMI_SCRIPT_URL`, `UMAMI_WEBSITE_ID`, `UMAMI_DASHBOARD_URL` | Optional counting with Umami. |
| `CLEANUP` | `watch` (blank) or `on`. What the daily cleanup does: list its plan, or warn and then remove. |
| `FORGET_DETAILS` | `after-90-days` (blank) or `when-full`. When an event's personal details go: 90 days after it, or only when the size passes the line. |
| `CLEANUP_AT_PERCENT`, `DATABASE_LIMIT_MB` | The line, as a share of the database's limit. 75 and 500 when blank. |
| `CLEANUP_KEEP` | Event ids, comma between, that the cleanup never touches. Optional. |

`uv run tools/site_settings.py` makes and loads the link codes and database settings for a site.

## The pictures

- `uv run tools/make_house_art.py` draws `backend/events/private/house.jpg`, the built-in picture behind the card.
- `uv run tools/fetch_earth.py` downloads `backend/events/private/earth.jpg`.
- `uv run tools/fetch_map.py` rebuilds the built-in Decatur set under `backend/events/private/map/`.
- Another town's pictures are fetched by the server after the host saves it (`backend/events/townmap.py`).
- `node tests/browser/preview.mjs` builds `backend/events/open/themes/<key>.png` (the link picture) and `<key>.gif` (the emails' moving picture: the theme's `motion`, played once) from `tools/preview-card.html`, with `ffmpeg`. A new theme needs this: a backend test fails until both are there, and until the GIF is 1 MB or less, 5 s or less, and starts and stops on the PNG.

## Deploy

One private GitHub repo, two branches, two sites. A push deploys by itself.

| Branch | Vercel project | Database schema |
|---|---|---|
| `dev` | `<your-dev-project>` (root `backend/`) | `invites_dev_2` (earlier tables stay in `invites_dev`) |
| `main` | `<your-prod-project>` (root `backend/`) | `invites_prod_2` (earlier tables stay in `invites_prod`) |

Both sites use one Supabase project, `<your-supabase-project>`, as plain Postgres with a per-site login.

- Work on `dev` and push. Only the dev site rebuilds.
- To release, move `main` to `dev` as a fast-forward and push; only prod rebuilds. Each release has a version (`version` in `backend/pyproject.toml`), a tag `v<number>`, and a GitHub release with its notes. The steps are in `.claude/skills/release/SKILL.md`.
- Each Vercel project holds its own settings. A changed setting needs a new deployment.
- Run a migration from a developer's machine: `DATABASE_URL=<the site's> INVITE_CODE=<the site's> uv run python manage.py migrate` in `backend/`. Without the site's own code, `backend/.env.local` supplies another one. For a release, follow `.claude/skills/release/SKILL.md`.
- Apply a migration before the code that needs it is deployed.
- Browser checks against a deployed site: set `INVITE_LINK` / `HOST_LINK` and use the frontend Playwright suite, or a one-off demo script.

## Depends on

Everything here is on a free plan. If one of these changes, this is the list to check.

| What | Used for | Limit that matters |
|---|---|---|
| GitHub | The repo; a push starts a deploy | None in practice |
| Vercel, Hobby plan | Hosting and the one Python function | Personal, non-commercial use only |
| Supabase, Free plan | The replies | Two active projects allowed, one used. **A project with no activity for about a week is paused**, and replies stop until it is restored in the dashboard. A daily Vercel cron calls `/api/keepalive`, which reads the database once. |
| The host's own mail account (SMTP) | The email to the host on each reply | Optional. The limits are the mail service's own |
| NASA GIBS and USGS The National Map | The source of the flight's map pictures: Decatur's downloaded once by `tools/fetch_map.py`; another town's by the server, once, after the host saves it | No key and no promise of service. A fetch that fails keeps nothing, and guests' flight shows no ground pictures until the host tries again. |
| Umami (optional, not set up yet) | Counting visits: the page loads its script and sends six events. | Where it runs and its limits are not decided. With no `UMAMI_*` settings the site loads nothing from it. |
| uv, Python 3.14, Bun | Running and testing the app | Vercel builds 3.12–3.14 only. The pin’s owner is root `.python-version`; `backend/.python-version`, both `requires-python` lines, and both locks must match or derive from it (`uv run python -m unittest tests.test_python_version`). When Vercel supports 3.15, change the owner first, then the mirrors and locks (keep lazy imports). |
| Postgres (local) | Local preview and browser tests | |
| Node and Google Chrome | Demo helpers and the preview picture; Playwright uses its own browsers | |

## License

The code is [MIT](LICENSE). The sounds, drawings, and map pictures keep their own terms; each theme's sound has a
note beside it (`frontend/src/themes/<key>/*.md`) that names its source and licence. The flight's Earth and map
pictures come from NASA GIBS and the USGS National Map, which are public domain.
