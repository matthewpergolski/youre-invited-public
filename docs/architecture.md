# Architecture

<!-- Generated from `docs/architecture.json` by the architecture-map skill. Do not edit by hand: change the model, then build again. -->

A one-page invitation with a potluck reply form, opened by a secret link, with no accounts. This map shows what it is made of today.

## Today

The app as it runs on the dev and prod sites: Django with a typed API, React, and Postgres used directly. Built in backend/ and frontend/.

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

A dashed outline marks a part that is built to be swapped.

| Part | What it is | Files | To swap it |
|---|---|---|---|
| Guest | One person who opens the invitation. The guest link is the only key a guest has. |  |  |
| Host | Whoever holds the host link. Co-hosts share it. A lost one is replaced by the person who deploys. |  |  |
| React app | The page a guest or the host sees, made of small components: the event's card, the reply form, the dinner table, the host's panels. Storybook shows each one by itself. | `frontend/src`, `frontend/package.json` | The frontend knows only the API's description. Replace it, or the backend, without touching the other side. |
| Umami | The host's own analytics service. The browser tells it that a page was opened, and a few taps. Host mode is never counted. |  | Optional, by settings. With none, nothing is loaded. |
| The flight | The opening flight and the script that sets the look before the first paint. They start the instant the page loads, so they stay outside the React bundle. | `frontend/src/flight.ts`, `frontend/src/components/Flight.tsx` |  |
| The app's code | The built JavaScript and CSS. Anyone who guesses the address can fetch it (agreed). It holds nothing personal. | `frontend/vite.config.ts`, `backend/pyproject.toml` |  |
| Access | The one place that decides whether a request comes from a guest, the host, or nobody. Every other part asks it, and never reads the cookie or the code itself. | `backend/access/__init__.py` | One module. Links today. Accounts, another kind of link, or no check at all is a change here alone. A test fails if other code reads the cookie. |
| API | The typed routes the browser calls: the invitation, a reply, the host's panels. Built with Django Ninja. | `backend/events/api.py` | The contract between the two sides. Its description is generated, and the frontend's types come from it. |
| Private pictures | The house photo and the map pictures. Served by Django, only after Access says yes. | `backend/events/pages.py`, `backend/events/private` |  |
| Models, rules | The things the app is about and what must hold for them: an Event, a Household's Reply, Questions and Answers, Dishes and the Menu. One dish cannot be claimed twice. | `backend/events/models.py`, `backend/events/replies.py`, `backend/events/menu.py` |  |
| Daily call | Vercel calls the app once a day, so that the free database is not paused. | `backend/vercel.json` |  |
| Email sender | Sends the host one email for a new or changed reply, when the switch is on. A failed email never reaches the guest. | `backend/events/mail.py` |  |
| Postgres | The database. Supabase is a hosted Postgres, and Django talks to it directly as Postgres, through a login that can reach only its own schema. | `backend/events/migrations` | One setting: its address. Any Postgres can stand behind it. No code names Supabase. |
| Mail server | The mail account that carries the email to the host. |  | Any mail server: it is named by settings. With none, nothing is sent. |

## By design: easy to change, by design

| What | To swap it |
|---|---|
| Who may open what | Change one module. Links today; accounts, another kind of link, or no check at all are the same size of change. |
| Where the data lives | Change one setting, the database's address. Any Postgres can stand behind it. |
| Where it is hosted | Rewrite the one small place that holds what is special to Vercel. Not tried on another host yet. |
| Frontend or backend | Replace either side. They share only the API's description. |
| Email, analytics | Leave their settings empty, or point them elsewhere. |

## By design: not easy, and not promised

| What | Why |
|---|---|
| Another backend framework | Django is the backend, not a part of it: the models, the migrations, the requests. FastAPI in its place is a rewrite of the backend. The frontend would not change. |
| Another kind of database | The app leans on what Postgres does well, such as two households claiming one dish at the same instant. |
| Cloudflare's main product | It runs JavaScript, with limited Python. Not a natural home for Django. Not tested. |

The rule: a part is made swappable only where something really varies. Every extra joint is code that must be kept working for a swap that may never come.
