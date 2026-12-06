import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { clearStaleServers } from "./e2e/stale-servers.mjs";

// The browser tests of the new stack. They start the backend themselves, on a database of their own with a
// made-up event, so they change nothing a developer is looking at. A run with the default setups needs both
// engines (first, once: bunx playwright install chromium webkit).
//   bunx playwright test            Chrome's engine, at phone and desktop size; the data-flow specs in Safari's, at phone size
//   SAFARI=1 bunx playwright test   Safari's engine as well, for every spec
//   DATA_TEST_SETUPS=all bunx playwright test   the data-flow specs in every setup of the run, as the other specs
//   BROWSER_WORKERS=2 bunx playwright test   two workers in place of six (1 to 8; not --workers)
// tools/demo.py sets DEMO_RUN. Separate checkouts do not clash: the ports, the databases, and the mail folders belong
// to this checkout (backend/config/checkout.py). One checkout runs one at a time: it has one build. And this computer
// runs one at a time, from any checkout: a run waits its turn (globalSetup below).
const DEMO_RUN = process.env.DEMO_RUN;
type Slot = { port: number; database: string };
const names: { template: string; starting_points: { fresh: string; story: string }; workers: Slot[]; count: number } = JSON.parse(
  execFileSync("uv", ["run", "--no-project", "--quiet", "../backend/config/checkout.py"], { encoding: "utf8" }),
);
// Tests run side by side, each worker on a server and a database of its own. A recording is one window: one worker.
const WORKERS = DEMO_RUN ? 1 : names.count;
// Playwright gives each worker its number, 0 to WORKERS - 1, in TEST_PARALLEL_INDEX. The main process has none.
const SLOT = Number(process.env.TEST_PARALLEL_INDEX ?? 0);
if (SLOT >= WORKERS) {
  throw new Error(
    `This run started ${WORKERS} servers, and a worker numbered ${SLOT} has none. Give the count with BROWSER_WORKERS=<1 to 8>, not with --workers.`,
  );
}
const { port: PORT, database: DATABASE } = names.workers[SLOT];
// In the main process, before Playwright starts the servers: a run of this checkout that was killed hard left its own.
if (process.env.TEST_PARALLEL_INDEX === undefined) clearStaleServers({ ports: names.workers.map(({ port }) => port) });
export { DATABASE };
// The two places a test starts from (e2e/fresh.ts), written once per run from the template (e2e/starting-points.sh).
export const { fresh: FRESH_EVENT, story: STORY_EVENT } = names.starting_points;
const sizes = { phone: { width: 390, height: 844 }, desktop: { width: 1280, height: 760 } };
const engines = { chrome: devices["Desktop Chrome"], safari: devices["Desktop Safari"] };
// The four setups a test can run in: an engine at a size. Every spec runs in each setup of the run's engines.
const SETUPS = Object.entries(engines).flatMap(([engine, device]) =>
  Object.entries(sizes).map(([size, viewport]) => ({ name: `${engine}-${size}`, engine, use: { ...device, viewport } })),
);
const RUN_ENGINES = process.env.SAFARI ? ["chrome", "safari"] : ["chrome"];
// The specs whose point is data, not layout: replying, cookies, links, the host saving, the email. They run only in the
// setups that DATA_TEST_SETUPS names (the developer's pick, 2026-11-17: Safari's engine at phone size, as guests open
// the link on iPhones, and the data bugs seen in one engine only were Safari's). DATA_TEST_SETUPS=all puts them back
// in every setup of the run; a list of setup names (chrome-desktop,safari-phone) runs them in exactly those. A spec
// that also checks layout, a size, or one engine (reply, host, invitations) is not here: it runs in every setup.
const DATA_TEST_SETUPS = (process.env.DATA_TEST_SETUPS || "safari-phone").trim();
export const DATA_SPECS = [
  "counting.spec.ts",
  "email.spec.ts",
  "feedback.spec.ts",
  "food.spec.ts",
  "host-email.spec.ts",
  "invitation.spec.ts",
  "late-answer.spec.ts",
  "link-card.spec.ts",
  "your-invitations.spec.ts",
];
const dataSetups =
  DATA_TEST_SETUPS === "all"
    ? SETUPS.filter(({ engine }) => RUN_ENGINES.includes(engine)).map(({ name }) => name)
    : DATA_TEST_SETUPS.split(",").map((name) => name.trim());
if (!dataSetups.every((name) => SETUPS.some((setup) => setup.name === name))) {
  throw new Error(`DATA_TEST_SETUPS=${DATA_TEST_SETUPS} names no setup. Give all, or setup names from: ${SETUPS.map(({ name }) => name).join(", ")}.`);
}
const dataSpecs = new RegExp(`[/\\\\]e2e[/\\\\](${DATA_SPECS.map((name) => name.replaceAll(".", "\\.")).join("|")})$`);

export const GUEST_CODE = "made-up-code-for-the-browser-tests";
export const HOST_CODE = "made-up-host-code-for-the-browser-tests";
// A folder that takes the place of the mail server: each email is written there, and sent to nobody. One per worker.
const mailFolder = (database: string) => join(tmpdir(), `${database}-mail`);
export const MAIL_FOLDER = mailFolder(DATABASE);
// A made-up counting tool. The name cannot exist on the internet (".example"), so a test that gives it no
// stand-in sees what a guest sees when the script is blocked: the invitation, and no counting.
export const COUNTS = "https://counts.example";
export const NUMBERS = `${COUNTS}/share/made-up`;
// The other site's two links, as a site that was given them shows them to its host. Made up: they open nothing.
export const OTHER = { guest: "https://other.example/?k=made-up-other-guest", host: "https://other.example/?host=made-up-other-host" };

// The browser tests run as for a person who asked for less motion: a reply then changes the card at once, with
// no reveal to wait for. A test that opens a browser of its own gives it this too. The motion itself has tests
// of its own (e2e/scene.spec.ts), which ask for it.
export const STILL = { reducedMotion: "reduce" } as const;

// With nothing in the environment that names another Postgres: only this machine's databases are dropped.
const ON_THIS_MACHINE = "env -u PGHOST -u PGHOSTADDR -u PGPORT -u PGSERVICE -u PGSERVICEFILE -u PGUSER -u PGDATABASE -u PGPASSWORD";

export default defineConfig({
  testDir: "e2e",
  // A story is a test too: a demo that breaks fails the suite, and cannot rot.
  // A bug hunt's sweep and its tries (`*.hunt.ts`) run only when a hunt asks: HUNT=1.
  testMatch: ["**/*.spec.ts", "**/*.demo.ts", ...(process.env.HUNT ? ["**/*.hunt.ts"] : [])],
  // Each test starts from aFreshEvent or aStoryEvent (e2e/fresh.ts), so any worker can run it, in any order.
  workers: WORKERS,
  fullyParallel: true,
  // And one browser run at a time on this computer, for every checkout, with all its workers: it waits its turn, and
  // holds it 90 minutes at most (e2e/run-lock.mjs). Playwright starts the servers first, so a run that waits has its
  // own servers ready, and idle.
  globalSetup: "./e2e/run-lock.mjs",
  reporter: "list",
  // A recording shows the page as a guest sees it, in motion.
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    contextOptions: DEMO_RUN === "record" ? { reducedMotion: "no-preference" } : STILL,
    // A story's test has a long time limit for the voice. A step that cannot happen still stops soon, and says why.
    ...(DEMO_RUN ? { actionTimeout: 30_000, navigationTimeout: 30_000 } : {}),
  },
  projects: SETUPS.flatMap(({ name, engine, use }) => {
    const every = RUN_ENGINES.includes(engine);
    const data = dataSetups.includes(name);
    if (!every && !data) return [];
    return [{ name, use, ...(every && !data ? { testIgnore: dataSpecs } : {}), ...(data && !every ? { testMatch: dataSpecs } : {}) }];
  }),
  // One server for each worker, started one after the other. The first makes the template and the starting points.
  webServer: names.workers.slice(0, WORKERS).map(({ port, database }, slot) => ({
    // The frontend is built first, by the check command. Here: the worker's own copy of the template, and its server.
    command: [
      "cd ../backend",
      ...(slot === 0 ? [`${ON_THIS_MACHINE} ../frontend/e2e/starting-points.sh ${names.template} ${FRESH_EVENT} ${STORY_EVENT}`] : []),
      `(${ON_THIS_MACHINE} dropdb --if-exists ${database} && ${ON_THIS_MACHINE} createdb --template ${names.template} ${database}) || { echo "The browser tests could not make the database ${database} new. It is this checkout's. Is Postgres running? Does another run here hold it? Stop that run, then try again." >&2; exit 1; }`,
      // A recording's server shows no debug page, which would show paths and settings. --insecure: it still serves the build.
      `uv run python manage.py runserver 127.0.0.1:${port} --noreload${DEMO_RUN ? " --insecure" : ""}`,
    ].join(" && "),
    env: {
      DATABASE_URL: `postgresql:///${database}`,
      INVITE_CODE: GUEST_CODE,
      HOST_CODE,
      // A made-up mail account, and the stand-in for its server. No email leaves this machine.
      SMTP_HOST: "mail.example.com",
      SMTP_USER: "host@example.com",
      SMTP_PASSWORD: "not-a-real-password",
      // Over any value in the shell or backend/.env.local: host mode shows these, masked.
      SMTP_FROM: "host@example.com",
      SMTP_TO: "host@example.com",
      MAIL_STAND_IN: mailFolder(database),
      // Plain squares in place of the map tiles of NASA and the USGS: no test asks them for a town's pictures.
      MAP_STAND_IN: "1",
      UMAMI_SCRIPT_URL: `${COUNTS}/script.js`,
      UMAMI_WEBSITE_ID: "made-up-site-id",
      UMAMI_DASHBOARD_URL: NUMBERS,
      OTHER_GUEST_LINK: OTHER.guest,
      OTHER_HOST_LINK: OTHER.host,
      ...(DEMO_RUN ? { NO_DEBUG_PAGES: "1" } : {}),
    },
    url: `http://127.0.0.1:${port}/api/invite`,
    // A 403 from that address means the server is up: without the link, the data is refused.
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 60_000,
  })),
});
