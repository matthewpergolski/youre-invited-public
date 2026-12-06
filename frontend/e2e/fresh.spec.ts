import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { expect, test } from "@playwright/test";
import { DATABASE, FRESH_EVENT } from "../playwright.config";
import { aFreshEvent, onThisMachine } from "./fresh";

// A test can end while its page still has a request open on the worker's server, and the next test's reset then meets
// it. The host's panels take the event's row, then read the questions. A reset that took its tables one by one, in
// pg_tables order, held the questions while it waited for the event: a deadlock. Whatever that order is, another
// session here holds the table the reset takes last, so a reset that holds any table while it waits shows.

test.beforeEach(aFreshEvent);

const sql = (command: string) =>
  execFileSync("psql", ["--no-psqlrc", "--quiet", "--tuples-only", "--no-align", DATABASE, "--command", command], {
    env: onThisMachine(),
    encoding: "utf8",
  }).trim();

async function until(holds: () => boolean, what: string, timeout = 15_000) {
  await expect.poll(holds, { message: what, intervals: [10], timeout }).toBe(true);
}

const session = (name: string) => `datname = current_database() and application_name = '${name}'`;

function psql(name: string, args: string[]) {
  const run = spawn("psql", ["--no-psqlrc", "--quiet", "--set", "ON_ERROR_STOP=1", "--single-transaction", ...args, `dbname=${DATABASE} application_name=${name}`], {
    env: onThisMachine(),
    stdio: ["ignore", "ignore", "pipe"],
  });
  let said = "";
  run.stderr?.on("data", (chunk) => {
    said += chunk;
  });
  const ended = new Promise<string>((done) => run.on("exit", (code, signal) => done(`exit ${code ?? signal} ${said}`.trim())));
  return { run, ended };
}

// The reset's tables in the order it takes them: its truncate names them all.
const lastTable = () => readFileSync(FRESH_EVENT, "utf8").match(/^truncate (.+);$/m)?.[1].split(", ").at(-1) ?? "";

const started: ChildProcess[] = [];
async function otherTabHoldsTheLastTable() {
  started.push(psql("other-tab", ["--command", `lock table ${lastTable()} in access share mode`, "--command", "select pg_sleep(60)"]).run);
  await until(() => sql(`select exists (select from pg_locks join pg_stat_activity using (pid) where ${session("other-tab")} and granted and relation is not null)`) === "t", "the other tab holds the table");
}
function startAReset() {
  const reset = psql("reset", ["--output", "/dev/null", "--file", FRESH_EVENT]);
  started.push(reset.run);
  return reset;
}
const resetRuns = () => sql(`select exists (select from pg_stat_activity where ${session("reset")} and state = 'active')`) === "t";

// A killed psql leaves its session running on the server: each test ends both sessions it started, also on a failure.
test.afterEach(() => {
  for (const run of started.splice(0)) run.kill();
  sql(`select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and application_name in ('other-tab', 'reset')`);
});

test("while a reset waits for a table that another session holds, it holds no other table, and then it finishes", async () => {
  await otherTabHoldsTheLastTable();
  const reset = startAReset();
  await until(resetRuns, "the reset runs");
  const waitsHolding = `select exists (select from pg_stat_activity a join pg_locks l on l.pid = a.pid and l.granted and l.relation is not null and l.mode = 'AccessExclusiveLock' where a.${session("reset")} and a.wait_event_type = 'Lock')`;
  for (let look = 0; look < 20; look++) {
    expect(sql(waitsHolding), "the reset waits for a lock while it holds a table").toBe("f");
    await sleep(10);
  }
  expect(reset.run.exitCode, "the reset still waits for the table").toBeNull();
  sql(`select pg_terminate_backend(pid) from pg_stat_activity where ${session("other-tab")}`);
  expect(await reset.ended).toBe("exit 0");
});

test("a reset whose psql is killed ends its session on the server at once", async () => {
  await otherTabHoldsTheLastTable();
  const reset = startAReset();
  await until(resetRuns, "the reset runs");
  reset.run.kill("SIGKILL");
  await until(() => sql(`select not exists (select from pg_stat_activity where ${session("reset")})`) === "t", "the reset's session ends", 2_000);
});

test("a reset that cannot take its tables within 10 s gives up and names the session that holds one", async () => {
  await otherTabHoldsTheLastTable();
  expect(aFreshEvent).toThrow(/other-tab[\s\S]*HINT:.*pg_locks/);
});
