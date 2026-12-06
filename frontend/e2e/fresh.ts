import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { DATABASE, FRESH_EVENT, MAIL_FOLDER, STORY_EVENT } from "../playwright.config";

// Each test of a reply or of host mode starts from the same place: no reply, an empty invited list, the built-in
// picture, and the made-up event's own menu and questions. A test runs on its worker's database, after any other test
// of the run: a dish goes to one household, and the host can change the menu and the questions. So each test puts
// back every row the run started with, from SQL the run wrote once (e2e/starting-points.sh).
export function aFreshEvent() {
  startFrom(FRESH_EVENT);
}

// What a story starts from: the same event in a made-up town, and a made-up household that has replied. The tests keep
// the built-in town: their flight lands on its pictures.
export function aStoryEvent() {
  startFrom(STORY_EVENT);
}

function startFrom(snapshot: string) {
  // No email from the test before, and a stand-in mail server that takes what it is given.
  rmSync(MAIL_FOLDER, { recursive: true, force: true });
  execFileSync("psql", ["--no-psqlrc", "--quiet", "--single-transaction", "--set", "ON_ERROR_STOP=1", "--output", "/dev/null", "--file", snapshot, DATABASE], {
    env: onThisMachine(),
    stdio: "pipe",
  });
}

// The environment with nothing that names another Postgres. `psql` takes its server from PGHOST, PGSERVICE, and
// the like when they are set: without them it reaches only the Postgres on this machine. A reset must never
// empty a database anywhere else.
export function onThisMachine(): NodeJS.ProcessEnv {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith("PG")));
}
